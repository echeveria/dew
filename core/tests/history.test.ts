import { describe, expect, it } from 'vitest'
import { evaluate } from '../src/alerts.ts'
import type { Day } from '../src/forecast.ts'
import { coversYear, degreeDays, parseOpenMeteo, seasonSummary, waterBalance, type PastDay, type Season } from '../src/history.ts'
import { SHARED } from '../src/i18n.ts'

/** A forecast day with just what the season rules read. */
const day = (date: string, over: Partial<Day> = {}): Day => ({
  date, hoursCovered: 24, hourly: true, tempMin: 15, tempMax: 25, tempMean: 20, rain: 0, rainMax: 0, wetHours: 0,
  windMax: 3, gustMax: null, thunder: false, fogHours: 0, symbol: 'clearsky_day', beeHours: 0, beeExact: true,
  beeFrom: null, beeTo: null, sprayKnown: false, spray: null, sprayNoBees: null, clearCalmMin: null, wetPeriods: [],
  warmRun: 0, hot: false, degreeHours: 0, ...over
})

/** Days from `start` on, each the same. */
function past(start: string, count: number, make: (date: string) => Omit<PastDay, 'date'>): PastDay[] {
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.parse(`${start}T12:00:00Z`) + i * 86400_000).toISOString().slice(0, 10)
    return { date, ...make(date) }
  })
}

describe('season', () => {
  it("reads Open-Meteo's daily block and skips holes", () => {
    const days = parseOpenMeteo({ daily: {
      time: ['2026-06-01', '2026-06-02', 'x'], temperature_2m_max: [31.2, null, 20], temperature_2m_min: [17.9, 16, 10],
      precipitation_sum: [1.6, 0, 0], et0_fao_evapotranspiration: [6.31, 4, null]
    } })
    expect(days).toEqual([{ date: '2026-06-01', tempMin: 17.9, tempMax: 31.2, rain: 1.6, et0: 6.31 }])
    expect(parseOpenMeteo(null)).toEqual([])
  })

  it('counts degree-days above 10 °C up to 31 °C', () => {
    expect(degreeDays(5, 9)).toBe(0)
    expect(degreeDays(10, 20)).toBe(5)
    expect(degreeDays(20, 40)).toBe(15.5)
  })

  it('codling moth: the day the sum reaches a stage, only for a year known from March', () => {
    // a cool winter and spring with nothing, then 18 days of 5 degree-days
    const cool = past('2026-01-01', 100, () => ({ tempMin: 0, tempMax: 10, rain: 0, et0: 1 }))
    const warm = past('2026-04-11', 18, () => ({ tempMin: 10, tempMax: 20, rain: 0, et0: 3 })) // 90 degree-days
    const season: Season = { past: [...cool, ...warm], et0Ahead: {} }
    expect(coversYear(season, '2026-04-29')).toBe(true)
    const alerts = evaluate([day('2026-04-29'), day('2026-04-30'), day('2026-05-01')], ['orchard'], season).filter(a => a.kind === 'codling')
    // 90 before, then 10 a day: 100 is reached on the first day
    expect(alerts.map(a => [a.date, a.level, a.facts.stage])).toEqual([['2026-04-29', 1, 0]])
    expect(SHARED.bg.alert(alerts[0])).toContain('капани')
    expect(SHARED.bg.kinds.codling.about).toContain('Точността е ниска')
    // without the spring, nothing is said
    expect(evaluate([day('2026-04-29')], ['orchard'], { past: warm, et0Ahead: {} }).some(a => a.kind === 'codling')).toBe(false)
    // 90 of 100 to first flight; at 5 a day, two days
    expect(seasonSummary(season, '2026-04-29').codling).toMatchObject({ phase: 'season', sum: 90, generations: 0, next: { stage: 'flight', sum: 100 }, inDays: 2 })
    // with a forecast of 15 degree-days today it is today
    expect(seasonSummary(season, '2026-04-29', [{ tempMin: 20, tempMax: 30 }]).codling?.inDays).toBe(0)
    // after September it is over, and says how many generations hatched
    const year = past('2026-01-01', 340, date => date >= '2026-04-01' && date < '2026-10-01'
      ? { tempMin: 15, tempMax: 30, rain: 0, et0: 4 } : { tempMin: 0, tempMax: 8, rain: 0, et0: 1 })
    expect(seasonSummary({ past: year, et0Ahead: {} }, '2026-12-07').codling).toMatchObject({ phase: 'after', generations: 3, next: null, inDays: null })
  })

  it('irrigation: a week of evaporation outrunning the rain, with little rain ahead', () => {
    const dry = past('2026-07-01', 7, () => ({ tempMin: 20, tempMax: 33, rain: 1, et0: 7 }))
    const season: Season = { past: dry, et0Ahead: {} }
    // 1 mm a day does not count; 7 × 7 = 49 mm
    expect(waterBalance(season, '2026-07-08')).toBe(-49)
    const [alert] = evaluate([day('2026-07-08'), day('2026-07-09'), day('2026-07-10')], ['vegetables'], season).filter(a => a.kind === 'irrigation')
    expect(alert).toMatchObject({ level: 2, facts: { deficit: 49 } })
    // rain on the way: no need
    const wet = evaluate([day('2026-07-08', { rain: 12 })], ['vegetables'], season)
    expect(wet.some(a => a.kind === 'irrigation')).toBe(false)
    // nor for a vineyard, nor in winter
    expect(evaluate([day('2026-07-08')], ['grape'], season).some(a => a.kind === 'irrigation')).toBe(false)
  })
})
