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
  cloud?: number | null // cloud cover, %
}

export interface Forecast {
  updatedAt: string
  steps: Step[]
  /** Where the forecast is for, from its GeoJSON point; needed for when the sun is up. */
  lat?: number
  lon?: number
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
  beeHours: number // hours honeybees can fly, see beeFlight
  beeExact: boolean // every daylight hour of it in one-hour steps
  beeFrom: number | null // local hour the first flying hour starts
  beeTo: number | null // local hour the last flying hour ends
  sprayKnown: boolean // the working hours are all in one-hour steps, so the windows below are known
  spray: Window | null // the longest window for spraying, by the weather alone
  sprayNoBees: Window | null // the same, in hours bees are not flying
  clearCalmMin: number | null // the lowest night temperature under a clear, calm sky (ground frost), see CLEAR_CALM
  wetPeriods: WetPeriod[] // wet spells that end this day, for scab and grey mould
  warmRun: number // the longest run of hours at 21 to 30 °C, for powdery mildew
  hot: boolean // an hour at 35 °C or more
  degreeHours: number // degree-hours above 18.3 °C, for fire blight
}

/** A spell of wet leaves: rain, or humidity at WET_RH or more; one dry hour does not end it. */
export interface WetPeriod { hours: number; temp: number; exact: boolean }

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
      cloud: num(now.cloud_area_fraction),
      rain: num(details.precipitation_amount) ?? 0,
      rainMax: num(details.precipitation_amount_max),
      thunder: num(details.probability_of_thunder),
      symbol: String(obj(next.summary).symbol_code ?? '')
    })
  }
  const coordinates = obj(obj(raw).geometry).coordinates
  const lon = Array.isArray(coordinates) ? num(coordinates[0]) : null
  const lat = Array.isArray(coordinates) ? num(coordinates[1]) : null
  return { updatedAt, steps, ...(lat !== null && lon !== null ? { lat, lon } : {}) }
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
  const hours = hoursOf(forecast)
  const bees = beeFlight(hours)
  const sprayAny = sprayWindows(hours, 'weather')
  const sprayBees = sprayWindows(hours, 'bees')
  const wet = wetPeriods(hours)
  const workDays = new Set(hours.filter(h => h.hour >= SPRAY.first && h.hour < SPRAY.last).map(h => h.date))
  const notExact = new Set(hours.filter(h => !h.exact && h.hour >= SPRAY.first && h.hour < SPRAY.last).map(h => h.date))
  const days: Day[] = []
  for (const [date, steps] of byDay) {
    const flight = bees.get(date)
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
      symbol: middle.symbol,
      beeHours: flight?.hours ?? 0,
      beeExact: flight?.exact ?? false,
      beeFrom: flight?.from ?? null,
      beeTo: flight?.to ?? null,
      sprayKnown: workDays.has(date) && !notExact.has(date),
      spray: sprayAny.get(date) ?? null,
      sprayNoBees: sprayBees.get(date) ?? null,
      ...dayHours(hours.filter(hour => hour.date === date)),
      wetPeriods: wet.get(date) ?? []
    })
  }
  return days
}

/** One hour of the forecast; a six-hour step is spread over its six hours. */
export interface Hour {
  time: number
  date: string // local
  hour: number // local
  exact: boolean // from a one-hour step
  sun: number // degrees above the horizon in the middle of the hour
  temp: number
  rh: number
  wind: number
  gust: number | null
  rain: number // mm in this hour
  thunder: boolean
  cloud: number | null
}

/**
 * The forecast hour by hour. In a six-hour step the temperature runs in a
 * line to the next step's; wind, humidity and the rain per hour stay the same.
 */
export function hoursOf(forecast: Forecast): Hour[] {
  const { steps } = forecast
  const out: Hour[] = []
  steps.forEach((step, index) => {
    const next = steps[index + 1]
    const start = Date.parse(step.time)
    const joined = next && Date.parse(next.time) === start + step.hours * 3600_000
    for (let k = 0; k < step.hours; k++) {
      const time = start + k * 3600_000
      out.push({
        time, date: localDate(time), hour: localHour(time), exact: step.hours === 1,
        sun: sunElevation(time + 1800_000, forecast.lat, forecast.lon),
        temp: joined ? step.temp + (next.temp - step.temp) * (k / step.hours) : step.temp,
        rh: step.rh, wind: step.wind, gust: step.gust,
        rain: step.rain / step.hours,
        thunder: step.symbol.includes('thunder') || (step.thunder ?? 0) >= 30,
        cloud: step.cloud ?? null
      })
    }
  })
  return out
}

/**
 * A clear, calm night: little cloud and little wind let the ground lose its
 * heat, so it can freeze while the air at 2 m is still a few degrees above.
 */
export const CLEAR_CALM = { cloudMax: 30, windMax: 2 }

/** What the hour-by-hour rules need from one day's hours. */
function dayHours(hours: Hour[]): Pick<Day, 'clearCalmMin' | 'warmRun' | 'hot' | 'degreeHours'> {
  let clearCalmMin: number | null = null, run = 0, warmRun = 0, degreeHours = 0
  for (const hour of hours) {
    if (hour.sun < 0 && hour.cloud !== null && hour.cloud <= CLEAR_CALM.cloudMax && hour.wind <= CLEAR_CALM.windMax) {
      clearCalmMin = clearCalmMin === null ? hour.temp : Math.min(clearCalmMin, hour.temp)
    }
    run = hour.temp >= 21 && hour.temp <= 30 ? run + 1 : 0
    warmRun = Math.max(warmRun, run)
    degreeHours += Math.max(0, hour.temp - 18.3)
  }
  return { clearCalmMin, warmRun, hot: hours.some(hour => hour.temp >= 35), degreeHours: Math.round(degreeHours) }
}

/** The wet spells, by the local day each ends on. */
export function wetPeriods(hours: Hour[]): Map<string, WetPeriod[]> {
  const result = new Map<string, WetPeriod[]>()
  let current: { hours: number; tempSum: number; exact: boolean; end: Hour } | null = null
  let dry = 0
  const close = () => {
    if (!current) return
    const list = result.get(current.end.date) ?? []
    list.push({ hours: current.hours, temp: Math.round(current.tempSum / current.hours * 10) / 10, exact: current.exact })
    result.set(current.end.date, list)
    current = null
  }
  for (const hour of hours) {
    if (hour.rain > 0 || hour.rh >= WET_RH) {
      if (!current) current = { hours: 0, tempSum: 0, exact: true, end: hour }
      current.hours += 1 + dry // a dry hour inside a spell counts as wet
      current.tempSum += hour.temp * (1 + dry)
      current.exact &&= hour.exact
      current.end = hour
      dry = 0
    } else if (current && dry === 0) {
      dry = 1
    } else {
      close()
      dry = 0
    }
  }
  close()
  return result
}

// Honeybees fly in daylight from about 12 °C, in wind below about 7 m/s,
// and not in rain or thunder.
export const BEE_TEMP = 12
export const BEE_WIND = 7
const BEE_SUN = 5 // degrees the sun stands above the horizon

export function beesFly(hour: Hour): boolean {
  return hour.sun >= BEE_SUN && hour.temp >= BEE_TEMP && hour.wind < BEE_WIND && hour.rain <= 0.1 && !hour.thunder
}

interface Flight { hours: number; exact: boolean; from: number | null; to: number | null }

/** The daylight hours bees can fly, by local day; a day is exact only if all its daylight is in one-hour steps. */
export function beeFlight(hours: Hour[]): Map<string, Flight> {
  const result = new Map<string, Flight>()
  for (const hour of hours) {
    if (hour.sun < BEE_SUN) continue
    const day = result.get(hour.date) ?? { hours: 0, exact: true, from: null, to: null }
    result.set(hour.date, day)
    if (!hour.exact) day.exact = false
    if (!beesFly(hour)) continue
    day.hours++
    if (day.from === null) day.from = hour.hour
    day.to = hour.hour + 1
  }
  return result
}

/** A stretch of hours in one day, local hours: from 6 to 10 is four hours. */
export interface Window { from: number; to: number; hours: number }

// Spraying: wind (at 10 m) of 1 to 4 m/s, so the spray neither drifts nor
// hangs in a calm inversion; 8 to 25 °C and air not too dry, so it does not
// evaporate; no rain in the hour and less than 0.2 mm in the four after it,
// so it is not washed off. Only between 5:00 and 22:00.
export const SPRAY = { windMin: 1, windMax: 4, gustMax: 7, tempMin: 8, tempMax: 25, rhMin: 40, rainAfter: 0.2, after: 4, first: 5, last: 22 }

export function sprayable(hours: Hour[], index: number): boolean {
  const hour = hours[index]
  if (!hour.exact || hour.hour < SPRAY.first || hour.hour >= SPRAY.last) return false
  if (hour.wind < SPRAY.windMin || hour.wind > SPRAY.windMax || (hour.gust ?? 0) > SPRAY.gustMax) return false
  if (hour.temp < SPRAY.tempMin || hour.temp > SPRAY.tempMax || hour.rh < SPRAY.rhMin) return false
  if (hour.rain > 0 || hour.thunder) return false
  const after = hours.slice(index + 1, index + 1 + SPRAY.after)
  // the hours after must be known, else the rain after is not
  if (after.length < SPRAY.after) return false
  return after.reduce((sum, h) => sum + h.rain, 0) < SPRAY.rainAfter && !after.some(h => h.thunder)
}

/**
 * The longest window for spraying in each day the forecast gives hour by
 * hour (from 5:00 to 22:00), at least two hours long; with bees in mind,
 * only hours they are not flying. Days not hour by hour are left out.
 */
export function sprayWindows(hours: Hour[], minding: 'weather' | 'bees'): Map<string, Window | null> {
  const result = new Map<string, Window | null>()
  const runs = new Map<string, Window>()
  let current: Window | null = null
  let currentDate = ''
  hours.forEach((hour, index) => {
    if (hour.hour >= SPRAY.first && hour.hour < SPRAY.last) result.set(hour.date, null)
    const ok = sprayable(hours, index) && (minding === 'weather' || !beesFly(hour))
    if (ok && current && currentDate === hour.date && current.to === hour.hour) {
      current.to++; current.hours++
    } else if (ok) {
      current = { from: hour.hour, to: hour.hour + 1, hours: 1 }
      currentDate = hour.date
    } else current = null
    if (current && current.hours >= 2 && (runs.get(currentDate)?.hours ?? 0) < current.hours) runs.set(currentDate, { ...current })
  })
  // a day with some six-hour steps in its working hours is not known well enough
  const partial = new Set(hours.filter(h => !h.exact && h.hour >= SPRAY.first && h.hour < SPRAY.last).map(h => h.date))
  for (const date of result.keys()) result.set(date, partial.has(date) ? null : runs.get(date) ?? null)
  return result
}

/**
 * How high the sun stands, in degrees, at a time and place (the usual
 * low-precision formulas, good to a fraction of a degree). Without a place,
 * daylight is taken as 8:00 to 18:00 Sofia time.
 */
export function sunElevation(time: number, lat?: number, lon?: number): number {
  if (lat === undefined || lon === undefined) {
    const hour = localHour(time)
    return hour >= 8 && hour < 18 ? 90 : -90
  }
  const rad = Math.PI / 180
  const d = time / 86400_000 - 10957.5 // days since J2000
  const g = (357.529 + 0.98560028 * d) * rad
  const q = 280.459 + 0.98564736 * d
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad
  const e = (23.439 - 0.00000036 * d) * rad
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L))
  const dec = Math.asin(Math.sin(e) * Math.sin(L))
  const gmst = (18.697374558 + 24.06570982441908 * d) * 15 * rad
  const ha = gmst + lon * rad - ra
  return Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(ha)) / rad
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}
