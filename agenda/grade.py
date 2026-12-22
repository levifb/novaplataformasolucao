"""Transforma a grade semanal, as aulas avulsas, os cancelamentos e os
recessos em uma lista única de aulas com data marcada."""

import calendar
from dataclasses import dataclass
from datetime import date, time, timedelta
from itertools import groupby

from nucleo.models import Nivel

from .models import AulaCancelada, AulaExtra, HorarioAula, Recesso

MESES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]
ALCANCE_DIAS = 90       # até onde a página inicial procura a próxima aula
DIAS_NA_FAIXA = 8


@dataclass(frozen=True)
class Ocorrencia:
    data: date
    inicio: time
    fim: time
    nivel: Nivel
    nome: str
    link: str
    horario_id: int | None = None              # só nas aulas da grade semanal
    cancelamento: AulaCancelada | None = None


def ocorrencias(niveis, de, ate):
    """Aulas dos níveis entre duas datas, inclusive, em ordem de início."""
    recessos = list(Recesso.objects.filter(inicio__lte=ate, fim__gte=de))
    horarios = list(HorarioAula.objects.filter(nivel__in=niveis).select_related('nivel'))
    cancelamentos = {
        (c.horario_id, c.data): c
        for c in AulaCancelada.objects.filter(horario__nivel__in=niveis, data__range=(de, ate))
    }
    extras = AulaExtra.objects.filter(nivel__in=niveis, data__range=(de, ate))

    lista = [
        Ocorrencia(e.data, e.hora_inicio, e.hora_fim, e.nivel, e.nome, e.link_meet)
        for e in extras.select_related('nivel')
    ]
    for n in range((ate - de).days + 1):
        dia = de + timedelta(days=n)
        if any(r.inicio <= dia <= r.fim for r in recessos):
            continue
        lista += [
            Ocorrencia(
                dia, h.hora_inicio, h.hora_fim, h.nivel, h.nome, h.link_meet,
                h.pk, cancelamentos.get((h.pk, dia)),
            )
            for h in horarios if h.dia_semana == dia.weekday()
        ]
    return sorted(lista, key=lambda o: (o.data, o.inicio, o.nivel.numero, o.nome))


def por_dia(lista):
    return [
        {'data': data, 'aulas': list(grupo)}
        for data, grupo in groupby(lista, key=lambda o: o.data)
    ]


def proximas_aulas(niveis, agora):
    """A próxima aula que vai acontecer (ou está acontecendo) e os dias seguintes."""
    hoje = agora.date()
    lista = [
        o for o in ocorrencias(niveis, hoje, hoje + timedelta(days=ALCANCE_DIAS))
        if o.data > hoje or o.fim > agora.time()
    ]
    proxima = next((o for o in lista if not o.cancelamento), None)
    return {
        'proxima': proxima,
        'ao_vivo': bool(proxima and proxima.data == hoje and proxima.inicio <= agora.time()),
        'hoje': hoje,
        'amanha': hoje + timedelta(days=1),
        'proximos_dias': por_dia(lista)[:DIAS_NA_FAIXA],
    }


def limites_do_mes(ano, mes):
    return date(ano, mes, 1), date(ano, mes, calendar.monthrange(ano, mes)[1])


def montar_mes(ano, mes, lista, hoje):
    """Semanas de domingo a sábado, com as aulas de `lista` em cada dia."""
    primeiro, ultimo = limites_do_mes(ano, mes)
    aulas = {}
    for o in lista:
        aulas.setdefault(o.data, []).append(o)
    return {
        'nome': MESES[mes - 1],
        'ano': ano,
        'id': f'{ano}-{mes:02}',
        'semanas': [
            [
                {
                    'data': dia,
                    'fora': dia.month != mes,
                    'hoje': dia == hoje,
                    'passado': dia < hoje,
                    'aulas': aulas.get(dia, []) if dia.month == mes else [],
                }
                for dia in semana
            ]
            for semana in calendar.Calendar(firstweekday=6).monthdatescalendar(ano, mes)
        ],
        'recessos': list(Recesso.objects.filter(inicio__lte=ultimo, fim__gte=primeiro)),
    }


def dois_meses(niveis, hoje):
    """Mês atual e o seguinte, mostrando só o que ainda vem."""
    seguinte = (hoje.replace(day=1) + timedelta(days=32)).replace(day=1)
    _, fim = limites_do_mes(seguinte.year, seguinte.month)
    lista = ocorrencias(niveis, hoje, fim)
    return {
        'meses': [montar_mes(m.year, m.month, lista, hoje) for m in (hoje, seguinte)],
        'dias': por_dia(lista),
    }
