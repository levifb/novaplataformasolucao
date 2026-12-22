from django.contrib import admin
from django.contrib.auth import views as auth
from django.urls import path

from agenda import views as agenda
from aulas import views as aulas
from comunidade import views as comunidade
from contas.views import EntrarView
from nucleo.arquivos import arquivo_interno

urlpatterns = [
    path('admin/', admin.site.urls),

    path('', aulas.home, name='home'),
    path('aula/<int:pk>/', aulas.aula_detalhe, name='aula_detalhe'),
    path('aula/comentario/<int:pk>/editar/', aulas.editar_comentario,
         name='editar_comentario_aula'),
    path('aula/comentario/<int:pk>/excluir/', aulas.excluir_comentario,
         name='excluir_comentario_aula'),
    path('materiais/', aulas.materiais, name='materiais'),

    path('calendario/', agenda.calendario, name='calendario'),
    path('calendario/nova-aula/', agenda.nova_aula, name='nova_aula_calendario'),
    path('calendario/cancelar-aula/', agenda.cancelar_aula, name='cancelar_aula_calendario'),
    path('calendario/cancelamento/<int:pk>/desfazer/', agenda.desfazer_cancelamento,
         name='desfazer_cancelamento'),

    path('comunidade/', comunidade.lista_posts, name='comunidade'),
    path('comunidade/novo/', comunidade.novo_post, name='novo_post'),
    path('comunidade/post/<int:pk>/', comunidade.post_detalhe, name='post_detalhe'),
    path('comunidade/comentario/<int:pk>/editar/', comunidade.editar_comentario,
         name='editar_comentario'),
    path('comunidade/comentario/<int:pk>/excluir/', comunidade.excluir_comentario,
         name='excluir_comentario'),

    path('arquivo/aula/<int:pk>/', aulas.arquivo_aula, name='arquivo_aula'),
    path('arquivo/material/<int:pk>/', aulas.arquivo_material, name='arquivo_material'),
    path('arquivo/post/<int:pk>/imagem/', comunidade.imagem_post, name='imagem_post'),
    path('arquivo/post/<int:pk>/anexo/', comunidade.anexo_post, name='anexo_post'),
    path('arquivo/interno/<path:nome>', arquivo_interno, name='arquivo_interno'),

    path('entrar/', EntrarView.as_view(), name='login'),
    path('sair/', auth.LogoutView.as_view(), name='logout'),
    path('senha/esqueci/', auth.PasswordResetView.as_view(
        template_name='contas/senha_esqueci.html',
        email_template_name='contas/senha_email.txt',
        subject_template_name='contas/senha_assunto.txt',
    ), name='password_reset'),
    path('senha/enviado/', auth.PasswordResetDoneView.as_view(
        template_name='contas/senha_enviado.html',
    ), name='password_reset_done'),
    path('senha/redefinir/<uidb64>/<token>/', auth.PasswordResetConfirmView.as_view(
        template_name='contas/senha_redefinir.html',
    ), name='password_reset_confirm'),
    path('senha/concluida/', auth.PasswordResetCompleteView.as_view(
        template_name='contas/senha_concluida.html',
    ), name='password_reset_complete'),
]
