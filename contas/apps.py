from django.apps import AppConfig
from django.db.models.signals import post_migrate


class ContasConfig(AppConfig):
    name = 'contas'
    verbose_name = 'Contas'

    def ready(self):
        from . import signals

        post_migrate.connect(signals.sincronizar_grupo_professores)
