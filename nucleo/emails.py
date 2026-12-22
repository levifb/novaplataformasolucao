import logging

from django.core.mail import EmailMessage

logger = logging.getLogger(__name__)


def enviar_email(destinatario, assunto, corpo):
    """Envia sem interromper quem chamou: falha de SMTP vai para o log."""
    try:
        EmailMessage(subject=assunto, body=corpo, to=[destinatario]).send()
    except Exception:
        logger.exception('Falha ao enviar o email "%s"', assunto)
