"""Validação de uploads pela extensão e pelos primeiros bytes do arquivo."""

from pathlib import PurePath

from django.core.exceptions import ValidationError
from django.utils.deconstruct import deconstructible

MB = 1024 * 1024


@deconstructible
class TipoDeArquivo:
    def __init__(self, assinaturas, limite_mb, mensagem):
        self.assinaturas = assinaturas  # {extensão: prefixo de bytes}
        self.limite_mb = limite_mb
        self.mensagem = mensagem

    def __call__(self, arquivo):
        extensao = PurePath(arquivo.name).suffix.lower().lstrip('.')
        prefixo = self.assinaturas.get(extensao)
        if prefixo is None:
            raise ValidationError(self.mensagem)
        # Só confere o conteúdo do que acabou de ser enviado: reabrir no admin
        # um registro cujo arquivo já está gravado não relê o disco.
        if getattr(arquivo, '_committed', False):
            return
        if arquivo.size > self.limite_mb * MB:
            raise ValidationError(f'O arquivo passa do limite de {self.limite_mb} MB.')
        arquivo.seek(0)
        inicio = arquivo.read(len(prefixo))
        arquivo.seek(0)
        if inicio != prefixo:
            raise ValidationError(self.mensagem)

    def __eq__(self, outro):
        return isinstance(outro, TipoDeArquivo) and vars(self) == vars(outro)

    __hash__ = None


validar_pdf = TipoDeArquivo({'pdf': b'%PDF'}, 50, 'Envie um arquivo PDF.')
validar_imagem = TipoDeArquivo(
    {
        'jpg': b'\xff\xd8\xff',
        'jpeg': b'\xff\xd8\xff',
        'png': b'\x89PNG',
        'gif': b'GIF8',
        'webp': b'RIFF',
    },
    10,
    'Envie uma imagem JPG, PNG, GIF ou WebP.',
)
