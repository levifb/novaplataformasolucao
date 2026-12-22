from django.contrib import admin

from nucleo.admin import ComentarioAdmin, ComentarioInline

from .models import Aula, ComentarioAula, Material


class ComentarioAulaInline(ComentarioInline):
    model = ComentarioAula


@admin.register(Aula)
class AulaAdmin(admin.ModelAdmin):
    list_display = ('titulo', 'nivel', 'data', 'tem_material', 'tem_gravacao')
    list_filter = ('nivel',)
    search_fields = ('titulo',)
    date_hierarchy = 'data'
    inlines = [ComentarioAulaInline]

    @admin.display(description='material resolvido', boolean=True)
    def tem_material(self, obj):
        return bool(obj.material)

    @admin.display(description='gravação', boolean=True)
    def tem_gravacao(self, obj):
        return bool(obj.link_gravacao)


@admin.register(Material)
class MaterialAdmin(admin.ModelAdmin):
    list_display = ('titulo', 'nivel', 'criado_em')
    list_filter = ('nivel',)
    search_fields = ('titulo', 'descricao')


@admin.register(ComentarioAula)
class ComentarioAulaAdmin(ComentarioAdmin):
    list_display = ('autor', 'aula', 'criado_em')
