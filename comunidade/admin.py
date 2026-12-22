from django.contrib import admin

from nucleo.admin import ComentarioAdmin, ComentarioInline

from .models import Comentario, Post


class ComentarioPostInline(ComentarioInline):
    model = Comentario


@admin.register(Post)
class PostAdmin(admin.ModelAdmin):
    list_display = ('titulo', 'autor', 'nivel', 'criado_em')
    list_filter = ('nivel',)
    search_fields = ('titulo', 'texto', 'autor__email')
    raw_id_fields = ('autor',)
    inlines = [ComentarioPostInline]


@admin.register(Comentario)
class ComentarioPostAdmin(ComentarioAdmin):
    list_display = ('autor', 'post', 'criado_em')
