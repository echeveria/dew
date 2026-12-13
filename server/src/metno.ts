// MET Norway's Locationforecast 2.0. Their terms: say who you are in the
// User-Agent, keep coordinates to four decimals, and do not ask again before
// the Expires header says the forecast has changed; If-Modified-Since then
// turns an unchanged forecast into a cheap 304.

export interface Fetched {
  changed: boolean
  body?: string
  expiresAt: number
  lastModified: string | null
}

export type ForecastSource = (lat: number, lon: number, lastModified: string | null) => Promise<Fetched>

const URL_BASE = 'https://api.met.no/weatherapi/locationforecast/2.0/complete'
const FALLBACK_TTL = 30 * 60_000

export function metNo(userAgent: string, fetcher: typeof fetch = fetch): ForecastSource {
  return async (lat, lon, lastModified) => {
    const url = `${URL_BASE}?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`
    const headers: Record<string, string> = { 'User-Agent': userAgent, Accept: 'application/json' }
    if (lastModified) headers['If-Modified-Since'] = lastModified
    const response = await fetcher(url, { headers, signal: AbortSignal.timeout(20_000) })
    const expires = Date.parse(response.headers.get('expires') ?? '')
    const expiresAt = Number.isFinite(expires) ? expires : Date.now() + FALLBACK_TTL
    if (response.status === 304) return { changed: false, expiresAt, lastModified }
    if (!response.ok) throw new Error(`MET Norway answered ${response.status} for ${lat},${lon}`)
    return { changed: true, body: await response.text(), expiresAt, lastModified: response.headers.get('last-modified') }
  }
}

// Open-Meteo, for the season so far: daily temperatures, rain and
// evapotranspiration. Free for non-commercial use without a key, CC BY 4.0.
// The archive (ERA5) lags about five days, so the last two weeks come from
// the forecast API's past days, which also gives the days ahead.

export interface HistorySource {
  /** Daily values from `start` to `end` (YYYY-MM-DD), as Open-Meteo's JSON. */
  archive(lat: number, lon: number, start: string, end: string): Promise<unknown>
  /** The last two weeks and the next four days. */
  recent(lat: number, lon: number): Promise<unknown>
}

const DAILY = 'temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration'
const MAX_HISTORY_BYTES = 1_000_000

export function openMeteo(userAgent: string, fetcher: typeof fetch = fetch): HistorySource {
  async function get(url: string): Promise<unknown> {
    const response = await fetcher(url, { headers: { 'User-Agent': userAgent, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) })
    if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`)
    const text = await response.text()
    if (text.length > MAX_HISTORY_BYTES) throw new Error('Open-Meteo answered too much')
    return JSON.parse(text)
  }
  const place = (lat: number, lon: number) => `latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&daily=${DAILY}&timezone=Europe%2FSofia`
  return {
    archive: (lat, lon, start, end) => get(`https://archive-api.open-meteo.com/v1/archive?${place(lat, lon)}&start_date=${start}&end_date=${end}`),
    recent: (lat, lon) => get(`https://api.open-meteo.com/v1/forecast?${place(lat, lon)}&past_days=14&forecast_days=4`)
  }
}
