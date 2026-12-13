import type { KindId, Level } from '../../core/src/alerts.ts'
import { locale, type Lang } from '../../core/src/i18n.ts'

// MET Norway's symbol codes as pictures. Their own icon set is richer; an
// emoji reads the same on every phone and costs nothing to load.
export function icon(symbol: string): string {
  const night = symbol.endsWith('_night')
  const s = symbol.replace(/_(day|night|polartwilight)$/, '')
  if (s.includes('thunder')) return '⛈️'
  if (s.includes('snow')) return '🌨️'
  if (s.includes('sleet')) return '🌨️'
  if (s.includes('showers')) return '🌦️'
  if (s.includes('rain')) return '🌧️'
  if (s === 'fog') return '🌫️'
  if (s === 'cloudy') return '☁️'
  if (s === 'partlycloudy') return night ? '☁️' : '⛅'
  if (s === 'fair') return night ? '🌙' : '🌤️'
  if (s === 'clearsky') return night ? '🌙' : '☀️'
  return '🌡️'
}

export function deg(value: number): string {
  return `${Math.round(value)}°`
}

export function hour(time: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Sofia' }).format(new Date(time))
}

/** The highest level among the warnings, for a pin's colour. */
export function topLevel(risk: Partial<Record<KindId, Level>> | undefined): 0 | Level {
  return Math.max(0, ...Object.values(risk ?? {})) as 0 | Level
}

export const KIND_ICON: Record<KindId, string> = {
  blight: '🥔', downy: '🍇', powdery: '⚪', botrytis: '🟤', wintercold: '🥶', scab: '🍏', fireblight: '🍐', codling: '🐛', irrigation: '💧', rain: '🌧️', storm: '⛈️', frost: '❄️', heat: '🔥', bees: '🐝', spray: '💦', spraybees: '🌙'
}

export const CROP_ICON: Record<string, string> = {
  potato: '🥔', tomato: '🍅', grape: '🍇', orchard: '🍎', vegetables: '🥬', field: '🌾', apiary: '🐝'
}

export const LEVEL_STYLE: Record<0 | Level, string> = {
  0: 'bg-emerald-500',
  1: 'bg-amber-400',
  2: 'bg-red-500'
}
