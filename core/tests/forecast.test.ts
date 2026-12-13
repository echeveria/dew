import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { evaluate, kindsFor, worst } from '../src/alerts.ts'
import type { Day, Forecast, Step } from '../src/forecast.ts'
import { hoursOf, localDate, parseMetNo, summarize, sunElevation } from '../src/forecast.ts'
import { SHARED } from '../src/i18n.ts'

const sample = JSON.parse(readFileSync(new URL('./fixtures/metno-plovdiv.json', import.meta.url), 'utf8'))

describe('MET Norway forecast', () => {
  it('reads hourly and six-hour steps', () => {
    const forecast = parseMetNo(sample)
    expect(forecast.updatedAt).toMatch(/^20\d\d-/)
    expect(forecast.steps.length).toBeGreaterThan(60)
    expect(forecast.steps[0].hours).toBe(1)
    expect(forecast.steps.at(-1)!.hours).toBe(6)
    for (const step of forecast.steps) {
      expect(Number.isFinite(step.temp)).toBe(true)
      expect(step.rh).toBeGreaterThanOrEqual(0)
      expect(step.symbol).not.toBe('')
    }
  })

  it('skips what it cannot read instead of failing', () => {
    expect(parseMetNo(null).steps).toEqual([])
    expect(parseMetNo({ properties: { timeseries: [{ time: 'x', data: {} }] } }).steps).toEqual([])
  })

  it('sums up whole local days', () => {
    const days = summarize(parseMetNo(sample))
    const full = days.filter(day => day.hoursCovered >= 24)
    expect(full.length).toBeGreaterThan(3)
    for (const day of full) {
      expect(day.tempMin).toBeLessThanOrEqual(day.tempMax)
      expect(day.wetHours).toBeLessThanOrEqual(24)
    }
    expect(days.some(day => day.hourly)).toBe(true)
  })

  it('uses Sofia time for the day', () => {
    // 22:30 UTC in June is 01:30 the next day in Sofia
    expect(localDate('2025-06-01T22:30:00Z')).toBe('2025-06-02')
  })
})

function hours(date: string, temp: (h: number) => number, rh: (h: number) => number, rain = 0, wind: (h: number) => number = () => 3): Step[] {
  return Array.from({ length: 24 }, (_, h) => ({
    time: new Date(Date.parse(`${date}T00:00:00+03:00`) + h * 3600_000).toISOString(),
    hours: 1 as const, temp: temp(h), rh: rh(h), dew: null, wind: wind(h), gust: null, fog: null,
    rain: rain / 24, rainMax: null, thunder: null, symbol: 'cloudy'
  }))
}

// Plovdiv: the sun is up from about 6:00 to 20:00 summer time in June
function forecast(...days: Step[][]): Forecast {
  return { updatedAt: '', steps: days.flat(), lat: 42.15, lon: 24.75 }
}

describe('warnings', () => {
  const muggy = (date: string) => hours(date, h => 14 + (h > 10 && h < 18 ? 8 : 0), h => (h < 8 ? 95 : 70))
  const dry = (date: string) => hours(date, () => 18, () => 50)

  it('finds a Hutton period on the second blight day', () => {
    const alerts = evaluate(summarize(forecast(muggy('2025-06-10'), muggy('2025-06-11'), dry('2025-06-12'))), ['potato'])
      .filter(alert => alert.kind === 'blight')
    expect(alerts.map(alert => [alert.date, alert.level])).toEqual([['2025-06-10', 1], ['2025-06-11', 2]])
    expect(alerts[1].facts.wetHours).toBe(8)
  })

  it('needs 10 °C at night for blight', () => {
    const cold = hours('2025-06-10', () => 8, () => 96)
    expect(evaluate(summarize(forecast(cold, cold)), ['potato']).filter(alert => alert.kind === 'blight')).toEqual([])
  })

  it('warns about downy mildew only in the season', () => {
    const wet = (date: string) => hours(date, () => 15, () => 85, 12)
    const may = evaluate(summarize(forecast(wet('2025-05-10'))), ['grape']).filter(alert => alert.kind === 'downy')
    expect(may.map(alert => alert.level)).toEqual([2])
    expect(evaluate(summarize(forecast(wet('2025-11-10'))), ['grape']).some(alert => alert.kind === 'downy')).toBe(false)
  })

  it('gives each crop its own warnings', () => {
    expect(kindsFor(['grape'])).toContain('downy')
    expect(kindsFor(['grape'])).not.toContain('blight')
    expect(kindsFor([])).toEqual(['rain', 'storm', 'frost', 'heat', 'spray', 'spraybees'])
    expect(kindsFor(['apiary'])).toContain('bees')
  })

  it('reports the worst level per kind and explains it', () => {
    const days: Day[] = summarize(forecast(hours('2025-04-02', h => (h < 6 ? -1 : 8), () => 60, 25)))
    const alerts = evaluate(days, [])
    expect(worst(alerts)).toEqual({ rain: 2, frost: 2 })
    for (const alert of alerts) {
      expect(SHARED.bg.alert(alert)).not.toBe('')
      expect(SHARED.en.alert(alert)).not.toBe('')
    }
  })
})

describe('sun', () => {
  it('stands high at noon in June and below the horizon at midnight', () => {
    expect(sunElevation(Date.parse('2025-06-21T10:00:00Z'), 42.15, 24.75)).toBeGreaterThan(65)
    expect(sunElevation(Date.parse('2025-06-21T22:00:00Z'), 42.15, 24.75)).toBeLessThan(-15)
    expect(sunElevation(Date.parse('2025-12-21T10:00:00Z'), 42.15, 24.75)).toBeGreaterThan(20)
    expect(sunElevation(Date.parse('2025-12-21T10:00:00Z'), 42.15, 24.75)).toBeLessThan(26)
  })

  it('comes with the forecast', () => {
    const read = parseMetNo(sample)
    expect(read.lat).toBeCloseTo(42.15)
    expect(read.lon).toBeCloseTo(24.75)
  })
})

describe('bees', () => {
  const cold = (date: string) => hours(date, () => 8, () => 70)
  // warm from 10:00 to 16:00
  const mild = (date: string) => hours(date, h => (h >= 10 && h < 16 ? 15 : 9), () => 60)

  it('fly in warm daylight hours only', () => {
    const [day] = summarize(forecast(mild('2025-06-10')))
    expect(day.beeHours).toBe(6)
    expect([day.beeFrom, day.beeTo]).toEqual([10, 16])
    expect(day.beeExact).toBe(true)
    const night = summarize(forecast(hours('2025-06-10', h => (h < 4 ? 20 : 5), () => 60)))[0]
    expect(night.beeHours).toBe(0)
  })

  it('stay home in wind and rain', () => {
    expect(summarize(forecast(hours('2025-06-10', () => 20, () => 60, 0, () => 9)))[0].beeHours).toBe(0)
    expect(summarize(forecast(hours('2025-06-10', () => 20, () => 90, 24)))[0].beeHours).toBe(0)
  })

  it('bring news when they fly after two days at home', () => {
    const days = summarize(forecast(cold('2025-06-08'), cold('2025-06-09'), mild('2025-06-10'), mild('2025-06-11')))
    const alerts = evaluate(days, ['apiary']).filter(alert => alert.kind === 'bees')
    expect(alerts.map(alert => alert.date)).toEqual(['2025-06-10'])
    expect(alerts[0].facts).toMatchObject({ hours: 6, from: 10, to: 16, still: 2, exact: 1 })
    expect(SHARED.bg.alert(alerts[0])).toContain('от 10 до 16')
    // one day at home is not news
    const short = summarize(forecast(mild('2025-06-08'), cold('2025-06-09'), mild('2025-06-10')))
    expect(evaluate(short, ['apiary']).some(alert => alert.kind === 'bees')).toBe(false)
  })

  it('are good news, not a warning', () => {
    const days = summarize(forecast(cold('2025-06-08'), cold('2025-06-09'), mild('2025-06-10')))
    expect(worst(evaluate(days, ['apiary']))).not.toHaveProperty('bees')
  })
})

describe('spraying', () => {
  // calm and mild all day; dry; the morning is cool, the bees fly from 10:00
  const fine = (date: string) => hours(date, h => (h >= 10 && h < 16 ? 18 : 10), () => 60, 0, () => 2)

  it('finds the longest window in the working hours', () => {
    const days = summarize(forecast(fine('2025-06-10'), fine('2025-06-11')))
    expect(days[0].spray).toEqual({ from: 5, to: 22, hours: 17 })
    expect(days[0].sprayKnown).toBe(true)
  })

  it('with bees in mind, keeps to the hours they stay home', () => {
    const days = summarize(forecast(fine('2025-06-10'), fine('2025-06-11')))
    // 5:00 to 10:00 before they fly, 16:00 to 22:00 after: the longer one
    expect(days[0].sprayNoBees).toEqual({ from: 16, to: 22, hours: 6 })
  })

  it('needs no rain in the hours after', () => {
    const wetEvening = hours('2025-06-10', () => 15, () => 60, 0, () => 2)
    for (const step of wetEvening) if (new Date(step.time).getUTCHours() + 3 >= 12) step.rain = 1
    const [day] = summarize(forecast(wetEvening, fine('2025-06-11')))
    // rain from 12:00: the last good hour to start is 7:00, four dry hours before it
    expect(day.spray).toEqual({ from: 5, to: 8, hours: 3 })
  })

  it('says nothing for days not hour by hour, nor in wind', () => {
    const windy = summarize(forecast(hours('2025-06-10', () => 15, () => 60, 0, () => 6), fine('2025-06-11')))
    expect(windy[0].spray).toBeNull()
    const coarse = summarize({ ...forecast(), steps: [0, 6, 12, 18].map(h => ({ ...fine('2025-06-12')[0],
      time: new Date(Date.parse('2025-06-12T00:00:00+03:00') + h * 3600_000).toISOString(), hours: 6 as const })) })
    expect(coarse[0].sprayKnown).toBe(false)
    expect(coarse[0].spray).toBeNull()
  })

  it('reads the real forecast without trouble', () => {
    const days = summarize(parseMetNo(sample))
    expect(days.some(day => day.sprayKnown)).toBe(true)
    expect(days.filter(day => !day.sprayKnown).every(day => day.spray === null)).toBe(true)
    expect(hoursOf(parseMetNo(sample)).length).toBeGreaterThan(200)
  })
})
