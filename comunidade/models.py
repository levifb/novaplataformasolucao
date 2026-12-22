from django.conf import settings
from django.db import models
from django.urls import reverse
from django.utils import timezone

from nucleo.acesso import ConteudoQuerySet
from nucleo.models import ComentarioBase, Nivel
from nucleo.validadores import validar_imagem, validar_pdf


class Post(models.Model):
    nivel = models.ForeignKey(
        Nivel,
        verbose_name='nível',
        on_delete=models.PROTECT,
        related_name='posts',
        null=True,
        blank=True,
        help_text='Em branco, o post aparece para todos os níveis.',
    )
    autor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name='autor',
        on_delete=models.CASCADE,
        related_name='posts',
    )
    titulo = models.CharField('título', max_length=200)
    texto = models.TextField('texto')
    imagem = models.FileField(
        'imagem',
        upload_to='comunidade/imagens/',
        blank=True,
        validators=[validar_imagem],
        help_text='Opcional. JPG, PNG, GIF ou WebP.',
    )
    arquivo = models.FileField(
        'anexo (PDF)',
        upload_to='comunidade/anexos/',
        blank=True,
        validators=[validar_pdf],
        help_text='Opcional.',
    )
    comentarios_habilitados = models.BooleanField(
        'permitir comentários',
        default=True,
        help_text='Desmarque para publicar um aviso sem comentários.',
    )
    criado_em = models.DateTimeField('criado em', default=timezone.now, editable=False)

    objects = ConteudoQuerySet.as_manager()

    class Meta:
        verbose_name = 'post'
        verbose_name_plural = 'posts'
        ordering = ['-criado_em', '-pk']

    def __str__(self):
        return self.titulo

    def get_absolute_url(self):
        return reverse('post_detalhe', args=[self.pk])

    @property
    def nome_do_nivel(self):
        return self.nivel.nome if self.nivel else 'Todos os níveis'


class Comentario(ComentarioBase):
    post = models.ForeignKey(
        Post, verbose_name='post', on_delete=models.CASCADE, related_name='comentarios'
    )

    class Meta(ComentarioBase.Meta):
        verbose_name = 'comentário'
        verbose_name_plural = 'comentários'

    @property
    def pai(self):
        return self.post

    def url_editar(self):
        return reverse('editar_comentario', args=[self.pk])

    def url_excluir(self):
        return reverse('excluir_comentario', args=[self.pk])
