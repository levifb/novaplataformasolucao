from django.shortcuts import render

from .acesso import pode_ver_conteudo


class AcessoAoConteudoMiddleware:
    """Barra quem está logado mas não tem acesso ao conteúdo (assinantes, por
    enquanto). Fica num middleware para que uma página nova nasça protegida."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        return self.get_response(request)

    def process_view(self, request, view_func, view_args, view_kwargs):
        publica = not getattr(view_func, 'login_required', True)
        saindo = request.resolver_match.url_name == 'logout'
        if publica or saindo or not request.user.is_authenticated:
            return None
        if pode_ver_conteudo(request.user):
            return None
        return render(request, 'contas/sem_acesso.html', status=403)
