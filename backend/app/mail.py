"""Sends email through the SMTP server configured in .env (Python's standard library only)."""

import smtplib
import ssl
from email.message import EmailMessage

from app.config import get_settings


def send_email(to: str, subject: str, body: str) -> None:
    """Raises OSError (smtplib errors included) when the email cannot be sent."""
    settings = get_settings()
    message = EmailMessage()
    message["From"] = settings.smtp_from
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
        if settings.smtp_starttls:
            smtp.starttls(context=ssl.create_default_context())
        smtp.login(settings.smtp_user, settings.smtp_password)
        smtp.send_message(message)
