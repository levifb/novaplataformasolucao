import unicodedata
from urllib.parse import urlencode

from django.core.paginator import Paginator
from django.db.models import Q

from .acesso import niveis_visiveis

POR_PAGINA = 10


def sem_acento(texto):
    decomposto = unicodedata.normalize('NFKD', texto)
    return ''.join(c for c in decomposto if not unicodedata.combining(c)).casefold()


def _buscar(queryset, campos, busca):
    # O LIKE do SQLite trata "Á" e "á" como letras diferentes, então
    # "álgebra" não acharia "Álgebra". Com o volume de um curso, comparar em
    # Python resolve e ainda aceita busca sem acento.
    alvo = sem_acento(busca)
    achados = [
        pk
        for pk, *textos in queryset.order_by().values_list('pk', *campos)
        if any(alvo in sem_acento(t) for t in textos)
    ]
    return queryset.filter(pk__in=achados)


def listar(request, queryset, campos_busca):
    """Filtro de nível (?nivel=), busca (?q=) e paginação (?pagina=)."""
    nivel = request.GET.get('nivel', '')
    nivel = int(nivel) if nivel.isdecimal() and len(nivel) < 4 else None
    if nivel:
        queryset = queryset.filter(Q(nivel__numero=nivel) | Q(nivel__isnull=True))

    busca = request.GET.get('q', '').strip()
    if busca:
        queryset = _buscar(queryset, campos_busca, busca)

    filtros = {chave: valor for chave, valor in (('nivel', nivel), ('q', busca)) if valor}
    return {
        'pagina': Paginator(queryset, POR_PAGINA).get_page(request.GET.get('pagina')),
        'niveis': niveis_visiveis(request.user),
        'nivel_filtro': nivel,
        'busca': busca,
        'querystring': urlencode(filtros) + '&' if filtros else '',
    }
