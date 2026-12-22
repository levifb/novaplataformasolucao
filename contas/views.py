from django.contrib.auth.decorators import login_not_required
from django.contrib.auth.views import LoginView
from django.core.cache import cache
from django.utils.decorators import method_decorator

MAX_FALHAS = 10
ESPERA_SEGUNDOS = 15 * 60


def _chave(request):
    # X-Forwarded-For é ignorado de propósito: o cliente pode forjá-lo.
    return f'login-falhas:{request.META.get("REMOTE_ADDR", "desconhecido")}'


@method_decorator(login_not_required, name='dispatch')
class EntrarView(LoginView):
    """Login com limite de tentativas por IP. Um acerto zera a contagem."""

    template_name = 'contas/entrar.html'
    redirect_authenticated_user = True

    def post(self, request, *args, **kwargs):
        if cache.get(_chave(request), 0) >= MAX_FALHAS:
            contexto = self.get_context_data(form=self.get_form_class()(request), bloqueado=True)
            return self.render_to_response(contexto, status=429)
        return super().post(request, *args, **kwargs)

    def form_valid(self, form):
        cache.delete(_chave(self.request))
        return super().form_valid(form)

    def form_invalid(self, form):
        chave = _chave(self.request)
        if not cache.add(chave, 1, ESPERA_SEGUNDOS):
            cache.incr(chave)
        return super().form_invalid(form)

    def get_context_data(self, **kwargs):
        lado = 'assinante' if self.request.GET.get('perfil') == 'assinante' else 'aluno'
        return super().get_context_data(**{'lado': lado, **kwargs})
