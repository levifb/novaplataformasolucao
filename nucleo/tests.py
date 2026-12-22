import os
import sqlite3
import subprocess
import sys
import tempfile
from io import StringIO
from pathlib import Path

from django.conf import settings
from django.core import mail
from django.core.exceptions import ValidationError
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase, override_settings
from django.urls import get_resolver, reverse

from agenda.models import AulaCancelada, HorarioAula
from aulas.models import Aula, ComentarioAula, Material
from comunidade.models import Comentario, Post
from contas.models import Usuario

from .models import Nivel
from .testes import SENHA, CasoBase, arquivo_pdf
from .validadores import validar_imagem, validar_pdf

PUBLICAS = {
    'login', 'password_reset', 'password_reset_done',
    'password_reset_confirm', 'password_reset_complete',
}


class PortasFechadasTests(CasoBase):
    def rotas(self):
        exemplos = {'pk': 1, 'nome': 'x.pdf', 'uidb64': 'x', 'token': 'x'}
        for rota in get_resolver().url_patterns:
            if getattr(rota, 'name', None) and rota.name not in PUBLICAS:
                args = {k: exemplos[k] for k in rota.pattern.converters}
                yield rota.name, reverse(rota.name, kwargs=args)

    def test_toda_pagina_exige_login(self):
        rotas = list(self.rotas())
        self.assertGreater(len(rotas), 15)
        for nome, url in rotas:
            with self.subTest(nome):
                self.assertRedirects(
                    self.client.get(url), f'{reverse("login")}?next={url}',
                    fetch_redirect_response=False)

    def test_assinante_nao_ve_nenhuma_pagina(self):
        self.client.force_login(
            self.criar_aluno('ass@teste.com', 'Davi', self.n1, perfil='assinante'))
        Post.objects.create(autor=self.professor, titulo='Geral', texto='x')
        for nome, url in self.rotas():
            if nome == 'logout':
                continue
            with self.subTest(nome):
                resp = self.client.get(url)
                self.assertContains(resp, 'ainda não abriu', status_code=403)
        self.assertRedirects(self.client.post(reverse('logout')), reverse('login'))

    def test_regra_de_acesso_exclui_assinante_mesmo_sem_o_middleware(self):
        assinante = self.criar_aluno('ass@teste.com', 'Davi', self.n1, perfil='assinante')
        Post.objects.create(autor=self.professor, titulo='Geral', texto='x')
        self.assertFalse(Post.objects.visiveis_para(assinante).exists())


class ArquivoInternoTests(CasoBase):
    def setUp(self):
        self.material = Material.objects.create(
            titulo='L', nivel=self.n1, arquivo=arquivo_pdf())

    def test_so_professor_abre(self):
        self.client.force_login(self.aluno)
        self.assertEqual(self.client.get(self.material.arquivo.url).status_code, 404)
        self.client.force_login(self.professor)
        resp = self.client.get(self.material.arquivo.url)
        self.assertEqual(b''.join(resp.streaming_content), b'%PDF-1.4 teste')

    def test_nao_sai_da_pasta_de_arquivos(self):
        self.client.force_login(self.professor)
        for nome in ('../manage.py', '..%2f..%2fmanage.py'):
            with self.subTest(nome):
                resp = self.client.get(f'/arquivo/interno/{nome}')
                self.assertIn(resp.status_code, (400, 404))


class ValidadoresTests(SimpleTestCase):
    def test_pdf(self):
        validar_pdf(arquivo_pdf())
        for nome, conteudo in [('a.html', b'%PDF'), ('a.pdf', b'<script>'), ('a', b'%PDF')]:
            with self.subTest(nome), self.assertRaises(ValidationError):
                validar_pdf(arquivo_pdf(nome, conteudo))

    def test_imagem(self):
        validar_imagem(arquivo_pdf('a.PNG', b'\x89PNG....'))
        for nome, conteudo in [('a.svg', b'<svg>'), ('a.png', b'<svg>')]:
            with self.subTest(nome), self.assertRaises(ValidationError):
                validar_imagem(arquivo_pdf(nome, conteudo))


class ConfiguracaoTests(SimpleTestCase):
    def test_producao_sem_secret_key_nao_sobe(self):
        ambiente = {**os.environ, 'DEBUG': 'False', 'SECRET_KEY': ''}
        resultado = subprocess.run(
            [sys.executable, 'manage.py', 'check'],
            cwd=settings.BASE_DIR, env=ambiente, capture_output=True, text=True)
        self.assertNotEqual(resultado.returncode, 0)
        self.assertIn('Defina SECRET_KEY', resultado.stderr)


@override_settings(DEBUG=True)
class DemoTests(CasoBase):
    def test_recusa_banco_com_contas(self):
        with self.assertRaises(CommandError):
            call_command('criar_demo')

    def test_cria_sem_enviar_email(self):
        Usuario.objects.all().delete()
        with self.captureOnCommitCallbacks(execute=True):
            call_command('criar_demo', stdout=StringIO())
        self.assertEqual(Usuario.objects.count(), 5)
        self.assertEqual(mail.outbox, [])

    @override_settings(DEBUG=False)
    def test_recusa_producao(self):
        Usuario.objects.all().delete()
        with self.assertRaises(CommandError):
            call_command('criar_demo')


# Estrutura do banco antigo, com dados inventados.
LEGADO = '''
CREATE TABLE core_nivel (id INTEGER PRIMARY KEY, numero, nome, descricao);
CREATE TABLE core_aluno (id INTEGER PRIMARY KEY, password, last_login, is_superuser, is_staff,
  is_active, date_joined, email, first_name, last_name);
CREATE TABLE core_aluno_niveis (id INTEGER PRIMARY KEY, aluno_id, nivel_id);
CREATE TABLE core_aula (id INTEGER PRIMARY KEY, titulo, data, material, link_gravacao, nivel_id);
CREATE TABLE core_comentarioaula (id INTEGER PRIMARY KEY, texto, criado_em, aula_id, autor_id);
CREATE TABLE core_material (id INTEGER PRIMARY KEY, titulo, descricao, arquivo, criado_em,
  nivel_id);
CREATE TABLE core_horarioaula (id INTEGER PRIMARY KEY, dia_semana, hora_inicio, hora_fim, rotulo,
  link_meet, nivel_id);
CREATE TABLE core_aulaextra (id INTEGER PRIMARY KEY, data, hora_inicio, hora_fim, rotulo,
  link_meet, nivel_id);
CREATE TABLE core_aulacancelada (id INTEGER PRIMARY KEY, data, horario_id, motivo);
CREATE TABLE core_recesso (id INTEGER PRIMARY KEY, descricao, inicio, fim);
CREATE TABLE comunidade_post (id INTEGER PRIMARY KEY, titulo, texto, criado_em, autor_id, nivel_id,
  arquivo, imagem, comentarios_habilitados);
CREATE TABLE comunidade_comentario (id INTEGER PRIMARY KEY, texto, criado_em, autor_id, post_id);

INSERT INTO core_nivel VALUES (7, 2, 'Nível 2', '');
INSERT INTO core_aluno VALUES
  (31, 'HASH', NULL, 0, 0, 1, '2026-06-01 10:00:00', 'antigo@teste.com', 'Caio', 'Reis'),
  (32, 'HASH', '2026-07-01 10:00:00.123', 1, 1, 1, '2026-06-01 10:00:00',
   'chefe@teste.com', 'Lia', '');
INSERT INTO core_aluno_niveis VALUES (1, 31, 7);
INSERT INTO core_aula VALUES (5, 'Grafos', '2026-06-10', 'materiais/g.pdf', '', 7),
  (6, 'Jogos', '2026-06-17', NULL, '', 7), (8, 'Perdida', '2026-06-18', 'materiais/x.pdf', '', 7);
INSERT INTO core_comentarioaula VALUES (1, 'Oi', '2026-06-11 23:30:00', 5, 31);
INSERT INTO core_material VALUES (1, 'Lista', '', 'materiais/g.pdf', '2026-06-09 12:00:00', 7);
INSERT INTO core_horarioaula VALUES (4, 2, '19:20:00', '21:00:00', '', 'https://meet.test/a', 7);
INSERT INTO core_aulaextra VALUES (1, '2026-07-01', '09:00:00', '10:00:00', '', '', 7);
INSERT INTO core_aulacancelada VALUES (1, '2026-06-24', 4, 'jogo');
INSERT INTO core_recesso VALUES (1, 'Férias', '2026-07-01', '2026-07-31');
INSERT INTO comunidade_post VALUES
  (9, 'Aviso', 'texto', '2026-06-12 12:00:00', 32, NULL, NULL, '', 0);
INSERT INTO comunidade_comentario VALUES (1, 'Ok', '2026-06-12 13:00:00', 31, 9);
'''


class ImportarLegadoTests(CasoBase):
    def setUp(self):
        temporaria = tempfile.TemporaryDirectory()
        self.addCleanup(temporaria.cleanup)
        self.pasta = Path(temporaria.name)
        (self.pasta / 'media/materiais').mkdir(parents=True)
        (self.pasta / 'media/materiais/g.pdf').write_bytes(b'%PDF grafos')
        banco = sqlite3.connect(self.pasta / 'db.sqlite3')
        banco.executescript(LEGADO)
        banco.close()

    def importar(self):
        self.erros = StringIO()
        with self.captureOnCommitCallbacks(execute=True):
            call_command('importar_legado', self.pasta, stdout=StringIO(), stderr=self.erros)

    def test_traz_tudo_sem_enviar_email(self):
        self.importar()
        self.assertEqual(mail.outbox, [])

        caio = Usuario.objects.get(email='antigo@teste.com')
        self.assertEqual(caio.password, 'HASH')
        self.assertEqual(caio.perfil, 'aluno')
        self.assertEqual(list(caio.niveis.all()), [self.n2])
        lia = Usuario.objects.get(email='chefe@teste.com')
        self.assertTrue(lia.is_superuser)
        self.assertTrue(lia.groups.filter(name='Professores').exists())

        aula = Aula.objects.get(titulo='Grafos')
        self.assertEqual(aula.material.read(), b'%PDF grafos')
        aula.material.close()
        self.assertEqual(aula.comentarios.get().criado_em.isoformat(), '2026-06-11T23:30:00+00:00')
        self.assertFalse(Aula.objects.get(titulo='Jogos').material)
        self.assertEqual(HorarioAula.objects.get().link_meet, 'https://meet.test/a')
        self.assertEqual(AulaCancelada.objects.get().motivo, 'jogo')
        post = Post.objects.get()
        self.assertIsNone(post.nivel)
        self.assertFalse(post.comentarios_habilitados)

    def test_arquivo_ausente_e_avisado(self):
        self.importar()
        self.assertIn('materiais/x.pdf', self.erros.getvalue())
        self.assertFalse(Aula.objects.get(titulo='Perdida').material)

    def test_repetir_nao_duplica_nem_desfaz_mudancas(self):
        modelos = [Nivel, Usuario, Aula, ComentarioAula, Material, Post, Comentario, AulaCancelada]
        self.importar()
        caio = Usuario.objects.get(email='antigo@teste.com')
        caio.set_password(SENHA)
        caio.save()
        caio.niveis.clear()
        antes = [m.objects.count() for m in modelos]
        self.importar()
        self.assertEqual([m.objects.count() for m in modelos], antes)
        caio.refresh_from_db()
        self.assertTrue(caio.check_password(SENHA))
        self.assertFalse(caio.niveis.exists())

    def test_pasta_errada(self):
        with self.assertRaises(CommandError):
            call_command('importar_legado', self.pasta / 'nada')
