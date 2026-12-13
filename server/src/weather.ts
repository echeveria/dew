import { evaluate, GOOD_NEWS, kindsFor, type Alert, type KindId } from '../../core/src/alerts.ts'
import { localDate, parseMetNo, summarize, type Day, type Step } from '../../core/src/forecast.ts'
import { dayName, isLang, SHARED, type Lang } from '../../core/src/i18n.ts'
import type { Db, ForecastRow, PointRow, PushRow, SubscriptionRow } from './db.ts'
import { parseOpenMeteo, seasonSummary, type Season } from '../../core/src/history.ts'
import type { ForecastSource, HistorySource } from './metno.ts'
import type { Pusher } from './push.ts'

/** Everything known about a point's weather, read from its stored forecast. */
export interface Weather {
  updatedAt: string
  fetchedAt: number
  days: Day[]
  steps: Step[]
  alerts: Alert[]
  season: Season
}

// keyed by both downloads; every kind is worked out, for the point's crops and its subscribers' alike
const parsed = new Map<number, { key: string; weather: Weather }>()

/** The season so far as stored, and when it was fetched (0 when never). */
export function seasonOf(db: Db, pointId: number): { season: Season; fetchedAt: number } {
  const rows = db.prepare('SELECT date, temp_min, temp_max, rain, et0 FROM history WHERE point_id = ? ORDER BY date').all(pointId) as
    { date: string; temp_min: number; temp_max: number; rain: number; et0: number | null }[]
  const meta = db.prepare('SELECT fetched_at, et0_ahead FROM history_meta WHERE point_id = ?').get(pointId) as { fetched_at: number; et0_ahead: string } | undefined
  let et0Ahead: Record<string, number> = {}
  try { et0Ahead = JSON.parse(meta?.et0_ahead ?? '{}') } catch { /* keep none */ }
  return {
    season: { past: rows.map(row => ({ date: row.date, tempMin: row.temp_min, tempMax: row.temp_max, rain: row.rain, et0: row.et0 })), et0Ahead },
    fetchedAt: meta?.fetched_at ?? 0
  }
}

/** The season's figures the card shows. */
export function seasonFigures(weather: Weather, today = localDate(Date.now())) {
  return seasonSummary(weather.season, today, weather.days.filter(day => day.date >= today && day.hoursCovered >= 20))
}

/** A JSON array of crops, as stored. */
export function cropList(json: string): string[] {
  try {
    const list = JSON.parse(json)
    return Array.isArray(list) ? list.filter((crop): crop is string => typeof crop === 'string') : []
  } catch { return [] }
}

export function crops(point: PointRow): string[] {
  return cropList(point.crops)
}

/** The kinds a subscriber can choose: for the point's crops and their own. */
export function kindsOf(point: Pick<PointRow, 'crops'>, subscription?: Pick<SubscriptionRow, 'crops'>): KindId[] {
  return kindsFor([...cropList(point.crops), ...(subscription ? cropList(subscription.crops) : [])])
}

/** The stored forecast for a point, summed up; parsed once per download. */
export function weatherOf(db: Db, point: PointRow, today = localDate(Date.now())): Weather | null {
  const row = db.prepare('SELECT * FROM forecasts WHERE point_id = ?').get(point.id) as ForecastRow | undefined
  if (!row) return null
  const { season, fetchedAt: seasonAt } = seasonOf(db, point.id)
  const key = `${row.fetched_at}/${seasonAt}/${today}`
  const cached = parsed.get(point.id)
  let weather = cached?.key === key ? cached.weather : null
  if (!weather) {
    const forecast = parseMetNo(JSON.parse(row.body))
    const days = summarize(forecast).filter(day => day.date >= today)
    weather = { updatedAt: forecast.updatedAt, fetchedAt: row.fetched_at, days, steps: forecast.steps, alerts: evaluate(days, undefined, season), season }
    parsed.set(point.id, { key, weather })
  }
  // a forecast a day old still has a past; show from today on
  return {
    ...weather,
    days: weather.days.filter(day => day.date >= today),
    alerts: weather.alerts.filter(alert => alert.date >= today)
  }
}

/** Downloads a point's forecast if the stored one has expired. Returns whether there is a new one. */
export async function refresh(db: Db, source: ForecastSource, point: PointRow, now = Date.now()): Promise<boolean> {
  const row = db.prepare('SELECT * FROM forecasts WHERE point_id = ?').get(point.id) as ForecastRow | undefined
  if (row && row.expires_at > now) return false
  const fetched = await source(point.lat, point.lon, row?.last_modified ?? null)
  if (fetched.changed && fetched.body) {
    db.prepare(`INSERT INTO forecasts (point_id, body, fetched_at, expires_at, last_modified) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(point_id) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at,
      expires_at = excluded.expires_at, last_modified = excluded.last_modified`)
      .run(point.id, fetched.body, now, fetched.expiresAt, fetched.lastModified)
    return true
  }
  db.prepare('UPDATE forecasts SET expires_at = ? WHERE point_id = ?').run(fetched.expiresAt, point.id)
  return false
}

/** How often the season is fetched again; Open-Meteo's daily values change once a day. */
const SEASON_EVERY = 12 * 3600_000

/**
 * Fetches the season so far for a point if it is more than half a day old:
 * the archive from 1 January once (up to a week ago), then the last two
 * weeks and the days ahead every time. Returns whether anything was fetched.
 */
export async function refreshSeason(db: Db, source: HistorySource, point: PointRow, now = Date.now()): Promise<boolean> {
  const { season, fetchedAt } = seasonOf(db, point.id)
  if (now - fetchedAt < SEASON_EVERY) return false
  const today = localDate(now)
  const yearStart = `${today.slice(0, 4)}-01-01`
  const weekAgo = localDate(now - 7 * 86400_000)
  const upsert = db.prepare(`INSERT INTO history (point_id, date, temp_min, temp_max, rain, et0) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(point_id, date) DO UPDATE SET temp_min = excluded.temp_min, temp_max = excluded.temp_max, rain = excluded.rain, et0 = excluded.et0`)
  const first = season.past.find(day => day.date >= yearStart)?.date
  if ((!first || first > yearStart) && weekAgo >= yearStart) {
    for (const day of parseOpenMeteo(await source.archive(point.lat, point.lon, yearStart, weekAgo))) {
      upsert.run(point.id, day.date, day.tempMin, day.tempMax, day.rain, day.et0)
    }
  }
  const ahead: Record<string, number> = {}
  for (const day of parseOpenMeteo(await source.recent(point.lat, point.lon))) {
    if (day.date < today) upsert.run(point.id, day.date, day.tempMin, day.tempMax, day.rain, day.et0)
    else if (day.et0 !== null) ahead[day.date] = day.et0
  }
  // a year back is all any rule reads
  db.prepare('DELETE FROM history WHERE point_id = ? AND date < ?').run(point.id, `${Number(today.slice(0, 4)) - 1}-12-01`)
  db.prepare(`INSERT INTO history_meta (point_id, fetched_at, et0_ahead) VALUES (?, ?, ?)
    ON CONFLICT(point_id) DO UPDATE SET fetched_at = excluded.fetched_at, et0_ahead = excluded.et0_ahead`).run(point.id, now, JSON.stringify(ahead))
  return true
}

/**
 * From which level a kind is worth waking a phone for: disease watches
 * matter (spraying takes planning), a little rain does not.
 */
const NOTIFY_FROM: Record<KindId, 1 | 2> = {
  blight: 1, downy: 1, powdery: 1, botrytis: 1, scab: 1, fireblight: 1, wintercold: 2,
  codling: 1, irrigation: 2, rain: 2, storm: 2, frost: 2, heat: 2, bees: 1, spray: 1, spraybees: 1
}
/** How far ahead a warning is sent: the first days are the ones the forecast is good for. */
const NOTIFY_DAYS = 3
/** Spraying windows come for tomorrow only, one message a day: today's is too late to plan for. */
const TOMORROW_ONLY: readonly KindId[] = ['spray', 'spraybees']

export interface Notifier {
  db: Db
  pusher: Pusher
  publicUrl: string
  log(text: string): void
}

/** Sends the warnings not sent yet for one point to everyone subscribed to them. */
export async function notify({ db, pusher, publicUrl, log }: Notifier, point: PointRow, now = Date.now()): Promise<number> {
  const today = localDate(now)
  const weather = weatherOf(db, point, today)
  if (!weather) return 0
  const lastDay = weather.days[NOTIFY_DAYS - 1]?.date ?? today
  const tomorrow = localDate(Date.parse(`${today}T12:00:00Z`) + 86400_000)
  const due = weather.alerts.filter(alert => alert.level >= NOTIFY_FROM[alert.kind] && alert.date <= lastDay
    && (!TOMORROW_ONLY.includes(alert.kind) || alert.date === tomorrow))
  const subscriptions = db.prepare('SELECT * FROM subscriptions WHERE point_id = ?').all(point.id) as unknown as SubscriptionRow[]
  const sentBefore = db.prepare('SELECT 1 FROM sent_alerts WHERE point_id = ? AND kind = ? AND date = ? AND level >= ?')
  const markSent = db.prepare('INSERT OR IGNORE INTO sent_alerts (point_id, kind, date, level, sent_at) VALUES (?, ?, ?, ?, ?)')
  let sent = 0
  for (const alert of due) {
    if (sentBefore.get(point.id, alert.kind, alert.date, alert.level)) continue
    markSent.run(point.id, alert.kind, alert.date, alert.level, now)
    for (const subscription of subscriptions) {
      if (!(JSON.parse(subscription.kinds) as string[]).includes(alert.kind)) continue
      if (!kindsOf(point, subscription).includes(alert.kind)) continue
      const user = db.prepare('SELECT lang FROM users WHERE id = ?').get(subscription.user_id) as { lang: string } | undefined
      const lang: Lang = isLang(user?.lang) ? user.lang : 'bg'
      const words = SHARED[lang]
      const message = {
        title: GOOD_NEWS.includes(alert.kind)
          ? `${point.name}: ${words.kinds[alert.kind].name}`
          : `${point.name}: ${words.kinds[alert.kind].name} (${words.levels[alert.level]})`,
        body: `${dayName(alert.date, lang)}. ${words.alert(alert)}`,
        url: `${publicUrl}/#/p/${point.id}`,
        tag: `${point.id}-${alert.kind}-${alert.date}`
      }
      const devices = db.prepare('SELECT * FROM push_endpoints WHERE user_id = ?').all(subscription.user_id) as unknown as PushRow[]
      for (const device of devices) {
        try {
          if (await pusher.send(device, message) === 'gone') db.prepare('DELETE FROM push_endpoints WHERE id = ?').run(device.id)
          else sent++
        } catch (error) {
          log(`push to device ${device.id} failed: ${(error as Error).message}`)
        }
      }
    }
  }
  return sent
}

/** One round: fresh forecasts for every approved point, then the warnings. */
export async function round(context: Notifier & { source: ForecastSource; history?: HistorySource }): Promise<void> {
  const points = context.db.prepare("SELECT * FROM points WHERE status = 'approved'").all() as unknown as PointRow[]
  for (const point of points) {
    // the season is a help, not a must: without it the forecast's warnings still go out
    if (context.history) {
      try { await refreshSeason(context.db, context.history, point) } catch (error) {
        context.log(`season for point ${point.id} (${point.name}): ${(error as Error).message}`)
      }
    }
    try {
      await refresh(context.db, context.source, point)
      await notify(context, point)
    } catch (error) {
      context.log(`point ${point.id} (${point.name}): ${(error as Error).message}`)
    }
  }
}
