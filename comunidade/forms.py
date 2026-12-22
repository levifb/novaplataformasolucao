from django import forms

from .models import Post


class PostForm(forms.ModelForm):
    class Meta:
        model = Post
        fields = ['nivel', 'titulo', 'texto', 'imagem', 'arquivo', 'comentarios_habilitados']
        widgets = {
            'texto': forms.Textarea(attrs={'rows': 7}),
            'imagem': forms.FileInput(attrs={'accept': '.jpg,.jpeg,.png,.gif,.webp'}),
            'arquivo': forms.FileInput(attrs={'accept': 'application/pdf'}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['nivel'].empty_label = 'Todos os níveis'
        self.fields['nivel'].help_text = ''
