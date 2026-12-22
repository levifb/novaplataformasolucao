"""Ações de comentário, iguais em aulas e na comunidade."""

from django.contrib import messages
from django.core.exceptions import PermissionDenied
from django.shortcuts import redirect, render

from .acesso import pode_editar_comentario, pode_excluir_comentario


def anotar_permissoes(comentarios, usuario):
    comentarios = list(comentarios)
    for comentario in comentarios:
        comentario.editavel = pode_editar_comentario(usuario, comentario)
        comentario.excluivel = pode_excluir_comentario(usuario, comentario)
    return comentarios


def comentar(request, modelo, **pai):
    texto = request.POST.get('texto', '').strip()
    if not texto:
        messages.error(request, 'Escreva o comentário antes de enviar.')
        return
    modelo.objects.create(autor=request.user, texto=texto, **pai)
    messages.success(request, 'Comentário enviado.')


def editar(request, comentario):
    if not pode_editar_comentario(request.user, comentario):
        raise PermissionDenied
    if request.method == 'POST':
        texto = request.POST.get('texto', '').strip()
        if texto:
            comentario.texto = texto
            comentario.save(update_fields=['texto'])
            messages.success(request, 'Comentário alterado.')
            return redirect(comentario.pai)
        messages.error(request, 'O comentário não pode ficar vazio.')
    return render(request, 'comentarios/editar.html', {'comentario': comentario})


def excluir(request, comentario):
    if not pode_excluir_comentario(request.user, comentario):
        raise PermissionDenied
    destino = comentario.pai
    comentario.delete()
    messages.success(request, 'Comentário excluído.')
    return redirect(destino)
