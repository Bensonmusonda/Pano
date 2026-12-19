import asyncio
from email.message import EmailMessage
import logging
import smtplib

import httpx

from app.config import get_settings

logger = logging.getLogger("pano.email")


def _send_via_smtp(
    host: str,
    port: int,
    user: str,
    password: str,
    use_tls: bool,
    sender: str,
    recipient: str,
    code: str,
    html_body: str,
) -> None:
    msg = EmailMessage()
    msg["Subject"] = f"{code} is your Pano verification code"
    msg["From"] = sender
    msg["To"] = recipient
    msg.set_content(
        f"Your Pano verification code is: {code}\n\nThis code expires in 10 minutes."
    )
    msg.add_alternative(html_body, subtype="html")

    with smtplib.SMTP(host, port, timeout=15) as server:
        if use_tls:
            server.starttls()
        if user and password:
            server.login(user, password)
        server.send_message(msg)


async def send_otp_email(email: str, code: str) -> None:
    settings = get_settings()
    html_body = (
        f"<div style='font-family:sans-serif;max-width:440px;color:#171717'>"
        f"<h2 style='margin-bottom:8px'>Your Pano sign-in code</h2>"
        f"<p style='color:#52525B;margin-top:0'>Enter this 6-digit code in Pano to continue:</p>"
        f"<div style='font-size:28px;font-weight:700;letter-spacing:0.18em;"
        f"padding:14px 18px;background:#F4F4F5;border-radius:12px;display:inline-block'>{code}</div>"
        f"<p style='color:#71717A;font-size:13px;margin-top:16px'>"
        f"This code expires in 10 minutes. If you did not request it, you can ignore this email."
        f"</p></div>"
    )

    if settings.resend_api_key:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {settings.resend_api_key}"},
                json={
                    "from": settings.email_from,
                    "to": [email],
                    "subject": f"{code} is your Pano verification code",
                    "html": html_body,
                },
            )
            resp.raise_for_status()
        return

    if settings.smtp_host:
        await asyncio.to_thread(
            _send_via_smtp,
            settings.smtp_host,
            settings.smtp_port,
            settings.smtp_user,
            settings.smtp_password,
            settings.smtp_use_tls,
            settings.email_from or settings.smtp_user,
            email,
            code,
            html_body,
        )
        return

    if settings.env == "production":
        logger.error("No email provider configured in production (set RESEND_API_KEY or SMTP_HOST).")
    logger.info("DEV EMAIL OTP for %s -> %s (valid 10 minutes)", email, code)
