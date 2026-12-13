import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import fastifyStatic from '@fastify/static'
import { buildApp } from './app.ts'
import { logMailer, resendMailer, smtpMailer, type Mailer } from './mail.ts'
import { metNo, openMeteo } from './metno.ts'
import { webPush } from './push.ts'
import { openDb } from './db.ts'
import { round } from './weather.ts'

// Settings, from the environment:
//   PORT, HOST              where to listen (3002 on 127.0.0.1)
//   ROSA_DB                 the database file (server/rosa.sqlite)
//   ROSA_PUBLIC_URL         the address people open, for links and notifications
//   ROSA_ADMINS             emails that approve points, comma separated
//   ROSA_CONTACT            an email or web address for MET Norway and Web Push (required by both)
//   RESEND_API_KEY          sign-in mail through Resend (or ROSA_SMTP=smtp://user:pass@host:587)
//   ROSA_MAIL_FROM          the sender, on a domain verified in Resend; without a mail service mail is only logged
//   ROSA_SECURE_COOKIES=0|1 cookie over HTTPS only (on in production)
//   ROSA_DEV=1              sign-in links come back in the answer, for local work
//   ROSA_TRUST_PROXY=1      behind a reverse proxy such as Traefik
const env = process.env
const production = env.NODE_ENV === 'production'
const port = Number(env.PORT) || 3002
// links in mail follow the address the app was opened at unless this is set
const configuredUrl = env.ROSA_PUBLIC_URL?.replace(/\/$/, '')
const publicUrl = configuredUrl ?? `http://localhost:${port}`
const contact = env.ROSA_CONTACT ?? ''
if (!contact) console.warn('ROSA_CONTACT is not set: MET Norway asks every app to give a way to reach it')
const dbPath = env.ROSA_DB ?? fileURLToPath(new URL('../rosa.sqlite', import.meta.url))

// the push keys live in the database, so it is opened once here for them
const keysDb = openDb(dbPath)
const pusher = webPush(keysDb, contact.includes('@') && !contact.startsWith('mailto:') ? `mailto:${contact}` : contact || publicUrl)
keysDb.close()

function mailer(): Mailer {
  const from = env.ROSA_MAIL_FROM ?? 'Dew <onboarding@resend.dev>'
  if (env.RESEND_API_KEY) return resendMailer(env.RESEND_API_KEY, from)
  if (env.ROSA_SMTP) return smtpMailer(env.ROSA_SMTP, from)
  if (production && !env.ROSA_DEV) console.warn('No RESEND_API_KEY: sign-in mail is only written to the log, so nobody can sign in')
  return logMailer(text => app.log.info(text))
}

const { app, db } = await buildApp({
  dbPath,
  admins: (env.ROSA_ADMINS ?? '').split(',').map(email => email.trim()).filter(Boolean),
  publicUrl: configuredUrl,
  mailer: mailer(),
  pusher,
  source: metNo(`rosa/0.1 ${contact}`.trim()),
  secureCookies: env.ROSA_SECURE_COOKIES ? env.ROSA_SECURE_COOKIES === '1' : production,
  dev: env.ROSA_DEV === '1',
  trustProxy: env.ROSA_TRUST_PROXY === '1',
  logger: true
})

// Built, the app is served from here too, so one process is the whole site.
const dist = fileURLToPath(new URL('../../web/dist', import.meta.url))
if (existsSync(dist)) await app.register(fastifyStatic, { root: dist })

await app.listen({ port, host: env.HOST ?? '127.0.0.1' })

// Forecasts and warnings every ten minutes; a forecast is fetched again only
// once MET Norway's Expires says it has changed.
const ROUND_EVERY = 10 * 60_000
let running = false
async function tick() {
  if (running) return
  running = true
  try { await round({ db, pusher, publicUrl, source: metNo(`rosa/0.1 ${contact}`.trim()), history: openMeteo(`rosa/0.1 ${contact}`.trim()), log: text => app.log.warn(text) }) }
  finally { running = false }
}
void tick()
const timer = setInterval(() => void tick(), ROUND_EVERY)

// Asked to stop: finish what is in flight and close the database.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    clearInterval(timer)
    void app.close().then(() => process.exit(0))
  })
}
