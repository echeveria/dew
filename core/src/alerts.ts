import type { Day } from './forecast.ts'
import { CODLING_STAGES, coversYear, degreeDays, degreeDaysBefore, EFFECTIVE_RAIN, waterBalance, type Season } from './history.ts'

// What Rosa warns about. Each kind reads the daily summaries and says, per
// day, how serious it is: 1 a watch (conditions are close, or the forecast
// is too coarse to be sure), 2 a warning. Some kinds tell of a chance
// rather than a danger (GOOD_NEWS): they are not warnings and do not colour
// a pin. A new kind is one more entry in KINDS and its texts in i18n.ts.

export type KindId = 'blight' | 'downy' | 'powdery' | 'botrytis' | 'wintercold' | 'scab' | 'fireblight' | 'codling' | 'irrigation'
  | 'rain' | 'storm' | 'frost' | 'heat' | 'bees' | 'spray' | 'spraybees'
export type Level = 1 | 2

export interface Alert {
  kind: KindId
  date: string
  level: Level
  /** The numbers behind it, for the explanation shown to people. */
  facts: Record<string, number>
}

/** A day counts only if the forecast covers most of it. */
const FULL_DAY = 20

interface KindRule {
  id: KindId
  /** Crops it matters for; empty means everyone. */
  crops: string[]
  /** The season so far is given when it is known (Open-Meteo); rules that need it say nothing without. */
  evaluate(days: Day[], season?: Season): Alert[]
}

/**
 * Potato late blight (Phytophthora infestans), the Hutton criteria: a day
 * with a minimum of 10 °C or more and at least 6 hours of humidity at 90 %
 * or more is a "blight day"; two in a row is a Hutton period, a warning.
 * One such day alone, or a day judged only from six-hour steps, is a watch.
 */
const blight: KindRule = {
  id: 'blight',
  crops: ['potato', 'tomato'],
  evaluate(days) {
    const alerts: Alert[] = []
    let previous = false
    for (const day of days) {
      if (day.hoursCovered < FULL_DAY) { previous = false; continue }
      const qualifies = day.tempMin >= 10 && day.wetHours >= 6
      if (qualifies) {
        const level: Level = previous && day.hourly ? 2 : 1
        alerts.push({ kind: 'blight', date: day.date, level, facts: { tempMin: day.tempMin, wetHours: day.wetHours, period: previous ? 1 : 0 } })
      }
      previous = qualifies
    }
    return alerts
  }
}

/**
 * Grape downy mildew (Plasmopara viticola), the 3-10 rule for primary
 * infection: a mean of 10 °C or more and 10 mm of rain or more over that day
 * and the one before (shoots of 10 cm are left to the season: Rosa only
 * warns from April to August). Close to it (7 mm, or 10 mm only at the wet
 * end of the forecast range) is a watch.
 */
const downy: KindRule = {
  id: 'downy',
  crops: ['grape'],
  evaluate(days) {
    const alerts: Alert[] = []
    days.forEach((day, index) => {
      const month = Number(day.date.slice(5, 7))
      if (month < 4 || month > 8 || day.hoursCovered < FULL_DAY || day.tempMean < 10) return
      const before = days[index - 1]
      const rain = day.rain + (before?.rain ?? 0)
      const rainMax = day.rainMax + (before?.rainMax ?? 0)
      const level: Level | 0 = rain >= 10 ? 2 : rain >= 7 || rainMax >= 10 ? 1 : 0
      if (level) alerts.push({ kind: 'downy', date: day.date, level, facts: { tempMean: round(day.tempMean), rain: round(rain) } })
    })
    return alerts
  }
}

const rain: KindRule = {
  id: 'rain',
  crops: [],
  evaluate(days) {
    return days.flatMap(day => {
      const level: Level | 0 = day.rain >= 20 ? 2 : day.rain >= 5 ? 1 : 0
      return level ? [{ kind: 'rain' as const, date: day.date, level, facts: { rain: day.rain } }] : []
    })
  }
}

/** Thunder, or wind strong enough to break shoots and flatten crops. */
const storm: KindRule = {
  id: 'storm',
  crops: [],
  evaluate(days) {
    return days.flatMap(day => {
      const gust = day.gustMax ?? day.windMax * 1.5
      const level: Level | 0 = (day.thunder && day.rain >= 5) || gust >= 20 ? 2 : day.thunder || gust >= 15 ? 1 : 0
      return level ? [{ kind: 'storm' as const, date: day.date, level, facts: { gust: Math.round(gust), thunder: day.thunder ? 1 : 0 } }] : []
    })
  }
}

/**
 * Air at 2 m: at 2 °C the ground can already freeze. Under a clear, calm
 * night sky the ground cools further, so there 4 °C is a watch and 2 °C a
 * warning.
 */
const frost: KindRule = {
  id: 'frost',
  crops: [],
  evaluate(days) {
    return days.flatMap(day => {
      const air: Level | 0 = day.tempMin <= 0 ? 2 : day.tempMin <= 2 ? 1 : 0
      const clear = day.clearCalmMin
      const ground: Level | 0 = clear === null ? 0 : clear <= 2 ? 2 : clear <= 4 ? 1 : 0
      const level = Math.max(air, ground) as Level | 0
      return level ? [{ kind: 'frost' as const, date: day.date, level, facts: { tempMin: day.tempMin, ground: ground > air ? 1 : 0 } }] : []
    })
  }
}

/** Winter cold that kills the dormant buds of vines: -15 °C a watch, -18 °C a warning. */
const wintercold: KindRule = {
  id: 'wintercold',
  crops: ['grape'],
  evaluate(days) {
    return days.flatMap(day => {
      const level: Level | 0 = day.tempMin <= -18 ? 2 : day.tempMin <= -15 ? 1 : 0
      return level ? [{ kind: 'wintercold' as const, date: day.date, level, facts: { tempMin: day.tempMin } }] : []
    })
  }
}

/**
 * The hours leaves must stay wet for a light apple scab infection, by the
 * mean temperature of the wet spell: Mills' table as revised by MacHardy and
 * Gadoury (1989). Outside 1 to 26 °C there is no infection.
 */
const MILLS: [number, number][] = [[1, 41], [2, 35], [3, 30], [4, 28], [5, 21], [6, 18], [7, 15], [8, 13], [9, 12], [10, 11],
  [11, 9], [12, 8], [13, 7], [16, 7], [17, 6], [24, 6], [25, 8], [26, 11]]

export function millsHours(temp: number): number | null {
  if (temp < MILLS[0][0] || temp > MILLS.at(-1)![0]) return null
  for (let i = 1; i < MILLS.length; i++) {
    const [t0, h0] = MILLS[i - 1], [t1, h1] = MILLS[i]
    if (temp <= t1) return h0 + (h1 - h0) * (temp - t0) / (t1 - t0)
  }
  return null
}

/** Apple and pear scab, March to July: a light infection is a watch, half as long again a warning. */
const scab: KindRule = {
  id: 'scab',
  crops: ['orchard'],
  evaluate(days) {
    const alerts: Alert[] = []
    for (const day of days) {
      const month = Number(day.date.slice(5, 7))
      if (month < 3 || month > 7) continue
      let best: Alert | null = null
      for (const spell of day.wetPeriods) {
        const needed = millsHours(spell.temp)
        if (needed === null || spell.hours < needed) continue
        const level: Level = spell.hours >= needed * 1.5 && spell.exact ? 2 : 1
        if (!best || level > best.level) best = { kind: 'scab', date: day.date, level, facts: { hours: spell.hours, temp: spell.temp, needed: Math.round(needed) } }
      }
      if (best) alerts.push(best)
    }
    return alerts
  }
}

/**
 * Grape powdery mildew, April to September, after the Gubler-Thomas index:
 * days with at least six hours in a row at 21 to 30 °C. The second such day
 * in a row is a watch, the third a warning; an hour at 35 °C breaks the run.
 */
const powdery: KindRule = {
  id: 'powdery',
  crops: ['grape'],
  evaluate(days) {
    const alerts: Alert[] = []
    let run = 0
    for (const day of days) {
      const month = Number(day.date.slice(5, 7))
      if (month < 4 || month > 9 || day.hoursCovered < FULL_DAY) { run = 0; continue }
      run = day.warmRun >= 6 && !day.hot ? run + 1 : 0
      if (run >= 2) alerts.push({ kind: 'powdery', date: day.date, level: run >= 3 && day.hourly ? 2 : 1, facts: { days: run } })
    }
    return alerts
  }
}

/** Grey mould on grapes, May to October: 15 hours wet at a mean of 15 to 25 °C is a watch, 24 a warning. */
const botrytis: KindRule = {
  id: 'botrytis',
  crops: ['grape'],
  evaluate(days) {
    const alerts: Alert[] = []
    for (const day of days) {
      const month = Number(day.date.slice(5, 7))
      if (month < 5 || month > 10) continue
      const spells = day.wetPeriods.filter(spell => spell.temp >= 15 && spell.temp <= 25 && spell.hours >= 15)
      if (!spells.length) continue
      const spell = spells.reduce((a, b) => (b.hours > a.hours ? b : a))
      const level: Level = spell.hours >= 24 && spell.exact ? 2 : 1
      alerts.push({ kind: 'botrytis', date: day.date, level, facts: { hours: spell.hours, temp: spell.temp } })
    }
    return alerts
  }
}

/**
 * Fire blight on pears and apples, a simplified Maryblyt for April and May,
 * taken as the time of bloom: a mean of 15.6 °C or more, a wetting (rain or
 * two hours of wet air), and the heat of three days, in degree-hours above
 * 18.3 °C. All three are a warning; the first two with half the heat a
 * watch. Rough: it does not know when the trees actually bloom.
 */
const fireblight: KindRule = {
  id: 'fireblight',
  crops: ['orchard'],
  evaluate(days) {
    const alerts: Alert[] = []
    days.forEach((day, index) => {
      const month = Number(day.date.slice(5, 7))
      if (month < 4 || month > 5 || day.hoursCovered < FULL_DAY) return
      const heat = days.slice(Math.max(0, index - 2), index + 1).reduce((sum, d) => sum + d.degreeHours, 0)
      const wetting = day.rain >= 0.25 || day.wetHours >= 2
      if (!wetting || day.tempMean < 15.6) return
      const level: Level | 0 = heat >= 110 ? 2 : heat >= 55 ? 1 : 0
      if (level) alerts.push({ kind: 'fireblight', date: day.date, level, facts: { tempMean: round(day.tempMean), heat } })
    })
    return alerts
  }
}

const heat: KindRule = {
  id: 'heat',
  crops: [],
  evaluate(days) {
    return days.flatMap(day => {
      const level: Level | 0 = day.tempMax >= 35 ? 2 : day.tempMax >= 32 ? 1 : 0
      return level ? [{ kind: 'heat' as const, date: day.date, level, facts: { tempMax: day.tempMax } }] : []
    })
  }
}

/** A day bees fly again after at least two whole days they could not. */
const bees: KindRule = {
  id: 'bees',
  crops: ['apiary'],
  evaluate(days) {
    const alerts: Alert[] = []
    let still = 0 // whole days in a row without flight
    for (const day of days) {
      const flies = day.beeExact ? day.beeHours >= 2 : day.beeHours >= 3
      if (flies && still >= 2) {
        alerts.push({ kind: 'bees', date: day.date, level: 1, facts: {
          hours: day.beeHours, exact: day.beeExact ? 1 : 0, from: day.beeFrom ?? 0, to: day.beeTo ?? 0, still } })
      }
      if (flies) still = 0
      else if (day.hoursCovered >= FULL_DAY) still++
      // a day only partly forecast says nothing about the days before it
    }
    return alerts
  }
}

/** A window for spraying, by the weather alone or also while bees stay home. */
function sprayRule(id: 'spray' | 'spraybees'): KindRule {
  return {
    id,
    crops: [],
    evaluate(days) {
      return days.flatMap(day => {
        const window = id === 'spray' ? day.spray : day.sprayNoBees
        return window ? [{ kind: id, date: day.date, level: 1 as const, facts: { ...window } }] : []
      })
    }
  }
}

/**
 * Codling moth in the orchard: the day the degree-days since 1 January reach
 * a stage (CODLING_STAGES). First flight is a watch (time to hang traps),
 * each egg hatch a warning (time to spray). Only when the year is known
 * from 1 March. Rough: without a trap the start is a guess.
 */
const codling: KindRule = {
  id: 'codling',
  crops: ['orchard'],
  evaluate(days, season) {
    if (!season || !days.length || !coversYear(season, days[0].date)) return []
    const alerts: Alert[] = []
    let sum = degreeDaysBefore(season, days[0].date)
    for (const day of days) {
      const before = sum
      sum += degreeDays(day.tempMin, day.tempMax)
      CODLING_STAGES.forEach((stage, index) => {
        if (before < stage.sum && sum >= stage.sum) {
          alerts.push({ kind: 'codling', date: day.date, level: stage.level, facts: { sum: Math.round(sum), stage: index } })
        }
      })
    }
    return alerts
  }
}

/**
 * Time to water, April to September: over the past seven days the
 * evapotranspiration has outrun the rain that counts by 25 mm (a watch) or
 * 40 mm (a warning), and the next three days bring less than 10 mm. Given
 * for today only. Rough: it knows neither the crop nor the soil.
 */
const irrigation: KindRule = {
  id: 'irrigation',
  crops: ['potato', 'tomato', 'vegetables', 'orchard', 'field'],
  evaluate(days, season) {
    const today = days[0]
    if (!season || !today) return []
    const month = Number(today.date.slice(5, 7))
    if (month < 4 || month > 9) return []
    const balance = waterBalance(season, today.date)
    if (balance === null) return []
    const coming = days.slice(0, 3).reduce((sum, day) => sum + (day.rain >= EFFECTIVE_RAIN ? day.rain : 0), 0)
    if (coming >= 10) return []
    const level: Level | 0 = balance <= -40 ? 2 : balance <= -25 ? 1 : 0
    return level ? [{ kind: 'irrigation', date: today.date, level, facts: { deficit: Math.round(-balance), coming: round(coming) } }] : []
  }
}

export const KINDS: readonly KindRule[] = [blight, downy, powdery, botrytis, wintercold, scab, fireblight, codling, irrigation,
  rain, storm, frost, heat, bees, sprayRule('spray'), sprayRule('spraybees')]
/** Kinds whose rule is a rough guide: the app says that their accuracy is low. */
export const ROUGH: readonly KindId[] = ['fireblight', 'codling', 'irrigation']
/** Kinds that tell of a chance, not a danger. */
export const GOOD_NEWS: readonly KindId[] = ['bees', 'spray', 'spraybees']
export const isWarning = (alert: Alert): boolean => !GOOD_NEWS.includes(alert.kind)
export const KIND_IDS: readonly KindId[] = KINDS.map(kind => kind.id)
export const CROPS = ['potato', 'tomato', 'grape', 'orchard', 'vegetables', 'field', 'apiary'] as const
export type Crop = typeof CROPS[number]

/** The kinds that apply to a point growing these crops. */
export function kindsFor(crops: readonly string[]): KindId[] {
  return KINDS.filter(kind => !kind.crops.length || kind.crops.some(crop => crops.includes(crop))).map(kind => kind.id)
}

/** Every crop's, for the union of what a point and its subscribers grow. */
export function evaluate(days: Day[], crops: readonly string[] = CROPS, season?: Season): Alert[] {
  const wanted = new Set(kindsFor(crops))
  return KINDS.filter(kind => wanted.has(kind.id)).flatMap(kind => kind.evaluate(days, season))
}

/** The worst level per kind over the days given, for the colour of a pin; warnings only. */
export function worst(alerts: Alert[]): Partial<Record<KindId, Level>> {
  const result: Partial<Record<KindId, Level>> = {}
  for (const alert of alerts.filter(isWarning)) {
    if ((result[alert.kind] ?? 0) < alert.level) result[alert.kind] = alert.level
  }
  return result
}

export function isKind(value: unknown): value is KindId {
  return typeof value === 'string' && (KIND_IDS as readonly string[]).includes(value)
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}
