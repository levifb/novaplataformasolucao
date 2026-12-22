from django.db import migrations

NIVEIS = [
    (1, 'Nível 1', '6º e 7º ano'),
    (2, 'Nível 2', '8º e 9º ano'),
    (3, 'Nível 3', 'Ensino Médio'),
]


def criar(apps, schema_editor):
    Nivel = apps.get_model('nucleo', 'Nivel')
    for numero, nome, descricao in NIVEIS:
        Nivel.objects.get_or_create(
            numero=numero, defaults={'nome': nome, 'descricao': descricao}
        )


class Migration(migrations.Migration):
    dependencies = [('nucleo', '0001_initial')]
    operations = [migrations.RunPython(criar, migrations.RunPython.noop)]
