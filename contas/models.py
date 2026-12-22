from django.contrib.auth.models import AbstractUser, BaseUserManager, Group
from django.db import models

from nucleo.models import Nivel

GRUPO_PROFESSORES = 'Professores'


class UsuarioManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **campos):
        if not email:
            raise ValueError('O email é obrigatório.')
        usuario = self.model(email=self.normalize_email(email), **campos)
        usuario.set_password(password)
        usuario.save(using=self._db)
        return usuario

    def create_superuser(self, email, password=None, **campos):
        return self.create_user(
            email, password, **{**campos, 'is_staff': True, 'is_superuser': True}
        )


class Usuario(AbstractUser):
    """Conta da plataforma. `perfil` separa quem frequenta o curso de quem
    compra acesso; professor é quem tem `is_staff`."""

    class Perfil(models.TextChoices):
        ALUNO = 'aluno', 'Aluno do curso'
        ASSINANTE = 'assinante', 'Assinante'

    username = None
    email = models.EmailField('email', unique=True)
    first_name = models.CharField('nome', max_length=150)
    last_name = models.CharField('sobrenome', max_length=150, blank=True)
    perfil = models.CharField(
        'perfil', max_length=10, choices=Perfil.choices, default=Perfil.ALUNO
    )
    niveis = models.ManyToManyField(
        Nivel, verbose_name='níveis', related_name='alunos', blank=True
    )

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = []

    objects = UsuarioManager()

    class Meta:
        verbose_name = 'aluno'
        verbose_name_plural = 'alunos'

    def __str__(self):
        return self.get_full_name() or self.email

    @property
    def nome_curto(self):
        return self.first_name or self.email


class ProfessorManager(UsuarioManager):
    def get_queryset(self):
        return super().get_queryset().filter(is_staff=True)


class Professor(Usuario):
    """Vê todos os níveis e gerencia o conteúdo pelas permissões do grupo
    Professores. Contas e níveis são exclusivos de superusuários."""

    objects = ProfessorManager()

    class Meta:
        proxy = True
        verbose_name = 'professor'
        verbose_name_plural = 'professores'

    def save(self, *args, **kwargs):
        self.is_staff = True
        super().save(*args, **kwargs)
        grupo, _ = Group.objects.get_or_create(name=GRUPO_PROFESSORES)
        self.groups.add(grupo)
