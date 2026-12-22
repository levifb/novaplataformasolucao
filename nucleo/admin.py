from django.contrib import admin

from .models import Nivel

admin.site.site_header = 'Curso Solução'
admin.site.site_title = 'Curso Solução'
admin.site.index_title = 'Gerenciar a plataforma'


@admin.register(Nivel)
class NivelAdmin(admin.ModelAdmin):
    list_display = ('nome', 'descricao')


class ComentarioInline(admin.TabularInline):
    extra = 0
    raw_id_fields = ('autor',)


class ComentarioAdmin(admin.ModelAdmin):
    search_fields = ('texto', 'autor__email')
    raw_id_fields = ('autor',)
