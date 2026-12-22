from django.apps import apps
from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.db import transaction
from django.db.models import Q
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.urls import reverse
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from nucleo.emails import enviar_email

from .models import GRUPO_PROFESSORES, Usuario

# O que o professor gerencia no painel. Contas e níveis ficam de fora.
MODELOS_DO_PROFESSOR = {
    'aulas': ['aula', 'material', 'comentarioaula'],
    'agenda': ['horarioaula', 'aulaextra', 'aulacancelada', 'recesso'],
}


def sincronizar_grupo_professores(using='default', **kwargs):
    """Roda depois de cada migração, quando as permissões já existem."""
    Group = apps.get_model('auth', 'Group')
    Permission = apps.get_model('auth', 'Permission')
    alvo = Q()
    for app, modelos in MODELOS_DO_PROFESSOR.items():
        alvo |= Q(content_type__app_label=app, content_type__model__in=modelos)
    grupo, _ = Group.objects.using(using).get_or_create(name=GRUPO_PROFESSORES)
    grupo.permissions.add(*Permission.objects.using(using).filter(alvo))


@receiver(post_save, sender=Usuario)
def boas_vindas(sender, instance, created, **kwargs):
    if created and not instance.is_staff and instance.perfil == Usuario.Perfil.ALUNO:
        transaction.on_commit(lambda: enviar_boas_vindas(instance))


def enviar_boas_vindas(aluno):
    link = settings.SITE_URL + reverse('password_reset_confirm', kwargs={
        'uidb64': urlsafe_base64_encode(force_bytes(aluno.pk)),
        'token': default_token_generator.make_token(aluno),
    })
    dias = settings.PASSWORD_RESET_TIMEOUT // 86400
    enviar_email(aluno.email, 'Bem-vindo(a) ao Curso Solução!', (
        f'Olá, {aluno.nome_curto}!\n\n'
        'Sua conta na plataforma do Curso Solução foi criada com este email.\n\n'
        'Para criar a sua senha (ou trocar a que você recebeu), acesse:\n'
        f'{link}\n'
        f'(o link vale por {dias} dias)\n\n'
        'Se o link expirar, peça outro em "Esqueci minha senha":\n'
        f'{settings.SITE_URL}{reverse("password_reset")}\n\n'
        f'Depois é só entrar: {settings.SITE_URL}\n\n'
        'Bons estudos!\n'
        'Curso Solução, Olimpíadas de Matemática'
    ))
