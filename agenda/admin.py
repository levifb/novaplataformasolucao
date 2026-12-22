from django.contrib import admin

from .models import AulaCancelada, AulaExtra, HorarioAula, Recesso


@admin.register(HorarioAula)
class HorarioAulaAdmin(admin.ModelAdmin):
    list_display = ('nivel', 'dia_semana', 'hora_inicio', 'hora_fim', 'rotulo', 'tem_link')
    list_filter = ('nivel', 'dia_semana')

    @admin.display(description='link do Meet', boolean=True)
    def tem_link(self, obj):
        return bool(obj.link_meet)


@admin.register(AulaExtra)
class AulaExtraAdmin(admin.ModelAdmin):
    list_display = ('nivel', 'data', 'hora_inicio', 'hora_fim', 'rotulo')
    list_filter = ('nivel',)
    date_hierarchy = 'data'


@admin.register(AulaCancelada)
class AulaCanceladaAdmin(admin.ModelAdmin):
    list_display = ('horario', 'data', 'motivo')
    list_filter = ('horario__nivel',)
    date_hierarchy = 'data'


@admin.register(Recesso)
class RecessoAdmin(admin.ModelAdmin):
    list_display = ('descricao', 'inicio', 'fim')
