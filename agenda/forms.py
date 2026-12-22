from django import forms

from .models import AulaCancelada, AulaExtra


class AulaExtraForm(forms.ModelForm):
    class Meta:
        model = AulaExtra
        fields = ['nivel', 'data', 'hora_inicio', 'hora_fim', 'link_meet']
        widgets = {
            'data': forms.DateInput(attrs={'type': 'date'}, format='%Y-%m-%d'),
            'hora_inicio': forms.TimeInput(attrs={'type': 'time'}, format='%H:%M'),
            'hora_fim': forms.TimeInput(attrs={'type': 'time'}, format='%H:%M'),
        }
        help_texts = {'link_meet': 'Opcional. Em branco, a aula usa o link do Meet do nível.'}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['nivel'].empty_label = None

    def save(self, commit=True):
        aula = super().save(commit=False)
        if not aula.link_meet:
            herdado = aula.nivel.horarios.exclude(link_meet='').first()
            aula.link_meet = herdado.link_meet if herdado else ''
        if commit:
            aula.save()
        return aula


class CancelarAulaForm(forms.ModelForm):
    class Meta:
        model = AulaCancelada
        fields = ['horario', 'data', 'motivo']
        widgets = {
            'data': forms.DateInput(attrs={'type': 'date'}, format='%Y-%m-%d'),
            'motivo': forms.TextInput(attrs={'placeholder': 'Ex.: feriado'}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['horario'].empty_label = None
