from django.core.exceptions import ValidationError
from django.db import models

from nucleo.models import Nivel


class Horario(models.Model):
    """Campos comuns à grade semanal e às aulas avulsas."""

    hora_inicio = models.TimeField('início')
    hora_fim = models.TimeField('fim')
    rotulo = models.CharField(
        'rótulo', max_length=100, blank=True,
        help_text='Ex.: Nível 1 avançado. Aparece no lugar do nome do nível.',
    )
    link_meet = models.URLField('link do Meet', blank=True)

    class Meta:
        abstract = True

    def clean(self):
        if self.hora_inicio and self.hora_fim and self.hora_fim <= self.hora_inicio:
            raise ValidationError(
                {'hora_fim': 'O horário de fim deve ser depois do horário de início.'}
            )

    @property
    def nome(self):
        return self.rotulo or self.nivel.nome


class HorarioAula(Horario):
    """Aula fixa da grade semanal."""

    DIAS_SEMANA = [
        (0, 'segunda-feira'),
        (1, 'terça-feira'),
        (2, 'quarta-feira'),
        (3, 'quinta-feira'),
        (4, 'sexta-feira'),
        (5, 'sábado'),
        (6, 'domingo'),
    ]

    nivel = models.ForeignKey(
        Nivel, verbose_name='nível', on_delete=models.CASCADE, related_name='horarios'
    )
    dia_semana = models.PositiveSmallIntegerField('dia da semana', choices=DIAS_SEMANA)

    class Meta:
        verbose_name = 'horário de aula'
        verbose_name_plural = 'horários de aula'
        ordering = ['nivel__numero', 'dia_semana', 'hora_inicio']

    def __str__(self):
        return f'{self.nome}, {self.get_dia_semana_display()} às {self.hora_inicio:%H:%M}'


class AulaExtra(Horario):
    """Aula em data específica. Acontece mesmo durante um recesso."""

    nivel = models.ForeignKey(
        Nivel, verbose_name='nível', on_delete=models.CASCADE, related_name='aulas_extras'
    )
    data = models.DateField('data')

    class Meta:
        verbose_name = 'aula avulsa'
        verbose_name_plural = 'aulas avulsas'
        ordering = ['data', 'hora_inicio']

    def __str__(self):
        return f'{self.nome}, {self.data:%d/%m/%Y} às {self.hora_inicio:%H:%M}'


class AulaCancelada(models.Model):
    """Cancela uma única data da grade semanal. A aula aparece riscada."""

    horario = models.ForeignKey(
        HorarioAula, verbose_name='aula da grade', on_delete=models.CASCADE,
        related_name='cancelamentos',
    )
    data = models.DateField('data')
    motivo = models.CharField(
        'motivo', max_length=200, blank=True, help_text='Opcional. Os alunos veem este texto.'
    )

    class Meta:
        verbose_name = 'aula cancelada'
        verbose_name_plural = 'aulas canceladas'
        ordering = ['data']
        constraints = [
            models.UniqueConstraint(
                fields=['horario', 'data'],
                name='cancelamento_unico',
                violation_error_message='Essa aula já está cancelada nessa data.',
            ),
        ]

    def __str__(self):
        return f'{self.horario}, cancelada em {self.data:%d/%m/%Y}'

    def clean(self):
        if self.horario_id and self.data and self.data.weekday() != self.horario.dia_semana:
            dia = self.horario.get_dia_semana_display()
            raise ValidationError({'data': f'Essa aula acontece em outro dia da semana ({dia}).'})


class Recesso(models.Model):
    """Período em que a grade semanal não acontece."""

    descricao = models.CharField('descrição', max_length=100)
    inicio = models.DateField('início')
    fim = models.DateField('fim')

    class Meta:
        verbose_name = 'recesso'
        verbose_name_plural = 'recessos'
        ordering = ['inicio']

    def __str__(self):
        return f'{self.descricao} ({self.inicio:%d/%m/%Y} a {self.fim:%d/%m/%Y})'

    def clean(self):
        if self.inicio and self.fim and self.fim < self.inicio:
            raise ValidationError({'fim': 'O fim do recesso deve ser depois do início.'})
