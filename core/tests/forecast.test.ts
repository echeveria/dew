import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { evaluate, kindsFor, worst } from '../src/alerts.ts'
import type { Day, Forecast, Step } from '../src/forecast.ts'
import { localDate, parseMetNo, summarize } from '../src/forecast.ts'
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

function hours(date: string, temp: (h: number) => number, rh: (h: number) => number, rain = 0): Step[] {
  return Array.from({ length: 24 }, (_, h) => ({
    time: new Date(Date.parse(`${date}T00:00:00+03:00`) + h * 3600_000).toISOString(),
    hours: 1 as const, temp: temp(h), rh: rh(h), dew: null, wind: 3, gust: null, fog: null,
    rain: rain / 24, rainMax: null, thunder: null, symbol: 'cloudy'
  }))
}

function forecast(...days: Step[][]): Forecast {
  return { updatedAt: '', steps: days.flat() }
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
    expect(kindsFor([])).toEqual(['rain', 'storm', 'frost', 'heat'])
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
