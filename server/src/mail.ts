import nodemailer from 'nodemailer'

export interface Mailer {
  send(to: string, subject: string, text: string): Promise<void>
}

/** Mail through the SMTP server in ROSA_SMTP (smtp://user:pass@host:587), from ROSA_MAIL_FROM. */
export function smtpMailer(url: string, from: string): Mailer {
  const transport = nodemailer.createTransport(url)
  return {
    async send(to, subject, text) {
      await transport.sendMail({ from, to, subject, text })
    }
  }
}

/** Mail through Resend's API (https://resend.com), with the key in RESEND_API_KEY. */
export function resendMailer(apiKey: string, from: string, fetcher: typeof fetch = fetch): Mailer {
  return {
    async send(to, subject, text) {
      const response = await fetcher('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [to], subject, text }),
        signal: AbortSignal.timeout(15_000)
      })
      if (!response.ok) {
        const body = await response.text()
        let message = body
        try { message = JSON.parse(body).message ?? body } catch {}
        throw new Error(`Resend ${response.status}: ${message}`.slice(0, 300))
      }
    }
  }
}

/** Without Resend or SMTP (on a developer's machine) the message goes to the log instead. */
export function logMailer(log: (text: string) => void): Mailer {
  return {
    async send(to, subject, text) {
      log(`mail to ${to}: ${subject}\n${text}`)
    }
  }
}
