import re

from django.db import models
from django.urls import reverse
from django.utils import timezone

from nucleo.acesso import ConteudoQuerySet
from nucleo.models import ComentarioBase, Nivel
from nucleo.validadores import validar_pdf


class Aula(models.Model):
    titulo = models.CharField('título', max_length=200)
    data = models.DateField('data da aula')
    nivel = models.ForeignKey(
        Nivel, verbose_name='nível', on_delete=models.PROTECT, related_name='aulas'
    )
    material = models.FileField(
        'material resolvido (PDF)',
        upload_to='materiais/',
        blank=True,
        validators=[validar_pdf],
        help_text='Versão resolvida, publicada depois da aula. '
                  'O material sem resolução vai em Materiais.',
    )
    link_gravacao = models.URLField(
        'link da gravação (Google Drive)',
        blank=True,
        help_text='Link do arquivo no Drive, como https://drive.google.com/file/d/ID/view.',
    )

    objects = ConteudoQuerySet.as_manager()

    class Meta:
        verbose_name = 'aula'
        verbose_name_plural = 'aulas'
        ordering = ['-data', '-pk']

    def __str__(self):
        return f'{self.titulo} ({self.nivel.nome})'

    def get_absolute_url(self):
        return reverse('aula_detalhe', args=[self.pk])

    @property
    def drive_id(self):
        """ID do arquivo em links como drive.google.com/file/d/ID/view."""
        achado = re.match(
            r'https?://drive\.google\.com/file/d/([\w-]+)', self.link_gravacao or ''
        )
        return achado.group(1) if achado else None


class Material(models.Model):
    titulo = models.CharField('título', max_length=200)
    nivel = models.ForeignKey(
        Nivel, verbose_name='nível', on_delete=models.PROTECT, related_name='materiais'
    )
    descricao = models.TextField('descrição', blank=True)
    arquivo = models.FileField(
        'arquivo (PDF)', upload_to='materiais_avulsos/', validators=[validar_pdf]
    )
    criado_em = models.DateTimeField('postado em', default=timezone.now, editable=False)

    objects = ConteudoQuerySet.as_manager()

    class Meta:
        verbose_name = 'material'
        verbose_name_plural = 'materiais'
        ordering = ['-criado_em', '-pk']

    def __str__(self):
        return f'{self.titulo} ({self.nivel.nome})'


class ComentarioAula(ComentarioBase):
    aula = models.ForeignKey(
        Aula, verbose_name='aula', on_delete=models.CASCADE, related_name='comentarios'
    )

    class Meta(ComentarioBase.Meta):
        verbose_name = 'comentário de aula'
        verbose_name_plural = 'comentários de aula'

    @property
    def pai(self):
        return self.aula

    def url_editar(self):
        return reverse('editar_comentario_aula', args=[self.pk])

    def url_excluir(self):
        return reverse('excluir_comentario_aula', args=[self.pk])
