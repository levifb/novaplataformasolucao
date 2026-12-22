from pathlib import PurePath

from django.core.files.storage import default_storage
from django.http import FileResponse, Http404


def entregar(arquivo):
    """Responde com o arquivo de um FileField. Quem chama já conferiu o acesso."""
    if not arquivo:
        raise Http404('Sem arquivo.')
    try:
        aberto = arquivo.open('rb')
    except FileNotFoundError as erro:
        raise Http404('O arquivo não está no servidor.') from erro
    resposta = FileResponse(aberto, filename=PurePath(arquivo.name).name)
    resposta['Cache-Control'] = 'private, max-age=3600'
    return resposta


def arquivo_interno(request, nome):
    """Links "Atualmente: ..." do painel de administração."""
    if not request.user.is_staff or not default_storage.exists(nome):
        raise Http404
    return FileResponse(default_storage.open(nome), filename=PurePath(nome).name)
