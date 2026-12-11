import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify'
import cookie from '@fastify/cookie'
import { CROPS, isKind, kindsFor, worst } from '../../core/src/alerts.ts'
import { localDate } from '../../core/src/forecast.ts'
import { isLang, SHARED, type Lang } from '../../core/src/i18n.ts'
import { hashToken, newToken, normalEmail } from './auth.ts'
import { openDb, type Db, type PointRow, type SubscriptionRow, type UserRow } from './db.ts'
import type { Mailer } from './mail.ts'
import type { ForecastSource } from './metno.ts'
import type { Pusher } from './push.ts'
import { crops, refresh, weatherOf } from './weather.ts'

export interface Options {
  dbPath: string
  /** Emails that may approve and edit points. */
  admins: string[]
  /** The address people open; without it, links go back to the address the request came to. */
  publicUrl?: string
  mailer: Mailer
  pusher: Pusher
  source: ForecastSource
  secureCookies: boolean
  /** On a developer's machine: the sign-in link comes back in the answer too. */
  dev?: boolean
  logger?: boolean
  /** Behind a reverse proxy (Traefik in Dokploy): take the protocol and address from its headers. */
  trustProxy?: boolean
}

const SESSION = 'rosa_session'
const SESSION_DAYS = 180
const LINK_MINUTES = 30
const MAX_PENDING = 5
const MAX_NAME = 60

export interface Context { app: FastifyInstance; db: Db }

export async function buildApp(options: Options): Promise<Context> {
  const db = openDb(options.dbPath)
  const app = Fastify({ logger: options.logger ?? false, bodyLimit: 64 * 1024, trustProxy: options.trustProxy ?? false })
  await app.register(cookie)
  app.addHook('onClose', () => db.close())
  const admins = new Set(options.admins.map(email => email.toLowerCase()))

  const sql = {
    user: db.prepare('SELECT * FROM users WHERE id = ?'),
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    addUser: db.prepare('INSERT INTO users (email, lang, created_at) VALUES (?, ?, ?)'),
    session: db.prepare('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?'),
    point: db.prepare('SELECT * FROM points WHERE id = ?'),
    subscription: db.prepare('SELECT * FROM subscriptions WHERE user_id = ? AND point_id = ?')
  }

  // ---------- who is asking ----------

  function currentUser(request: FastifyRequest): UserRow | null {
    const token = request.cookies[SESSION]
    if (!token) return null
    const row = sql.session.get(hashToken(token), Date.now()) as { user_id: number } | undefined
    return row ? (sql.user.get(row.user_id) as unknown as UserRow) : null
  }

  const isAdmin = (user: UserRow | null) => !!user && admins.has(user.email)

  function fail(reply: FastifyReply, code: number, error: string) {
    return reply.code(code).send({ error })
  }

  function requireUser(request: FastifyRequest, reply: FastifyReply): UserRow | null {
    const user = currentUser(request)
    if (!user) fail(reply, 401, 'not-signed-in')
    return user
  }

  function requireAdmin(request: FastifyRequest, reply: FastifyReply): UserRow | null {
    const user = currentUser(request)
    if (!user) fail(reply, 401, 'not-signed-in')
    else if (!isAdmin(user)) { fail(reply, 403, 'not-admin'); return null }
    return user
  }

  function baseUrl(request: FastifyRequest): string {
    return options.publicUrl ?? `${request.protocol}://${request.headers.host}`
  }

  const field = (body: unknown, key: string): unknown =>
    body && typeof body === 'object' ? (body as Record<string, unknown>)[key] : undefined

  function userOut(user: UserRow | null) {
    return user ? { email: user.email, lang: user.lang, admin: isAdmin(user) } : null
  }

  // ---------- signing in with a link by email ----------

  const lastMail = new Map<string, number>()

  app.get('/api/me', request => ({ user: userOut(currentUser(request)) }))

  app.post('/api/login', async (request, reply) => {
    const email = normalEmail(field(request.body, 'email'))
    if (!email) return fail(reply, 400, 'bad-email')
    const given = field(request.body, 'lang')
    const lang: Lang = isLang(given) ? given : 'bg'
    // one mail a minute per address, so the form cannot be used to flood someone
    const now = Date.now()
    if ((lastMail.get(email) ?? 0) > now - 60_000) return fail(reply, 429, 'wait-a-minute')
    lastMail.set(email, now)
    const token = newToken()
    db.prepare('DELETE FROM login_links WHERE expires_at < ?').run(now)
    db.prepare('INSERT INTO login_links (token_hash, email, expires_at) VALUES (?, ?, ?)').run(hashToken(token), email, now + LINK_MINUTES * 60_000)
    // The link opens the app, which then confirms it with a POST: mail
    // scanners that follow links would otherwise use it up.
    const link = `${baseUrl(request)}/#/login/${token}`
    const text = lang === 'bg'
      ? `Здравей,\n\nза да влезеш в Роса, отвори тази връзка (важи ${LINK_MINUTES} минути):\n\n${link}\n\nАко не си я искал(а), просто не обръщай внимание на писмото.`
      : `Hello,\n\nto sign in to Rosa, open this link (it works for ${LINK_MINUTES} minutes):\n\n${link}\n\nIf you did not ask for it, ignore this message.`
    try {
      await options.mailer.send(email, lang === 'bg' ? 'Вход в Роса' : 'Sign in to Rosa', text)
    } catch (error) {
      request.log.error(error)
      lastMail.delete(email)
      // the mail service's own words (never the key), so whoever set it up sees what to fix
      return reply.code(502).send({ error: 'mail-failed', detail: (error as Error).message.slice(0, 300) })
    }
    return { sent: true, ...(options.dev ? { devLink: link } : {}) }
  })

  app.post('/api/login/confirm', (request, reply) => {
    const token = field(request.body, 'token')
    if (typeof token !== 'string' || token.length > 100) return fail(reply, 400, 'bad-link')
    const hash = hashToken(token)
    const link = db.prepare('SELECT * FROM login_links WHERE token_hash = ? AND expires_at > ?').get(hash, Date.now()) as { email: string } | undefined
    db.prepare('DELETE FROM login_links WHERE token_hash = ?').run(hash)
    if (!link) return fail(reply, 400, 'bad-link')
    const given = field(request.body, 'lang')
    let user = sql.userByEmail.get(link.email) as unknown as UserRow | undefined
    if (!user) {
      sql.addUser.run(link.email, isLang(given) ? given : 'bg', Date.now())
      user = sql.userByEmail.get(link.email) as unknown as UserRow
    }
    const session = newToken()
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(hashToken(session), user.id, Date.now() + SESSION_DAYS * 86400_000)
    reply.setCookie(SESSION, session, {
      path: '/', httpOnly: true, sameSite: 'lax', secure: options.secureCookies, maxAge: SESSION_DAYS * 86400
    })
    return { user: userOut(user) }
  })

  app.post('/api/logout', (request, reply) => {
    const token = request.cookies[SESSION]
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
    reply.clearCookie(SESSION, { path: '/' })
    return { ok: true }
  })

  app.put('/api/me', (request, reply) => {
    const user = requireUser(request, reply)
    if (!user) return reply
    const lang = field(request.body, 'lang')
    if (!isLang(lang)) return fail(reply, 400, 'bad-lang')
    db.prepare('UPDATE users SET lang = ? WHERE id = ?').run(lang, user.id)
    return { user: userOut({ ...user, lang }) }
  })

  // ---------- points ----------

  function pointOut(point: PointRow, withWeather: boolean) {
    const out: Record<string, unknown> = {
      id: point.id, name: point.name, lat: point.lat, lon: point.lon,
      crops: crops(point), note: point.note, status: point.status
    }
    if (withWeather) {
      const weather = weatherOf(db, point)
      if (weather) {
        const soon = weather.days.slice(0, 3).map(day => day.date)
        out.risk = worst(weather.alerts.filter(alert => soon.includes(alert.date)))
        // the pin shows the weather now: the step under way, or the next one
        const now = Date.now()
        const step = weather.steps.find(s => Date.parse(s.time) + s.hours * 3600_000 > now)
        if (step) out.now = { symbol: step.symbol, temp: step.temp }
      }
    }
    return out
  }

  function pointInput(body: unknown, partial: boolean): Partial<Pick<PointRow, 'name' | 'lat' | 'lon' | 'crops' | 'note'>> | string {
    const out: Partial<Pick<PointRow, 'name' | 'lat' | 'lon' | 'crops' | 'note'>> = {}
    const name = field(body, 'name'), lat = field(body, 'lat'), lon = field(body, 'lon')
    const cropList = field(body, 'crops'), note = field(body, 'note')
    if (name !== undefined || !partial) {
      if (typeof name !== 'string' || !name.trim() || name.trim().length > MAX_NAME) return 'bad-name'
      out.name = name.trim()
    }
    if (lat !== undefined || lon !== undefined || !partial) {
      if (typeof lat !== 'number' || typeof lon !== 'number' || Math.abs(lat) > 85 || Math.abs(lon) > 180) return 'bad-place'
      out.lat = Math.round(lat * 1e5) / 1e5
      out.lon = Math.round(lon * 1e5) / 1e5
    }
    if (cropList !== undefined || !partial) {
      const list = Array.isArray(cropList) ? cropList : []
      if (!list.every(crop => (CROPS as readonly unknown[]).includes(crop))) return 'bad-crops'
      out.crops = JSON.stringify([...new Set(list)])
    }
    if (note !== undefined) {
      if (typeof note !== 'string' || note.length > 500) return 'bad-note'
      out.note = note.trim()
    }
    return out
  }

  app.get('/api/points', request => {
    const user = currentUser(request)
    const approved = db.prepare("SELECT * FROM points WHERE status = 'approved' ORDER BY name").all() as unknown as PointRow[]
    const points = approved.map(point => pointOut(point, true))
    // people see their own requests on the map; the admin sees everyone's
    if (user) {
      const own = (isAdmin(user)
        ? db.prepare("SELECT p.*, u.email AS requester FROM points p LEFT JOIN users u ON u.id = p.requested_by WHERE p.status != 'approved' ORDER BY p.created_at DESC").all()
        : db.prepare("SELECT * FROM points WHERE status != 'approved' AND requested_by = ? ORDER BY created_at DESC").all(user.id)) as unknown as (PointRow & { requester?: string })[]
      for (const point of own) points.push({ ...pointOut(point, false), ...(point.requester ? { requester: point.requester } : {}) })
    }
    return { points }
  })

  app.get<{ Params: { id: string } }>('/api/points/:id', async (request, reply) => {
    const user = currentUser(request)
    const point = sql.point.get(Number(request.params.id)) as unknown as PointRow | undefined
    const mine = !!user && point?.requested_by === user.id
    if (!point || (point.status !== 'approved' && !mine && !isAdmin(user))) return fail(reply, 404, 'no-such-point')
    if (point.status === 'approved') {
      // a point approved a moment ago has no forecast yet: fetch it now
      try { await refresh(db, options.source, point) } catch (error) { request.log.warn(error) }
    }
    const weather = point.status === 'approved' ? weatherOf(db, point) : null
    const now = Date.now()
    const subscription = user ? (sql.subscription.get(user.id, point.id) as unknown as SubscriptionRow | undefined) : undefined
    return {
      point: pointOut(point, false),
      kinds: kindsFor(crops(point)),
      subscribed: subscription ? JSON.parse(subscription.kinds) : null,
      weather: weather && {
        updatedAt: weather.updatedAt,
        days: weather.days.slice(0, 9),
        // the next two days hour by hour, for the chart
        steps: weather.steps.filter(step => Date.parse(step.time) >= now - 3600_000 && step.hours === 1).slice(0, 48),
        alerts: weather.alerts,
        today: localDate(now)
      }
    }
  })

  app.post('/api/points', (request, reply) => {
    const user = requireUser(request, reply)
    if (!user) return reply
    const input = pointInput(request.body, false)
    if (typeof input === 'string') return fail(reply, 400, input)
    const admin = isAdmin(user)
    if (!admin) {
      const pending = db.prepare("SELECT COUNT(*) AS n FROM points WHERE requested_by = ? AND status = 'pending'").get(user.id) as { n: number }
      if (pending.n >= MAX_PENDING) return fail(reply, 409, 'too-many-requests')
    }
    const result = db.prepare('INSERT INTO points (name, lat, lon, crops, note, status, requested_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(input.name!, input.lat!, input.lon!, input.crops!, input.note ?? '', admin ? 'approved' : 'pending', user.id, Date.now())
    const point = sql.point.get(Number(result.lastInsertRowid)) as unknown as PointRow
    return reply.code(201).send({ point: pointOut(point, false) })
  })

  app.patch<{ Params: { id: string } }>('/api/points/:id', (request, reply) => {
    if (!requireAdmin(request, reply)) return reply
    const point = sql.point.get(Number(request.params.id)) as unknown as PointRow | undefined
    if (!point) return fail(reply, 404, 'no-such-point')
    const input = pointInput(request.body, true)
    if (typeof input === 'string') return fail(reply, 400, input)
    const status = field(request.body, 'status')
    if (status !== undefined && !['pending', 'approved', 'rejected'].includes(status as string)) return fail(reply, 400, 'bad-status')
    const next = { ...point, ...input, ...(status ? { status: status as PointRow['status'] } : {}) }
    db.prepare('UPDATE points SET name = ?, lat = ?, lon = ?, crops = ?, note = ?, status = ? WHERE id = ?')
      .run(next.name, next.lat, next.lon, next.crops, next.note, next.status, point.id)
    // a moved point needs a new forecast
    if (next.lat !== point.lat || next.lon !== point.lon) db.prepare('DELETE FROM forecasts WHERE point_id = ?').run(point.id)
    return { point: pointOut(next, false) }
  })

  app.delete<{ Params: { id: string } }>('/api/points/:id', (request, reply) => {
    const user = requireUser(request, reply)
    if (!user) return reply
    const point = sql.point.get(Number(request.params.id)) as unknown as PointRow | undefined
    if (!point) return fail(reply, 404, 'no-such-point')
    // the admin removes any point; a person may withdraw a request not yet approved
    const own = point.requested_by === user.id && point.status !== 'approved'
    if (!isAdmin(user) && !own) return fail(reply, 403, 'not-admin')
    db.prepare('DELETE FROM points WHERE id = ?').run(point.id)
    return { ok: true }
  })

  // ---------- subscriptions ----------

  app.get('/api/subscriptions', (request, reply) => {
    const user = requireUser(request, reply)
    if (!user) return reply
    const rows = db.prepare(`SELECT s.point_id, s.kinds, p.name FROM subscriptions s JOIN points p ON p.id = s.point_id
      WHERE s.user_id = ? ORDER BY p.name`).all(user.id) as unknown as { point_id: number; kinds: string; name: string }[]
    return { subscriptions: rows.map(row => ({ pointId: row.point_id, name: row.name, kinds: JSON.parse(row.kinds) })) }
  })

  app.put<{ Params: { pointId: string } }>('/api/subscriptions/:pointId', (request, reply) => {
    const user = requireUser(request, reply)
    if (!user) return reply
    const point = sql.point.get(Number(request.params.pointId)) as unknown as PointRow | undefined
    if (!point || point.status !== 'approved') return fail(reply, 404, 'no-such-point')
    const given = field(request.body, 'kinds')
    if (!Array.isArray(given) || !given.every(isKind)) return fail(reply, 400, 'bad-kinds')
    const allowed = new Set(kindsFor(crops(point)))
    const kinds = [...new Set(given)].filter(kind => allowed.has(kind))
    if (!kinds.length) {
      db.prepare('DELETE FROM subscriptions WHERE user_id = ? AND point_id = ?').run(user.id, point.id)
      return { subscribed: null }
    }
    db.prepare(`INSERT INTO subscriptions (user_id, point_id, kinds) VALUES (?, ?, ?)
      ON CONFLICT(user_id, point_id) DO UPDATE SET kinds = excluded.kinds`).run(user.id, point.id, JSON.stringify(kinds))
    return { subscribed: kinds }
  })

  // ---------- notifications on this device ----------

  app.get('/api/push/key', () => ({ key: options.pusher.publicKey }))

  app.post('/api/push', (request, reply) => {
    const user = requireUser(request, reply)
    if (!user) return reply
    const endpoint = field(request.body, 'endpoint')
    const keys = field(request.body, 'keys')
    const p256dh = field(keys, 'p256dh'), auth = field(keys, 'auth')
    if (typeof endpoint !== 'string' || !endpoint.startsWith('https://') || endpoint.length > 1000
      || typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100) {
      return fail(reply, 400, 'bad-subscription')
    }
    db.prepare(`INSERT INTO push_endpoints (user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`)
      .run(user.id, endpoint, p256dh, auth, Date.now())
    return { ok: true }
  })

  app.delete('/api/push', (request, reply) => {
    const user = requireUser(request, reply)
    if (!user) return reply
    db.prepare('DELETE FROM push_endpoints WHERE user_id = ? AND endpoint = ?').run(user.id, String(field(request.body, 'endpoint') ?? ''))
    return { ok: true }
  })

  /** A notification right now, so people can see that it reaches them. */
  app.post('/api/push/test', async (request, reply) => {
    const user = requireUser(request, reply)
    if (!user) return reply
    const lang: Lang = isLang(user.lang) ? user.lang : 'bg'
    const devices = db.prepare('SELECT * FROM push_endpoints WHERE user_id = ?').all(user.id) as unknown as import('./db.ts').PushRow[]
    let sent = 0
    for (const device of devices) {
      const result = await options.pusher.send(device, {
        title: lang === 'bg' ? 'Роса' : 'Rosa',
        body: lang === 'bg' ? 'Известията работят. Тук ще идват предупрежденията.' : 'Notifications work. Warnings will arrive here.',
        url: `${baseUrl(request)}/#/`, tag: 'test'
      }).catch(() => 'failed' as const)
      if (result === 'gone') db.prepare('DELETE FROM push_endpoints WHERE id = ?').run(device.id)
      if (result === 'sent') sent++
    }
    return { sent }
  })

  // the kinds' names and explanations, so the app and the server say the same
  app.get('/api/kinds', () => ({ bg: SHARED.bg.kinds, en: SHARED.en.kinds }))

  return { app, db }
}
