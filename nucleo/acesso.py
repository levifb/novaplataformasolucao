"""Quem pode ver e mexer em quê. Toda regra de acesso ao conteúdo mora aqui.

Quando a venda para assinantes existir, `pode_ver_conteudo` e
`niveis_visiveis` são os dois lugares que mudam.
"""

from django.db import models
from django.db.models import Q

from .models import Nivel


def pode_ver_conteudo(usuario):
    """Alunos do curso e professores. Assinantes ainda não têm o que acessar."""
    return usuario.is_staff or usuario.perfil == usuario.Perfil.ALUNO


def niveis_visiveis(usuario):
    if usuario.is_staff:
        return Nivel.objects.all()
    if not pode_ver_conteudo(usuario):
        return Nivel.objects.none()
    return usuario.niveis.all()


class ConteudoQuerySet(models.QuerySet):
    """Para modelos com um campo `nivel`. Nível vazio vale para todos."""

    def visiveis_para(self, usuario):
        if not pode_ver_conteudo(usuario):
            return self.none()
        return self.filter(Q(nivel__in=niveis_visiveis(usuario)) | Q(nivel__isnull=True))


def pode_editar_comentario(usuario, comentario):
    return comentario.autor_id == usuario.pk


def pode_excluir_comentario(usuario, comentario):
    return usuario.is_staff or comentario.autor_id == usuario.pk
