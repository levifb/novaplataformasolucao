from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Professor, Usuario


class ContaAdmin(UserAdmin):
    search_fields = ('email', 'first_name', 'last_name')
    ordering = ('first_name', 'email')
    filter_horizontal = ()


@admin.register(Usuario)
class AlunoAdmin(ContaAdmin):
    list_display = ('email', 'first_name', 'last_name', 'perfil', 'lista_niveis', 'is_active')
    list_filter = ('perfil', 'niveis', 'is_active')
    filter_horizontal = ('niveis',)
    fieldsets = (
        (None, {'fields': ('email', 'password')}),
        ('Dados do aluno', {'fields': ('first_name', 'last_name', 'perfil', 'niveis')}),
        ('Acesso', {'fields': ('is_active',)}),
    )
    add_fieldsets = ((None, {
        'classes': ('wide',),
        'fields': (
            'email', 'first_name', 'last_name', 'perfil', 'niveis', 'password1', 'password2',
        ),
    }),)

    def get_queryset(self, request):
        return super().get_queryset(request).filter(is_staff=False).prefetch_related('niveis')

    @admin.display(description='níveis')
    def lista_niveis(self, obj):
        return ', '.join(n.nome for n in obj.niveis.all()) or 'nenhum'


@admin.register(Professor)
class ProfessorAdmin(ContaAdmin):
    list_display = ('email', 'first_name', 'last_name', 'is_active', 'is_superuser')
    list_filter = ('is_active',)
    fieldsets = (
        (None, {'fields': ('email', 'password')}),
        ('Dados do professor', {'fields': ('first_name', 'last_name')}),
        ('Acesso', {
            'fields': ('is_active', 'is_superuser'),
            'description': 'Superusuários podem tudo, inclusive cadastrar professores '
                           'e promover outros superusuários.',
        }),
    )
    add_fieldsets = ((None, {
        'classes': ('wide',),
        'fields': ('email', 'first_name', 'last_name', 'password1', 'password2'),
    }),)
