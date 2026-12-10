// The forecast for one point, read from MET Norway's Locationforecast 2.0
// ("complete"), and summed up by local day. Nothing here touches the network.

/** One forecast step: an hour near the start of the forecast, six hours further on. */
export interface Step {
  time: string // ISO start of the step, UTC
  hours: 1 | 6
  temp: number // °C at the start of the step
  rh: number // relative humidity, %
  dew: number | null // dew point, °C
  wind: number // m/s
  gust: number | null // m/s
  fog: number | null // fog over the area, %
  rain: number // mm over the step
  rainMax: number | null // mm, the wetter end of the range
  thunder: number | null // probability of thunder, %
  symbol: string // MET Norway's symbol code, e.g. "rainshowers_day"
}

export interface Forecast {
  updatedAt: string
  steps: Step[]
}

/** What one local day looks like. Days with less than the whole day forecast are flagged. */
export interface Day {
  date: string // YYYY-MM-DD in the forecast's time zone
  hoursCovered: number
  hourly: boolean // every hour of it in one-hour steps, so hour counts are exact
  tempMin: number
  tempMax: number
  tempMean: number
  rain: number
  rainMax: number
  wetHours: number // hours with humidity at or above WET_RH
  windMax: number
  gustMax: number | null
  thunder: boolean
  fogHours: number
  symbol: string // the symbol for the middle of the day
}

export const WET_RH = 90
export const TIME_ZONE = 'Europe/Sofia'

type Json = Record<string, unknown>
const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null)
const obj = (value: unknown): Json => (value && typeof value === 'object' ? (value as Json) : {})

/** Reads MET Norway's JSON. Steps without the basics are skipped rather than guessed. */
export function parseMetNo(raw: unknown): Forecast {
  const properties = obj(obj(raw).properties)
  const updatedAt = String(obj(properties.meta).updated_at ?? '')
  const steps: Step[] = []
  const series = Array.isArray(properties.timeseries) ? properties.timeseries : []
  for (const entry of series) {
    const data = obj(obj(entry).data)
    const now = obj(obj(data.instant).details)
    const one = obj(data.next_1_hours)
    const six = obj(data.next_6_hours)
    const next = Object.keys(one).length ? one : six
    if (!Object.keys(next).length) continue
    const temp = num(now.air_temperature), rh = num(now.relative_humidity), wind = num(now.wind_speed)
    if (temp === null || rh === null || wind === null) continue
    const details = obj(next.details)
    steps.push({
      time: String(obj(entry).time),
      hours: next === one ? 1 : 6,
      temp, rh, wind,
      dew: num(now.dew_point_temperature),
      gust: num(now.wind_speed_of_gust),
      fog: num(now.fog_area_fraction),
      rain: num(details.precipitation_amount) ?? 0,
      rainMax: num(details.precipitation_amount_max),
      thunder: num(details.probability_of_thunder),
      symbol: String(obj(next.summary).symbol_code ?? '')
    })
  }
  return { updatedAt, steps }
}

const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
const hourFormat = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23' })

export function localDate(time: string | number | Date): string {
  return dateFormat.format(new Date(time))
}

export function localHour(time: string | number | Date): number {
  return Number(hourFormat.format(new Date(time)))
}

/**
 * Sums the steps up by local day. A six-hour step counts for its six hours:
 * its humidity stands for all of them, which is coarse, so such days are
 * marked not hourly and the rules treat them as less certain.
 */
export function summarize(forecast: Forecast): Day[] {
  const byDay = new Map<string, Step[]>()
  for (const step of forecast.steps) {
    const date = localDate(step.time)
    if (!byDay.has(date)) byDay.set(date, [])
    byDay.get(date)!.push(step)
  }
  const days: Day[] = []
  for (const [date, steps] of byDay) {
    const hoursCovered = steps.reduce((sum, step) => sum + step.hours, 0)
    const temps = steps.map(step => step.temp)
    const gusts = steps.map(step => step.gust).filter((gust): gust is number => gust !== null)
    // the step closest to 14:00 local stands for the day
    const middle = steps.reduce((best, step) =>
      Math.abs(localHour(step.time) - 13) < Math.abs(localHour(best.time) - 13) ? step : best)
    days.push({
      date,
      hoursCovered,
      hourly: steps.every(step => step.hours === 1) && hoursCovered >= 23,
      tempMin: Math.min(...temps),
      tempMax: Math.max(...temps),
      tempMean: steps.reduce((sum, step) => sum + step.temp * step.hours, 0) / hoursCovered,
      rain: round(steps.reduce((sum, step) => sum + step.rain, 0)),
      rainMax: round(steps.reduce((sum, step) => sum + (step.rainMax ?? step.rain), 0)),
      wetHours: steps.reduce((sum, step) => sum + (step.rh >= WET_RH ? step.hours : 0), 0),
      windMax: Math.max(...steps.map(step => step.wind)),
      gustMax: gusts.length ? Math.max(...gusts) : null,
      thunder: steps.some(step => step.symbol.includes('thunder') || (step.thunder ?? 0) >= 30),
      fogHours: steps.reduce((sum, step) => sum + ((step.fog ?? 0) >= 50 || step.symbol === 'fog' ? step.hours : 0), 0),
      symbol: middle.symbol
    })
  }
  return days
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}
