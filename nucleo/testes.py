"""Apoio aos testes: cria contas e PDFs sem repetir código."""

import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings

from contas.models import Professor, Usuario

from .models import Nivel

SENHA = 'Senha#de-teste1'
MEDIA = tempfile.mkdtemp(prefix='solucao-testes-')


def arquivo_pdf(nome='lista.pdf', conteudo=b'%PDF-1.4 teste'):
    return SimpleUploadedFile(nome, conteudo, content_type='application/pdf')


# O hash rápido só vale nos testes; o real é lento de propósito.
@override_settings(
    MEDIA_ROOT=MEDIA,
    PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'],
)
class CasoBase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.n1, cls.n2, cls.n3 = Nivel.objects.all()
        cls.aluno = cls.criar_aluno('aluno@teste.com', 'Ana', cls.n1)
        cls.outro = cls.criar_aluno('outro@teste.com', 'Bia', cls.n1)
        cls.professor = Professor.objects.create_user(
            'prof@teste.com', SENHA, first_name='Levi')
        cls.super = Professor.objects.create_superuser(
            'dona@teste.com', SENHA, first_name='Cal')

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    @staticmethod
    def criar_aluno(email, nome, *niveis, **campos):
        aluno = Usuario.objects.create_user(email, SENHA, first_name=nome, **campos)
        aluno.niveis.set(niveis)
        return aluno
