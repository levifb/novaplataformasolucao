from datetime import timedelta

from django import template
from django.template.defaultfilters import date as formatar

register = template.Library()


@register.filter
def dia(data):
    """segunda, 28 de dezembro"""
    semana = formatar(data, 'l').lower().removesuffix('-feira')
    return f'{semana}, {data.day} de {formatar(data, "F").lower()}'


@register.filter
def semana(data):
    """seg, ter, sáb (o formato "D" do Django escreve "Sab")"""
    return formatar(data, 'l').lower()[:3]


@register.filter
def dia_relativo(data, hoje):
    if data == hoje:
        return 'hoje'
    if data == hoje + timedelta(days=1):
        return 'amanhã'
    return dia(data)


@register.filter
def mes(data):
    nome = formatar(data, 'F')
    return nome[:1].upper() + nome[1:].lower()
