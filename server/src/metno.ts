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
