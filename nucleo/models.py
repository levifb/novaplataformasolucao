from django.conf import settings
from django.db import models
from django.utils import timezone


class Nivel(models.Model):
    numero = models.PositiveSmallIntegerField('número', unique=True)
    nome = models.CharField('nome', max_length=50)
    descricao = models.CharField('descrição', max_length=100, blank=True)

    class Meta:
        verbose_name = 'nível'
        verbose_name_plural = 'níveis'
        ordering = ['numero']

    def __str__(self):
        return f'{self.nome} ({self.descricao})' if self.descricao else self.nome


class ComentarioBase(models.Model):
    """Comentário em uma aula ou em um post.

    A classe concreta define `pai`, o objeto comentado.
    """

    autor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name='autor',
        on_delete=models.CASCADE,
        related_name='+',
    )
    texto = models.TextField('texto')
    criado_em = models.DateTimeField('criado em', default=timezone.now, editable=False)

    class Meta:
        abstract = True
        ordering = ['criado_em', 'pk']

    def __str__(self):
        return f'Comentário de {self.autor} em "{self.pai}"'

    @property
    def pai(self):
        raise NotImplementedError
