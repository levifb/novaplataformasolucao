import re

from django.core import mail
from django.core.cache import cache
from django.urls import reverse

from nucleo.testes import SENHA, CasoBase

from .models import Professor, Usuario
from .views import MAX_FALHAS


class LoginTests(CasoBase):
    def setUp(self):
        cache.clear()

    def entrar(self, senha=SENHA, **extra):
        return self.client.post(
            reverse('login'), {'username': 'aluno@teste.com', 'password': senha, **extra})

    def test_entra_com_email(self):
        self.assertRedirects(self.entrar(), reverse('home'))

    def test_volta_para_a_pagina_pedida(self):
        self.assertRedirects(self.entrar(next='/materiais/'), '/materiais/')
        self.client.logout()
        self.assertRedirects(self.entrar(next='https://mal.example/'), reverse('home'))

    def test_senha_errada(self):
        self.assertContains(self.entrar('errada'), 'Email ou senha incorretos')

    def test_bloqueia_depois_de_muitos_erros(self):
        for _ in range(MAX_FALHAS):
            self.entrar('errada')
        resp = self.entrar()
        self.assertContains(resp, 'Muitas tentativas', status_code=429)
        self.assertNotIn('_auth_user_id', self.client.session)

    def test_acerto_zera_a_contagem(self):
        for _ in range(MAX_FALHAS - 1):
            self.entrar('errada')
        self.entrar()
        self.client.logout()
        self.entrar('errada')
        self.assertRedirects(self.entrar(), reverse('home'))

    def test_lado_do_assinante_abre_pelo_endereco(self):
        resp = self.client.get(reverse('login'), {'perfil': 'assinante'})
        self.assertEqual(resp.context['lado'], 'assinante')
        self.assertContains(resp, 'As assinaturas ainda não abriram.')


class SenhaTests(CasoBase):
    def test_recupera_a_senha(self):
        self.client.post(reverse('password_reset'), {'email': 'aluno@teste.com'})
        link = re.search(r'/senha/redefinir/\S+', mail.outbox[0].body).group()
        resp = self.client.get(link, follow=True)
        nova = 'Outra#senha2026'
        resp = self.client.post(
            resp.request['PATH_INFO'], {'new_password1': nova, 'new_password2': nova})
        self.assertRedirects(resp, reverse('password_reset_complete'))
        self.assertTrue(self.client.login(username='aluno@teste.com', password=nova))
        self.assertContains(self.client.get(link), 'Este link não vale mais')

    def test_nao_revela_quem_tem_conta(self):
        respostas = [
            self.client.post(reverse('password_reset'), {'email': e}, follow=True).content
            for e in ('aluno@teste.com', 'ninguem@teste.com')
        ]
        limpar = [re.sub(rb'"X-CSRFToken": "\w+"', b'', r) for r in respostas]
        self.assertEqual(*limpar)
        self.assertEqual(len(mail.outbox), 1)


class BoasVindasTests(CasoBase):
    def criar(self, funcao, *args, **kwargs):
        with self.captureOnCommitCallbacks(execute=True):
            return funcao(*args, **kwargs)

    def test_aluno_recebe_link_que_cria_a_senha(self):
        self.criar(self.criar_aluno, 'novo@teste.com', 'Lia', self.n1)
        email = mail.outbox[0]
        self.assertEqual(email.to, ['novo@teste.com'])
        self.assertIn('Olá, Lia!', email.body)
        link = re.search(r'/senha/redefinir/\S+', email.body).group()
        self.assertContains(self.client.get(link, follow=True), 'Criar nova senha')

    def test_professor_e_assinante_nao_recebem(self):
        self.criar(Professor.objects.create_user, 'p@teste.com', SENHA)
        self.criar(Usuario.objects.create_superuser, 's@teste.com', SENHA)
        self.criar(self.criar_aluno, 'a@teste.com', 'Davi', perfil='assinante')
        self.assertEqual(mail.outbox, [])

    def test_editar_nao_reenvia(self):
        self.aluno.first_name = 'Ana Clara'
        self.criar(self.aluno.save)
        self.assertEqual(mail.outbox, [])


class PainelTests(CasoBase):
    DO_PROFESSOR = [
        'aulas_aula', 'aulas_material', 'aulas_comentarioaula', 'agenda_horarioaula',
        'agenda_aulaextra', 'agenda_aulacancelada', 'agenda_recesso',
    ]
    DO_SUPER = ['contas_usuario', 'contas_professor', 'nucleo_nivel', 'comunidade_post',
                'comunidade_comentario']

    def status(self, tela, acao='changelist'):
        return self.client.get(reverse(f'admin:{tela}_{acao}')).status_code

    def test_aluno_nao_entra(self):
        self.client.force_login(self.aluno)
        self.assertEqual(self.client.get(reverse('admin:index')).status_code, 302)

    def test_professor_gerencia_conteudo_mas_nao_contas(self):
        self.client.force_login(self.professor)
        for tela in self.DO_PROFESSOR:
            with self.subTest(tela):
                self.assertEqual(self.status(tela), 200)
                self.assertEqual(self.status(tela, 'add'), 200)
        for tela in self.DO_SUPER:
            with self.subTest(tela):
                self.assertEqual(self.status(tela), 403)

    def test_superusuario_abre_tudo(self):
        self.client.force_login(self.super)
        for tela in self.DO_PROFESSOR + self.DO_SUPER:
            with self.subTest(tela):
                self.assertEqual(self.status(tela), 200)
                self.assertEqual(self.status(tela, 'add'), 200)

    def test_alunos_e_professores_em_telas_separadas(self):
        self.client.force_login(self.super)
        alunos = self.client.get(reverse('admin:contas_usuario_changelist'))
        self.assertContains(alunos, 'aluno@teste.com')
        self.assertNotContains(alunos, 'prof@teste.com')
        professores = self.client.get(reverse('admin:contas_professor_changelist'))
        self.assertContains(professores, 'prof@teste.com')
        self.assertNotContains(professores, 'aluno@teste.com')

    def test_cadastra_professor(self):
        self.client.force_login(self.super)
        self.client.post(reverse('admin:contas_professor_add'), {
            'email': 'novo@teste.com', 'first_name': 'Carla', 'last_name': '',
            'usable_password': 'true', 'password1': SENHA, 'password2': SENHA,
        })
        novo = Professor.objects.get(email='novo@teste.com')
        self.assertFalse(novo.is_superuser)
        self.assertTrue(novo.has_perm('aulas.add_aula'))
        self.assertFalse(novo.has_perm('contas.add_usuario'))

    def test_cadastra_aluno_e_manda_boas_vindas(self):
        self.client.force_login(self.super)
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post(reverse('admin:contas_usuario_add'), {
                'email': 'novo@teste.com', 'first_name': 'Lia', 'last_name': '',
                'perfil': 'aluno', 'niveis': [self.n1.pk, self.n2.pk],
                'usable_password': 'true', 'password1': SENHA, 'password2': SENHA,
            })
        novo = Usuario.objects.get(email='novo@teste.com')
        self.assertEqual(novo.niveis.count(), 2)
        self.assertEqual(len(mail.outbox), 1)
