from django.contrib import messages
from django.core.exceptions import PermissionDenied
from django.http import HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_POST

from nucleo.acesso import niveis_visiveis

from .forms import AulaExtraForm, CancelarAulaForm
from .grade import dois_meses
from .models import AulaCancelada, HorarioAula


def calendario(request):
    hoje = timezone.localdate()
    contexto = dois_meses(niveis_visiveis(request.user), hoje)
    contexto['hoje'] = hoje
    # Os links do Meet são de todos os níveis: o aluno pode assistir a outro.
    contexto['horarios'] = HorarioAula.objects.select_related('nivel')
    if request.user.is_staff:
        contexto['cancelamentos'] = AulaCancelada.objects.filter(
            data__gte=hoje
        ).select_related('horario__nivel')
    return render(request, 'agenda/calendario.html', contexto)


def _voltar_ao_calendario(request):
    # Dentro do painel deslizante quem navega é o htmx, então o
    # redirecionamento precisa ir num cabeçalho.
    destino = reverse('calendario')
    if request.headers.get('HX-Request'):
        return HttpResponse(status=204, headers={'HX-Redirect': destino})
    return redirect(destino)


def _formulario(request, classe, template, sucesso, inicial=None):
    if not request.user.is_staff:
        return redirect('calendario')
    form = classe(request.POST or None, initial=inicial)
    if request.method == 'POST' and form.is_valid():
        form.save()
        messages.success(request, sucesso)
        return _voltar_ao_calendario(request)
    return render(request, template, {'form': form})


def nova_aula(request):
    return _formulario(request, AulaExtraForm, 'agenda/nova_aula.html', 'Aula cadastrada.')


def cancelar_aula(request):
    inicial = {campo: request.GET.get(campo) for campo in ('horario', 'data')}
    return _formulario(
        request, CancelarAulaForm, 'agenda/cancelar_aula.html', 'Aula cancelada.', inicial
    )


@require_POST
def desfazer_cancelamento(request, pk):
    if not request.user.is_staff:
        raise PermissionDenied
    get_object_or_404(AulaCancelada, pk=pk).delete()
    messages.success(request, 'A aula voltou ao calendário.')
    return redirect('calendario')
