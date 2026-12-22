from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_POST

from agenda.grade import proximas_aulas
from nucleo import comentarios
from nucleo.acesso import niveis_visiveis
from nucleo.arquivos import entregar
from nucleo.listagem import listar

from .models import Aula, ComentarioAula, Material


def home(request):
    aulas = Aula.objects.visiveis_para(request.user).select_related('nivel')
    contexto = listar(request, aulas, ['titulo'])
    contexto.update(proximas_aulas(niveis_visiveis(request.user), timezone.localtime()))
    return render(request, 'aulas/home.html', contexto)


def materiais(request):
    lista = Material.objects.visiveis_para(request.user).select_related('nivel')
    return render(request, 'aulas/materiais.html', listar(request, lista, ['titulo', 'descricao']))


def aula_detalhe(request, pk):
    aula = get_object_or_404(
        Aula.objects.visiveis_para(request.user).select_related('nivel'), pk=pk
    )
    if request.method == 'POST':
        comentarios.comentar(request, ComentarioAula, aula=aula)
        return redirect(aula)
    return render(request, 'aulas/aula.html', {
        'aula': aula,
        'comentarios': comentarios.anotar_permissoes(
            aula.comentarios.select_related('autor'), request.user
        ),
    })


def _comentario_visivel(request, pk):
    return get_object_or_404(
        ComentarioAula.objects.select_related('aula').filter(
            aula__in=Aula.objects.visiveis_para(request.user)
        ),
        pk=pk,
    )


def editar_comentario(request, pk):
    return comentarios.editar(request, _comentario_visivel(request, pk))


@require_POST
def excluir_comentario(request, pk):
    return comentarios.excluir(request, _comentario_visivel(request, pk))


def arquivo_aula(request, pk):
    return entregar(get_object_or_404(Aula.objects.visiveis_para(request.user), pk=pk).material)


def arquivo_material(request, pk):
    return entregar(get_object_or_404(Material.objects.visiveis_para(request.user), pk=pk).arquivo)
