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

/** Without SMTP (on a developer's machine) the message goes to the log instead. */
export function logMailer(log: (text: string) => void): Mailer {
  return {
    async send(to, subject, text) {
      log(`mail to ${to}: ${subject}\n${text}`)
    }
  }
}
