from datetime import date, time, timedelta

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from agenda.models import AulaCancelada, AulaExtra, HorarioAula, Recesso
from aulas.models import Aula, ComentarioAula, Material
from comunidade.models import Comentario, Post
from contas.models import Professor, Usuario
from nucleo.models import Nivel

SENHA = 'solucao-demo'

AULAS = {
    1: ['Princípio da casa dos pombos', 'Paridade em tabuleiros', 'Critérios de divisibilidade',
        'Áreas por decomposição'],
    2: ['Congruências módulo n', 'Desigualdade das médias', 'Quadriláteros inscritíveis',
        'Contagem dupla', 'Fatoração e equações em inteiros', 'Potência de ponto'],
    3: ['Ordem de um elemento e raízes primitivas', 'Inversão', 'Invariantes e monovariantes',
        'Equações funcionais'],
}


def pdf(titulo):
    """PDF de uma página, com o título escrito."""
    texto = titulo.encode('latin-1', 'replace').replace(b'(', b'[').replace(b')', b']')
    conteudo = b'BT /F1 20 Tf 60 760 Td (' + texto + b') Tj ET'
    objetos = [
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R '
        b'/Resources << /Font << /F1 5 0 R >> >> >>',
        b'<< /Length %d >>\nstream\n%s\nendstream' % (len(conteudo), conteudo),
        b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    ]
    saida, posicoes = b'%PDF-1.4\n', []
    for n, objeto in enumerate(objetos, 1):
        posicoes.append(len(saida))
        saida += b'%d 0 obj\n%s\nendobj\n' % (n, objeto)
    inicio = len(saida)
    saida += b'xref\n0 6\n0000000000 65535 f \n'
    saida += b''.join(b'%010d 00000 n \n' % p for p in posicoes)
    saida += b'trailer << /Size 6 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF' % inicio
    return ContentFile(saida, name='demo.pdf')


class Command(BaseCommand):
    help = 'Cria contas e conteúdo fictícios para testar a plataforma (só com DEBUG=True).'

    def handle(self, **opcoes):
        if not settings.DEBUG:
            raise CommandError('criar_demo só roda com DEBUG=True.')
        if Usuario.objects.exists():
            raise CommandError('Já existem contas neste banco. Use um banco vazio.')
        with transaction.atomic():
            self.criar()
        self.stdout.write(f'Pronto. Senha de todas as contas: {SENHA}')
        for email in Usuario.objects.values_list('email', flat=True):
            self.stdout.write(f'  {email}')

    def criar(self):
        hoje = timezone.localdate()
        niveis = {n.numero: n for n in Nivel.objects.all()}

        # A senha já é conhecida, então as boas-vindas não fazem sentido aqui.
        def conta(email, nome, perfil, *numeros):
            pessoa = Usuario(email=email, first_name=nome, perfil=perfil)
            pessoa.set_password(SENHA)
            Usuario.objects.bulk_create([pessoa])
            pessoa.niveis.set(niveis[n] for n in numeros)
            return pessoa

        ana = conta('aluno@demo.test', 'Ana', 'aluno', 2)
        bruno = conta('dois-niveis@demo.test', 'Bruno', 'aluno', 1, 2)
        conta('assinante@demo.test', 'Davi', 'assinante')
        prof = Professor.objects.create_user('professor@demo.test', SENHA, first_name='Carla')
        Professor.objects.create_superuser('admin@demo.test', SENHA, first_name='Teresa')

        for numero, titulos in AULAS.items():
            for i, titulo in enumerate(titulos):
                aula = Aula(
                    titulo=titulo, nivel=niveis[numero],
                    data=hoje - timedelta(days=7 * (i + 1) + numero),
                )
                if i % 3 != 0:
                    aula.material.save('demo.pdf', pdf(titulo), save=False)
                aula.save()
                if titulo == 'Desigualdade das médias':
                    ComentarioAula.objects.create(
                        aula=aula, autor=ana,
                        texto='No problema 3, por que a igualdade só vale com a = b = c?')
                    ComentarioAula.objects.create(
                        aula=aula, autor=prof,
                        texto='Porque usamos MA ≥ MG nos três pares ao mesmo tempo. '
                              'A igualdade em cada par força os três valores a serem iguais.')
            material = Material(
                titulo=f'Lista {numero}: {titulos[0].lower()}', nivel=niveis[numero],
                descricao='Tente os problemas 1 a 6 antes da aula. Os dois últimos são difíceis.',
            )
            material.arquivo.save('demo.pdf', pdf(material.titulo), save=False)
            material.save()

        meet = 'https://meet.google.com/demo-n{}'.format
        for numero, dia, inicio, fim, rotulo in [
            (1, 5, time(8), time(9, 40), ''),
            (1, 0, time(19, 20), time(21), 'Nível 1 avançado'),
            (2, 2, time(19, 20), time(21), ''),
            (2, 0, time(19, 20), time(21), 'Nível 2 avançado'),
            (3, 2, time(19, 20), time(21), ''),
        ]:
            HorarioAula.objects.create(
                nivel=niveis[numero], dia_semana=dia, hora_inicio=inicio, hora_fim=fim,
                rotulo=rotulo, link_meet=meet(numero),
            )
        quarta = HorarioAula.objects.get(nivel=niveis[2], dia_semana=2)
        proxima = hoje + timedelta(days=(2 - hoje.weekday()) % 7 + 7)
        AulaCancelada.objects.create(horario=quarta, data=proxima, motivo='viagem do professor')
        AulaExtra.objects.create(
            nivel=niveis[2], data=hoje + timedelta(days=4), hora_inicio=time(15),
            hora_fim=time(17), rotulo='Simulado comentado', link_meet=meet(2),
        )
        Recesso.objects.create(
            descricao='Férias de julho', inicio=date(hoje.year, 7, 1), fim=date(hoje.year, 7, 31))

        aviso = Post.objects.create(
            autor=prof, titulo='Simulado no estilo da OBM',
            texto='O simulado tem cinco problemas e quatro horas e meia.\n\n'
                  'Escrevam as soluções à mão, como na prova, e tragam para a aula de correção.',
        )
        Comentario.objects.create(post=aviso, autor=bruno, texto='Pode usar compasso?')
        Post.objects.create(
            autor=prof, nivel=niveis[2], titulo='Leitura para quem gostou de congruências',
            texto='Tentem provar o pequeno teorema de Fermat contando colares coloridos. '
                  'Na próxima aula comparamos com a prova por indução.',
        )
        Post.objects.create(
            autor=prof, nivel=niveis[1], titulo='Mudança de horário no sábado',
            texto='A aula de sábado começa às 8h em ponto.', comentarios_habilitados=False,
        )
