import type { Day } from './forecast.ts'

// What Rosa warns about. Each kind reads the daily summaries and says, per
// day, how serious it is: 1 a watch (conditions are close, or the forecast
// is too coarse to be sure), 2 a warning. Some kinds tell of a chance
// rather than a danger (GOOD_NEWS): they are not warnings and do not colour
// a pin. A new kind is one more entry in KINDS and its texts in i18n.ts.

export type KindId = 'blight' | 'downy' | 'rain' | 'storm' | 'frost' | 'heat' | 'bees' | 'spray' | 'spraybees'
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
  evaluate(days: Day[]): Alert[]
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

/** Air at 2 m: at 2 °C the ground can already freeze on a clear night. */
const frost: KindRule = {
  id: 'frost',
  crops: [],
  evaluate(days) {
    return days.flatMap(day => {
      const level: Level | 0 = day.tempMin <= 0 ? 2 : day.tempMin <= 2 ? 1 : 0
      return level ? [{ kind: 'frost' as const, date: day.date, level, facts: { tempMin: day.tempMin } }] : []
    })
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

export const KINDS: readonly KindRule[] = [blight, downy, rain, storm, frost, heat, bees, sprayRule('spray'), sprayRule('spraybees')]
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
export function evaluate(days: Day[], crops: readonly string[] = CROPS): Alert[] {
  const wanted = new Set(kindsFor(crops))
  return KINDS.filter(kind => wanted.has(kind.id)).flatMap(kind => kind.evaluate(days))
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
