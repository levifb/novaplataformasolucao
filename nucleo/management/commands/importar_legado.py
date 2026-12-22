import sqlite3
from datetime import UTC, date, datetime, time
from pathlib import Path

from django.contrib.auth.models import Group
from django.core.files import File
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from agenda.models import AulaCancelada, AulaExtra, HorarioAula, Recesso
from aulas.models import Aula, ComentarioAula, Material
from comunidade.models import Comentario, Post
from contas.models import GRUPO_PROFESSORES, Usuario
from nucleo.models import Nivel


def instante(texto):
    return datetime.fromisoformat(texto).replace(tzinfo=UTC) if texto else None


class Command(BaseCommand):
    help = (
        'Traz contas, aulas, calendário, posts e arquivos da plataforma antiga. '
        'O banco antigo é aberto só para leitura. Rodar de novo não duplica '
        'e nenhum email é enviado.'
    )

    def add_arguments(self, parser):
        parser.add_argument('pasta', type=Path, help='pasta com db.sqlite3 e media/')

    def handle(self, pasta, **opcoes):
        banco = pasta / 'db.sqlite3'
        if not banco.is_file():
            raise CommandError(f'Não achei {banco}.')
        self.media = pasta / 'media'
        self.contagem = {}
        self.faltando = []
        self.antigo = sqlite3.connect(f'{banco.resolve().as_uri()}?mode=ro', uri=True)
        self.antigo.row_factory = sqlite3.Row
        try:
            with transaction.atomic():
                self.importar()
        finally:
            self.antigo.close()
        for nome, (novos, total) in self.contagem.items():
            self.stdout.write(f'{nome}: {novos} de {total} importados')
        for nome in self.faltando:
            self.stderr.write(f'Arquivo ausente na pasta antiga: {nome}')

    def linhas(self, tabela):
        return self.antigo.execute(f'SELECT * FROM {tabela} ORDER BY id').fetchall()

    def trazer(self, modelo, tabela, chave, resto=None):
        """Copia a tabela. `chave` e `resto` recebem a linha e devolvem os
        campos que identificam o registro e os demais. Devolve {id antigo: objeto}."""
        mapa, novos = {}, 0
        linhas = self.linhas(tabela)
        for linha in linhas:
            campos = chave(linha)
            objeto = modelo.objects.filter(**campos).first()
            if objeto is None:
                objeto = modelo(**campos, **(resto(linha) if resto else {}))
                # bulk_create não dispara sinais: ninguém recebe boas-vindas.
                modelo.objects.bulk_create([objeto])
                novos += 1
            mapa[linha['id']] = objeto
        self.contagem[modelo._meta.verbose_name_plural] = (novos, len(linhas))
        return mapa

    def arquivo(self, nome):
        if not nome:
            return ''
        origem = self.media / nome
        if not origem.resolve().is_relative_to(self.media.resolve()) or not origem.is_file():
            self.faltando.append(nome)
            return ''
        with origem.open('rb') as conteudo:
            return default_storage.save(nome, File(conteudo))

    def importar(self):
        niveis = self.trazer(
            Nivel, 'core_nivel',
            lambda x: {'numero': x['numero']},
            lambda x: {'nome': x['nome'], 'descricao': x['descricao']},
        )
        existentes = set(Usuario.objects.values_list('email', flat=True))
        contas = self.trazer(
            Usuario, 'core_aluno',
            lambda x: {'email': x['email']},
            lambda x: {
                'password': x['password'],
                'first_name': x['first_name'],
                'last_name': x['last_name'],
                'is_active': x['is_active'],
                'is_staff': x['is_staff'],
                'is_superuser': x['is_superuser'],
                'last_login': instante(x['last_login']),
                'date_joined': instante(x['date_joined']),
            },
        )
        # Só as contas criadas agora: mudanças feitas depois, na plataforma
        # nova, não são desfeitas ao importar de novo.
        novas = {pk: c for pk, c in contas.items() if c.email not in existentes}
        grupo = Group.objects.get(name=GRUPO_PROFESSORES)
        for conta in novas.values():
            if conta.is_staff:
                conta.groups.add(grupo)
        for x in self.linhas('core_aluno_niveis'):
            if x['aluno_id'] in novas:
                novas[x['aluno_id']].niveis.add(niveis[x['nivel_id']])

        aulas = self.trazer(
            Aula, 'core_aula',
            lambda x: {
                'titulo': x['titulo'],
                'data': date.fromisoformat(x['data']),
                'nivel': niveis[x['nivel_id']],
            },
            lambda x: {
                'material': self.arquivo(x['material']),
                'link_gravacao': x['link_gravacao'],
            },
        )
        self.trazer(
            ComentarioAula, 'core_comentarioaula',
            lambda x: {
                'aula': aulas[x['aula_id']],
                'autor': contas[x['autor_id']],
                'criado_em': instante(x['criado_em']),
            },
            lambda x: {'texto': x['texto']},
        )
        self.trazer(
            Material, 'core_material',
            lambda x: {
                'titulo': x['titulo'],
                'nivel': niveis[x['nivel_id']],
                'criado_em': instante(x['criado_em']),
            },
            lambda x: {'descricao': x['descricao'], 'arquivo': self.arquivo(x['arquivo'])},
        )

        def horas(x):
            return {
                'hora_fim': time.fromisoformat(x['hora_fim']),
                'rotulo': x['rotulo'],
                'link_meet': x['link_meet'],
            }

        horarios = self.trazer(
            HorarioAula, 'core_horarioaula',
            lambda x: {
                'nivel': niveis[x['nivel_id']],
                'dia_semana': x['dia_semana'],
                'hora_inicio': time.fromisoformat(x['hora_inicio']),
            },
            horas,
        )
        self.trazer(
            AulaExtra, 'core_aulaextra',
            lambda x: {
                'nivel': niveis[x['nivel_id']],
                'data': date.fromisoformat(x['data']),
                'hora_inicio': time.fromisoformat(x['hora_inicio']),
            },
            horas,
        )
        self.trazer(
            AulaCancelada, 'core_aulacancelada',
            lambda x: {
                'horario': horarios[x['horario_id']],
                'data': date.fromisoformat(x['data']),
            },
            lambda x: {'motivo': x['motivo']},
        )
        self.trazer(Recesso, 'core_recesso', lambda x: {
            'descricao': x['descricao'],
            'inicio': date.fromisoformat(x['inicio']),
            'fim': date.fromisoformat(x['fim']),
        })
        posts = self.trazer(
            Post, 'comunidade_post',
            lambda x: {
                'titulo': x['titulo'],
                'autor': contas[x['autor_id']],
                'criado_em': instante(x['criado_em']),
            },
            lambda x: {
                'texto': x['texto'],
                'nivel': niveis.get(x['nivel_id']),
                'imagem': self.arquivo(x['imagem']),
                'arquivo': self.arquivo(x['arquivo']),
                'comentarios_habilitados': x['comentarios_habilitados'],
            },
        )
        self.trazer(
            Comentario, 'comunidade_comentario',
            lambda x: {
                'post': posts[x['post_id']],
                'autor': contas[x['autor_id']],
                'criado_em': instante(x['criado_em']),
            },
            lambda x: {'texto': x['texto']},
        )
