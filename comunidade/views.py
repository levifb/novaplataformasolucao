from django.contrib import messages
from django.db.models import Count
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_POST

from nucleo import comentarios
from nucleo.arquivos import entregar
from nucleo.listagem import listar

from .forms import PostForm
from .models import Comentario, Post


def lista_posts(request):
    posts = (
        Post.objects.visiveis_para(request.user)
        .select_related('autor', 'nivel')
        .annotate(total_comentarios=Count('comentarios'))
        # O GROUP BY da contagem faz o Django ignorar a ordem padrão do modelo.
        .order_by('-criado_em', '-pk')
    )
    return render(request, 'comunidade/lista.html', listar(request, posts, ['titulo', 'texto']))


def novo_post(request):
    if not request.user.is_staff:
        return redirect('comunidade')
    form = PostForm(request.POST or None, request.FILES or None)
    if request.method == 'POST' and form.is_valid():
        form.instance.autor = request.user
        post = form.save()
        messages.success(request, 'Post publicado.')
        return redirect(post)
    return render(request, 'comunidade/novo_post.html', {'form': form})


def post_detalhe(request, pk):
    post = get_object_or_404(
        Post.objects.visiveis_para(request.user).select_related('autor', 'nivel'), pk=pk
    )
    if request.method == 'POST':
        if post.comentarios_habilitados:
            comentarios.comentar(request, Comentario, post=post)
        else:
            messages.error(request, 'Este post não aceita comentários.')
        return redirect(post)
    return render(request, 'comunidade/post.html', {
        'post': post,
        'comentarios': comentarios.anotar_permissoes(
            post.comentarios.select_related('autor'), request.user
        ),
    })


def _comentario_visivel(request, pk):
    return get_object_or_404(
        Comentario.objects.select_related('post').filter(
            post__in=Post.objects.visiveis_para(request.user)
        ),
        pk=pk,
    )


def editar_comentario(request, pk):
    return comentarios.editar(request, _comentario_visivel(request, pk))


@require_POST
def excluir_comentario(request, pk):
    return comentarios.excluir(request, _comentario_visivel(request, pk))


def imagem_post(request, pk):
    return entregar(get_object_or_404(Post.objects.visiveis_para(request.user), pk=pk).imagem)


def anexo_post(request, pk):
    return entregar(get_object_or_404(Post.objects.visiveis_para(request.user), pk=pk).arquivo)
