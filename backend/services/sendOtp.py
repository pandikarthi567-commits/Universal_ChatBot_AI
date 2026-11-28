import os, sys, json, smtplib, ssl, html
from email.message import EmailMessage
from datetime import datetime, timezone

def build_message(data):
    msg = EmailMessage()
    msg['From'] = os.environ['SMTP_FROM']
    msg['To'] = data['email']
    message = data['message']
    msg['Subject'] = message['subject']
    msg.set_content(message['text'])
    msg.add_alternative(message['html'], subtype='html')
    return msg

def main():
    msg = build_message(json.load(sys.stdin))
    context = ssl.create_default_context()
    host = os.environ['SMTP_HOST']
    port = int(os.environ.get('SMTP_PORT', '587'))
    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=15, context=context) as smtp:
            smtp.login(os.environ['SMTP_USER'], os.environ['SMTP_PASSWORD'])
            smtp.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=15) as smtp:
            smtp.ehlo(); smtp.starttls(context=context); smtp.ehlo()
            smtp.login(os.environ['SMTP_USER'], os.environ['SMTP_PASSWORD'])
            smtp.send_message(msg)
if __name__ == '__main__':
    try: main()
    except Exception as exc:
        print(type(exc).__name__, file=sys.stderr)
        sys.exit(1)
