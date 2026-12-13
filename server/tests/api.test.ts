import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildApp, type Context } from '../src/app.ts'
import { resendMailer } from '../src/mail.ts'
import type { PushRow } from '../src/db.ts'
import type { ForecastSource } from '../src/metno.ts'
import type { Message } from '../src/push.ts'
import { notify, refreshSeason } from '../src/weather.ts'

/** A MET Norway answer for the next three days: warm, humid nights, wet mornings. */
function muggyForecast(): string {
  const start = new Date()
  start.setUTCMinutes(0, 0, 0)
  const timeseries = Array.from({ length: 72 }, (_, i) => {
    const time = new Date(start.getTime() + i * 3600_000)
    const hour = (time.getUTCHours() + 3) % 24
    return {
      time: time.toISOString(),
      data: {
        instant: { details: { air_temperature: hour > 10 && hour < 18 ? 24 : 15, relative_humidity: hour < 9 ? 96 : 70, wind_speed: 2 } },
        next_1_hours: { summary: { symbol_code: 'cloudy' }, details: { precipitation_amount: 0 } }
      }
    }
  })
  return JSON.stringify({ properties: { meta: { updated_at: start.toISOString() }, timeseries } })
}

let context: Context
let mail: { to: string; text: string }[]
let pushed: { device: PushRow; message: Message }[]
let fetches: number

const source: ForecastSource = async () => {
  fetches++
  return { changed: true, body: muggyForecast(), expiresAt: Date.now() + 3600_000, lastModified: 'x' }
}

beforeEach(async () => {
  mail = []
  pushed = []
  fetches = 0
  context = await buildApp({
    dbPath: ':memory:',
    admins: ['boss@example.org'],
    publicUrl: 'https://rosa.example',
    mailer: { send: async (to, _subject, text) => { mail.push({ to, text }) } },
    pusher: { publicKey: 'test-key', send: async (device, message) => { pushed.push({ device, message }); return 'sent' } },
    source,
    secureCookies: false
  })
})

afterEach(async () => { await context.app.close() })

async function signIn(email: string): Promise<string> {
  const asked = await context.app.inject({ method: 'POST', url: '/api/login', payload: { email, lang: 'bg' } })
  expect(asked.statusCode).toBe(200)
  const token = mail.at(-1)!.text.match(/#\/login\/([\w-]+)/)![1]
  const confirmed = await context.app.inject({ method: 'POST', url: '/api/login/confirm', payload: { token } })
  expect(confirmed.statusCode).toBe(200)
  const cookie = confirmed.cookies.find(c => c.name === 'rosa_session')!
  return `rosa_session=${cookie.value}`
}

describe('signing in by email', () => {
  it('sends a link that works once', async () => {
    await context.app.inject({ method: 'POST', url: '/api/login', payload: { email: 'Ana@Example.org' } })
    expect(mail[0].to).toBe('ana@example.org')
    const token = mail[0].text.match(/#\/login\/([\w-]+)/)![1]
    const first = await context.app.inject({ method: 'POST', url: '/api/login/confirm', payload: { token } })
    expect(first.json().user).toEqual({ email: 'ana@example.org', lang: 'bg', admin: false })
    const again = await context.app.inject({ method: 'POST', url: '/api/login/confirm', payload: { token } })
    expect(again.statusCode).toBe(400)
  })

  it('links back to the address the app was opened at when no public address is set', async () => {
    await context.app.close()
    context = await buildApp({
      dbPath: ':memory:', admins: [], mailer: { send: async (to, _subject, text) => { mail.push({ to, text }) } },
      pusher: { publicKey: '', send: async () => 'sent' }, source, secureCookies: false
    })
    await context.app.inject({ method: 'POST', url: '/api/login', headers: { host: 'localhost:3002' }, payload: { email: 'ana@example.org' } })
    expect(mail[0].text).toContain('http://localhost:3002/#/login/')
  })

  it('signs in with the code from the mail, in the app that asked', async () => {
    await context.app.inject({ method: 'POST', url: '/api/login', payload: { email: 'ana@example.org' } })
    const code = mail[0].text.match(/^\s+(\d{6})$/m)![1]
    const wrong = await context.app.inject({ method: 'POST', url: '/api/login/code', payload: { email: 'ana@example.org', code: code === '000000' ? '111111' : '000000' } })
    expect(wrong.json().error).toBe('bad-code')
    const right = await context.app.inject({ method: 'POST', url: '/api/login/code', payload: { email: 'Ana@example.org', code: `${code.slice(0, 3)} ${code.slice(3)}` } })
    expect(right.json().user.email).toBe('ana@example.org')
    expect(right.cookies.some(c => c.name === 'rosa_session')).toBe(true)
    // used once
    const again = await context.app.inject({ method: 'POST', url: '/api/login/code', payload: { email: 'ana@example.org', code } })
    expect(again.json().error).toBe('code-expired')
  })

  it('allows only a few guesses at a code', async () => {
    await context.app.inject({ method: 'POST', url: '/api/login', payload: { email: 'ana@example.org' } })
    const code = mail[0].text.match(/^\s+(\d{6})$/m)![1]
    const wrongCode = code === '000000' ? '111111' : '000000'
    for (let i = 0; i < 5; i++) await context.app.inject({ method: 'POST', url: '/api/login/code', payload: { email: 'ana@example.org', code: wrongCode } })
    const late = await context.app.inject({ method: 'POST', url: '/api/login/code', payload: { email: 'ana@example.org', code } })
    expect(late.json().error).toBe('code-expired')
  })

  it('renews a session in use', async () => {
    const cookie = await signIn('ana@example.org')
    const me = await context.app.inject({ method: 'GET', url: '/api/me', headers: { cookie } })
    expect(me.json().user.email).toBe('ana@example.org')
    expect(me.cookies.find(c => c.name === 'rosa_session')?.maxAge).toBe(180 * 86400)
  })

  it('does not send a second mail within a minute', async () => {
    await context.app.inject({ method: 'POST', url: '/api/login', payload: { email: 'ana@example.org' } })
    const second = await context.app.inject({ method: 'POST', url: '/api/login', payload: { email: 'ana@example.org' } })
    expect(second.statusCode).toBe(429)
  })

  it('rejects what is not an email', async () => {
    const response = await context.app.inject({ method: 'POST', url: '/api/login', payload: { email: 'nope' } })
    expect(response.statusCode).toBe(400)
  })
})

describe('points', () => {
  it('a request waits for the admin, then shows on the map with its forecast', async () => {
    const ana = await signIn('ana@example.org')
    const asked = await context.app.inject({
      method: 'POST', url: '/api/points', headers: { cookie: ana },
      payload: { name: 'Лозето', lat: 42.15, lon: 24.75, crops: ['grape', 'potato'] }
    })
    expect(asked.statusCode).toBe(201)
    const id = asked.json().point.id
    expect(asked.json().point.status).toBe('pending')

    // others do not see it yet
    const anonymous = await context.app.inject({ method: 'GET', url: '/api/points' })
    expect(anonymous.json().points).toEqual([])
    // Ana does, as pending
    const hers = await context.app.inject({ method: 'GET', url: '/api/points', headers: { cookie: ana } })
    expect(hers.json().points[0].status).toBe('pending')
    // only the admin approves
    const denied = await context.app.inject({ method: 'PATCH', url: `/api/points/${id}`, headers: { cookie: ana }, payload: { status: 'approved' } })
    expect(denied.statusCode).toBe(403)
    const boss = await signIn('boss@example.org')
    const all = await context.app.inject({ method: 'GET', url: '/api/points', headers: { cookie: boss } })
    expect(all.json().points[0].requester).toBe('ana@example.org')
    const approved = await context.app.inject({ method: 'PATCH', url: `/api/points/${id}`, headers: { cookie: boss }, payload: { status: 'approved' } })
    expect(approved.json().point.status).toBe('approved')

    const detail = await context.app.inject({ method: 'GET', url: `/api/points/${id}` })
    expect(detail.statusCode).toBe(200)
    const body = detail.json()
    expect(body.kinds).toEqual(['blight', 'downy', 'powdery', 'botrytis', 'wintercold', 'irrigation', 'rain', 'storm', 'frost', 'heat', 'spray', 'spraybees'])
    expect(body.weather.days.length).toBeGreaterThan(1)
    expect(body.weather.steps.length).toBeGreaterThan(10)
    expect(body.weather.alerts.some((alert: { kind: string }) => alert.kind === 'blight')).toBe(true)
    // the forecast is kept until it expires
    await context.app.inject({ method: 'GET', url: `/api/points/${id}` })
    expect(fetches).toBe(1)

    const map = await context.app.inject({ method: 'GET', url: '/api/points' })
    expect(map.json().points[0].risk.blight).toBeGreaterThanOrEqual(1)
  })

  it('whoever asked for a point changes its crops, and the warnings follow', async () => {
    const ana = await signIn('ana@example.org')
    const made = await context.app.inject({ method: 'POST', url: '/api/points', headers: { cookie: ana }, payload: { name: 'Нива', lat: 42.2, lon: 24.7, crops: ['vegetables'] } })
    const id = made.json().point.id
    const boss = await signIn('boss@example.org')
    await context.app.inject({ method: 'PATCH', url: `/api/points/${id}`, headers: { cookie: boss }, payload: { status: 'approved' } })
    await context.app.inject({ method: 'PUT', url: `/api/subscriptions/${id}`, headers: { cookie: ana }, payload: { kinds: ['rain', 'frost'] } })
    const before = await context.app.inject({ method: 'GET', url: `/api/points/${id}`, headers: { cookie: ana } })
    expect(before.json().canEdit).toBe('own')
    expect(before.json().weather.alerts.some((a: { kind: string }) => a.kind === 'blight')).toBe(false)

    const changed = await context.app.inject({ method: 'PATCH', url: `/api/points/${id}`, headers: { cookie: ana }, payload: { crops: ['vegetables', 'tomato'], name: 'Нива с домати' } })
    expect(changed.statusCode).toBe(200)
    const after = await context.app.inject({ method: 'GET', url: `/api/points/${id}`, headers: { cookie: ana } })
    expect(after.json().point.name).toBe('Нива с домати')
    expect(after.json().kinds).toContain('blight')
    expect(after.json().weather.alerts.some((a: { kind: string }) => a.kind === 'blight')).toBe(true)

    // but not approve, nor move an approved point, nor touch someone else's
    for (const payload of [{ status: 'rejected' }, { lat: 43, lon: 25 }]) {
      const refused = await context.app.inject({ method: 'PATCH', url: `/api/points/${id}`, headers: { cookie: ana }, payload })
      expect(refused.statusCode).toBe(403)
    }
    const ivo = await signIn('ivo@example.org')
    const other = await context.app.inject({ method: 'PATCH', url: `/api/points/${id}`, headers: { cookie: ivo }, payload: { crops: [] } })
    expect(other.statusCode).toBe(403)
    const seen = await context.app.inject({ method: 'GET', url: `/api/points/${id}`, headers: { cookie: ivo } })
    expect(seen.json().canEdit).toBeNull()
  })

  it('drops subscribed kinds the new crops no longer have', async () => {
    const boss = await signIn('boss@example.org')
    const made = await context.app.inject({ method: 'POST', url: '/api/points', headers: { cookie: boss }, payload: { name: 'Лозе', lat: 42.2, lon: 24.7, crops: ['grape'] } })
    const id = made.json().point.id
    const ana = await signIn('ana@example.org')
    await context.app.inject({ method: 'PUT', url: `/api/subscriptions/${id}`, headers: { cookie: ana }, payload: { kinds: ['downy', 'rain'] } })
    await context.app.inject({ method: 'PATCH', url: `/api/points/${id}`, headers: { cookie: boss }, payload: { crops: ['orchard'] } })
    const list = await context.app.inject({ method: 'GET', url: '/api/subscriptions', headers: { cookie: ana } })
    expect(list.json().subscriptions[0].kinds).toEqual(['rain'])
  })

  it('checks what is asked for', async () => {
    const ana = await signIn('ana@example.org')
    for (const payload of [
      { name: '', lat: 42, lon: 24, crops: [] },
      { name: 'x', lat: 95, lon: 24, crops: [] },
      { name: 'x', lat: 42, lon: 24, crops: ['bananas'] }
    ]) {
      const response = await context.app.inject({ method: 'POST', url: '/api/points', headers: { cookie: ana }, payload })
      expect(response.statusCode).toBe(400)
    }
    const anonymous = await context.app.inject({ method: 'POST', url: '/api/points', payload: { name: 'x', lat: 42, lon: 24, crops: [] } })
    expect(anonymous.statusCode).toBe(401)
  })

  it('an admin point needs no approval', async () => {
    const boss = await signIn('boss@example.org')
    const made = await context.app.inject({ method: 'POST', url: '/api/points', headers: { cookie: boss }, payload: { name: 'Нива', lat: 43, lon: 25, crops: ['potato'] } })
    expect(made.json().point.status).toBe('approved')
  })
})

describe('warnings', () => {
  it('reach the phones of people subscribed to that kind, once', async () => {
    const boss = await signIn('boss@example.org')
    const made = await context.app.inject({ method: 'POST', url: '/api/points', headers: { cookie: boss }, payload: { name: 'Нивата', lat: 42.2, lon: 24.7, crops: ['potato'] } })
    const id = made.json().point.id
    const ana = await signIn('ana@example.org')
    const sub = await context.app.inject({ method: 'PUT', url: `/api/subscriptions/${id}`, headers: { cookie: ana }, payload: { kinds: ['blight', 'downy'] } })
    // downy does not apply to potatoes and is dropped
    expect(sub.json().subscribed).toEqual(['blight'])
    await context.app.inject({ method: 'POST', url: '/api/push', headers: { cookie: ana }, payload: { endpoint: 'https://push.example/ana', keys: { p256dh: 'k', auth: 'a' } } })
    // someone subscribed only to frost hears nothing about blight
    const ivo = await signIn('ivo@example.org')
    await context.app.inject({ method: 'PUT', url: `/api/subscriptions/${id}`, headers: { cookie: ivo }, payload: { kinds: ['frost'] } })
    await context.app.inject({ method: 'POST', url: '/api/push', headers: { cookie: ivo }, payload: { endpoint: 'https://push.example/ivo', keys: { p256dh: 'k', auth: 'a' } } })

    await context.app.inject({ method: 'GET', url: `/api/points/${id}` })
    const point = context.db.prepare('SELECT * FROM points WHERE id = ?').get(id) as never
    const notifier = { db: context.db, pusher: { publicKey: '', send: async (device: PushRow, message: Message) => { pushed.push({ device, message }); return 'sent' as const } }, publicUrl: 'https://rosa.example', log: () => {} }
    await notify(notifier, point)
    expect(pushed.length).toBeGreaterThan(0)
    expect(pushed.every(p => p.device.endpoint === 'https://push.example/ana')).toBe(true)
    expect(pushed[0].message.title).toContain('Мана по картофите')
    expect(pushed[0].message.url).toBe(`https://rosa.example/#/p/${id}`)

    const count = pushed.length
    await notify(notifier, point)
    expect(pushed.length).toBe(count)
  })

  it('let each subscriber add what they grow at the point', async () => {
    const boss = await signIn('boss@example.org')
    const made = await context.app.inject({ method: 'POST', url: '/api/points', headers: { cookie: boss }, payload: { name: 'Селото', lat: 42.2, lon: 24.7, crops: ['vegetables'] } })
    const id = made.json().point.id
    const ana = await signIn('ana@example.org')
    // a beekeeper with a vineyard: their crops bring their kinds, the point's stay
    const grown = await context.app.inject({ method: 'PUT', url: `/api/subscriptions/${id}`, headers: { cookie: ana }, payload: { crops: ['apiary', 'grape', 'vegetables'] } })
    expect(grown.statusCode).toBe(200)
    expect(grown.json().myCrops).toEqual(['apiary', 'grape'])
    expect(grown.json().kinds).toEqual(expect.arrayContaining(['bees', 'downy', 'spray', 'spraybees', 'frost']))
    expect(grown.json().subscribed).toEqual([])
    // then they choose what to hear about; crops stay as they were
    const chosen = await context.app.inject({ method: 'PUT', url: `/api/subscriptions/${id}`, headers: { cookie: ana }, payload: { kinds: ['bees', 'spraybees', 'blight'] } })
    expect(chosen.json().subscribed).toEqual(['bees', 'spraybees'])
    const detail = (await context.app.inject({ method: 'GET', url: `/api/points/${id}`, headers: { cookie: ana } })).json()
    expect(detail.myCrops).toEqual(['apiary', 'grape'])
    expect(detail.kinds).toContain('bees')
    // others still see only the point's crops
    const other = (await context.app.inject({ method: 'GET', url: `/api/points/${id}` })).json()
    expect(other.kinds).not.toContain('bees')
    expect(other.weather.alerts.some((alert: { kind: string }) => alert.kind === 'bees' || alert.kind === 'downy')).toBe(false)
    // dropping the apiary drops its kinds
    const dropped = await context.app.inject({ method: 'PUT', url: `/api/subscriptions/${id}`, headers: { cookie: ana }, payload: { crops: ['grape'] } })
    expect(dropped.json().subscribed).toEqual(['spraybees'])
    const bad = await context.app.inject({ method: 'PUT', url: `/api/subscriptions/${id}`, headers: { cookie: ana }, payload: { crops: ['bananas'] } })
    expect(bad.statusCode).toBe(400)
  })

  it('sends spraying windows for tomorrow only, without a level', async () => {
    const boss = await signIn('boss@example.org')
    const made = await context.app.inject({ method: 'POST', url: '/api/points', headers: { cookie: boss }, payload: { name: 'Нивата', lat: 42.2, lon: 24.7, crops: [] } })
    const id = made.json().point.id
    await context.app.inject({ method: 'PUT', url: `/api/subscriptions/${id}`, headers: { cookie: boss }, payload: { kinds: ['spray'] } })
    await context.app.inject({ method: 'POST', url: '/api/push', headers: { cookie: boss }, payload: { endpoint: 'https://push.example/boss', keys: { p256dh: 'k', auth: 'a' } } })
    await context.app.inject({ method: 'GET', url: `/api/points/${id}` })
    const point = context.db.prepare('SELECT * FROM points WHERE id = ?').get(id) as never
    await notify({ db: context.db, pusher: { publicKey: '', send: async (device: PushRow, message: Message) => { pushed.push({ device, message }); return 'sent' as const } }, publicUrl: '', log: () => {} }, point)
    expect(pushed.length).toBe(1)
    expect(pushed[0].message.title).toBe('Нивата: Прозорец за пръскане')
  })

  it('fetch the season once, from 1 January, and show its figures', async () => {
    const boss = await signIn('boss@example.org')
    const made = await context.app.inject({ method: 'POST', url: '/api/points', headers: { cookie: boss }, payload: { name: 'Градината', lat: 42.2, lon: 24.7, crops: ['orchard', 'vegetables'] } })
    const id = made.json().point.id
    const point = context.db.prepare('SELECT * FROM points WHERE id = ?').get(id) as never
    const calls: string[] = []
    const daily = (start: number, count: number) => {
      const time = Array.from({ length: count }, (_, i) => new Date(start + i * 86400_000).toISOString().slice(0, 10))
      return { daily: { time, temperature_2m_max: time.map(() => 20), temperature_2m_min: time.map(() => 10),
        precipitation_sum: time.map(() => 0), et0_fao_evapotranspiration: time.map(() => 4) } }
    }
    const now = Date.now()
    const yearStart = Date.parse(`${new Date(now).getUTCFullYear()}-01-01T12:00:00Z`)
    const history = {
      archive: async (_lat: number, _lon: number, start: string, end: string) => {
        calls.push(`archive ${start}`)
        return daily(Date.parse(`${start}T12:00:00Z`), Math.max(0, Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86400_000) + 1))
      },
      recent: async () => { calls.push('recent'); return daily(now - 14 * 86400_000, 18) }
    }
    expect(await refreshSeason(context.db, history, point, now)).toBe(true)
    // half a day later nothing is fetched; the archive is fetched once only
    expect(await refreshSeason(context.db, history, point, now + 3600_000)).toBe(false)
    await refreshSeason(context.db, history, point, now + 13 * 3600_000)
    if (now - yearStart > 8 * 86400_000) expect(calls.filter(call => call.startsWith('archive'))).toHaveLength(1)
    expect(calls.filter(call => call === 'recent')).toHaveLength(2)

    const detail = (await context.app.inject({ method: 'GET', url: `/api/points/${id}` })).json()
    // 7 dry days at 4 mm a day
    expect(detail.weather.season.waterBalance).toBe(-28)
    expect(detail.weather.season.since).toMatch(/^\d{4}-01-01$/)
    expect(typeof detail.weather.season.codling.sum).toBe('number')
  })

  it('unsubscribes when no kinds are left', async () => {
    const boss = await signIn('boss@example.org')
    const made = await context.app.inject({ method: 'POST', url: '/api/points', headers: { cookie: boss }, payload: { name: 'Нивата', lat: 42.2, lon: 24.7, crops: [] } })
    const id = made.json().point.id
    await context.app.inject({ method: 'PUT', url: `/api/subscriptions/${id}`, headers: { cookie: boss }, payload: { kinds: ['rain'] } })
    const off = await context.app.inject({ method: 'PUT', url: `/api/subscriptions/${id}`, headers: { cookie: boss }, payload: { kinds: [] } })
    expect(off.json().subscribed).toBeNull()
    const list = await context.app.inject({ method: 'GET', url: '/api/subscriptions', headers: { cookie: boss } })
    expect(list.json().subscriptions).toEqual([])
  })
})

describe('mail through Resend', () => {
  it('sends the message to the API with the key', async () => {
    const calls: { url: string; init: RequestInit }[] = []
    const fake = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response('{"id":"1"}') }) as unknown as typeof fetch
    await resendMailer('re_test', 'Dew <noreply@example.org>', fake).send('ana@example.org', 'Sign in', 'hello')
    expect(calls[0].url).toBe('https://api.resend.com/emails')
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer re_test')
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ from: 'Dew <noreply@example.org>', to: ['ana@example.org'], subject: 'Sign in', text: 'hello' })
  })

  it('reports a refused mail instead of claiming it was sent', async () => {
    await context.app.close()
    const failing = (async () => new Response('{"message":"domain not verified"}', { status: 403 })) as unknown as typeof fetch
    context = await buildApp({
      dbPath: ':memory:', admins: [], mailer: resendMailer('re_test', 'x@example.org', failing),
      pusher: { publicKey: '', send: async () => 'sent' }, source, secureCookies: false
    })
    const response = await context.app.inject({ method: 'POST', url: '/api/login', payload: { email: 'ana@example.org' } })
    expect(response.statusCode).toBe(502)
    expect(response.json()).toEqual({ error: 'mail-failed', detail: 'Resend 403: domain not verified' })
  })
})
