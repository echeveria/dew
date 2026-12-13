// The season so far, day by day, from Open-Meteo: what the warnings that
// gather over weeks need and a forecast alone cannot give. Nothing here
// touches the network.

/** One day, past or ahead, from Open-Meteo's daily series. */
export interface PastDay {
  date: string // YYYY-MM-DD, Sofia time
  tempMin: number
  tempMax: number
  rain: number // mm
  et0: number | null // reference evapotranspiration (FAO-56), mm
}

/** What the season-long rules read. */
export interface Season {
  /** Days before today, oldest first. */
  past: PastDay[]
  /** Evapotranspiration ahead, by date, from today on. */
  et0Ahead: Record<string, number>
}

const MAX_DAYS = 400

type Json = Record<string, unknown>
const obj = (value: unknown): Json => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {})
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null)

/** Open-Meteo's `daily` block as days; days without temperatures are skipped. */
export function parseOpenMeteo(raw: unknown): PastDay[] {
  const daily = obj(obj(raw).daily)
  const time = list(daily.time)
  const max = list(daily.temperature_2m_max), min = list(daily.temperature_2m_min)
  const rain = list(daily.precipitation_sum), et0 = list(daily.et0_fao_evapotranspiration)
  const days: PastDay[] = []
  for (let i = 0; i < time.length && days.length < MAX_DAYS; i++) {
    const date = time[i]
    const tempMin = num(min[i]), tempMax = num(max[i])
    if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date) || tempMin === null || tempMax === null) continue
    days.push({ date, tempMin, tempMax, rain: num(rain[i]) ?? 0, et0: num(et0[i]) })
  }
  return days
}

/**
 * Degree-days above 10 °C with an upper limit of 31 °C, the simple average
 * method: what codling moth develops by.
 */
export function degreeDays(tempMin: number, tempMax: number): number {
  const high = Math.min(tempMax, 31), low = Math.max(tempMin, 10)
  return Math.max(0, (high + low) / 2 - 10)
}

/**
 * Codling moth stages by degree-days since 1 January, without a trap to set
 * the start: first flight about 100, egg hatch of each generation about 350,
 * 960 and 1570. Rough: real flights shift with the place and the year.
 */
export const CODLING_STAGES: { sum: number; stage: 'flight' | 'hatch1' | 'hatch2' | 'hatch3'; level: 1 | 2 }[] = [
  { sum: 100, stage: 'flight', level: 1 },
  { sum: 350, stage: 'hatch1', level: 2 },
  { sum: 960, stage: 'hatch2', level: 2 },
  { sum: 1570, stage: 'hatch3', level: 2 }
]

/** The year's days are known from 1 March or before, so a sum is worth giving. */
export function coversYear(season: Season, today: string): boolean {
  const first = season.past[0]?.date
  return !!first && first <= `${today.slice(0, 4)}-03-01` && first.slice(0, 4) === today.slice(0, 4)
}

/** Degree-days since 1 January up to the day before `date`. */
export function degreeDaysBefore(season: Season, date: string): number {
  const yearStart = `${date.slice(0, 4)}-01-01`
  return season.past
    .filter(day => day.date >= yearStart && day.date < date)
    .reduce((sum, day) => sum + degreeDays(day.tempMin, day.tempMax), 0)
}

/** Rain counts only from 2 mm a day: less wets the leaves and is gone. */
export const EFFECTIVE_RAIN = 2

/**
 * The water balance over the past `days` days: rain that counts minus
 * evapotranspiration, in mm; negative is a deficit. Null when Open-Meteo
 * gave no evapotranspiration for those days. Rough: crops and soils differ.
 */
export function waterBalance(season: Season, before: string, days = 7): number | null {
  const recent = season.past.filter(day => day.date < before).slice(-days)
  if (recent.length < days || recent.some(day => day.et0 === null)) return null
  return Math.round(recent.reduce((sum, day) => sum + (day.rain >= EFFECTIVE_RAIN ? day.rain : 0) - (day.et0 ?? 0), 0) * 10) / 10
}

/** What the card shows of the season: the codling moth sum and the water balance. */
export function seasonSummary(season: Season, today: string) {
  const covered = coversYear(season, today)
  const sum = covered ? Math.round(degreeDaysBefore(season, today)) : null
  const reached = sum === null ? null : [...CODLING_STAGES].reverse().find(stage => sum >= stage.sum)?.stage ?? 'before'
  return { since: season.past[0]?.date ?? null, degreeDays: sum, codlingStage: reached, waterBalance: waterBalance(season, today) }
}
