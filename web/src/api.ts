import type { Alert, KindId, Level } from '../../core/src/alerts.ts'
import type { Day, Step } from '../../core/src/forecast.ts'
import type { Lang } from '../../core/src/i18n.ts'

export interface User { email: string; lang: Lang; admin: boolean }

export interface PointSummary {
  id: number
  name: string
  lat: number
  lon: number
  crops: string[]
  note: string
  status: 'pending' | 'approved' | 'rejected'
  requester?: string
  risk?: Partial<Record<KindId, Level>>
  now?: { symbol: string; temp: number }
}

export interface PointDetail {
  point: PointSummary
  canEdit: 'all' | 'own' | null
  kinds: KindId[]
  subscribed: KindId[] | null
  /** What this person grows at the point besides its own crops. */
  myCrops: string[]
  weather: null | {
    updatedAt: string; days: Day[]; steps: Step[]; alerts: Alert[]; today: string
    season: {
      since: string | null
      waterBalance: number | null
      codling: null | {
        phase: 'before' | 'season' | 'after'; sum: number; generations: number
        next: { stage: 'flight' | 'hatch1' | 'hatch2' | 'hatch3'; sum: number } | null; inDays: number | null
      }
    }
  }
}

export class ApiError extends Error {
  code: string
  status: number
  detail: string
  constructor(code: string, status: number, detail = '') { super(code); this.code = code; this.status = status; this.detail = detail }
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin'
    })
  } catch {
    throw new ApiError('offline', 0)
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(data.error ?? 'default', response.status, typeof data.detail === 'string' ? data.detail : '')
  return data as T
}

export const api = {
  me: () => call<{ user: User | null }>('GET', '/api/me'),
  login: (email: string, lang: Lang) => call<{ sent: boolean; devLink?: string; devCode?: string }>('POST', '/api/login', { email, lang }),
  loginCode: (email: string, code: string, lang: Lang) => call<{ user: User }>('POST', '/api/login/code', { email, code, lang }),
  confirm: (token: string, lang: Lang) => call<{ user: User }>('POST', '/api/login/confirm', { token, lang }),
  logout: () => call('POST', '/api/logout'),
  setLang: (lang: Lang) => call<{ user: User }>('PUT', '/api/me', { lang }),
  points: () => call<{ points: PointSummary[] }>('GET', '/api/points'),
  point: (id: number) => call<PointDetail>('GET', `/api/points/${id}`),
  addPoint: (point: { name: string; lat: number; lon: number; crops: string[]; note: string }) =>
    call<{ point: PointSummary }>('POST', '/api/points', point),
  editPoint: (id: number, changes: Partial<Pick<PointSummary, 'name' | 'crops' | 'note' | 'status' | 'lat' | 'lon'>>) =>
    call<{ point: PointSummary }>('PATCH', `/api/points/${id}`, changes),
  removePoint: (id: number) => call('DELETE', `/api/points/${id}`),
  subscriptions: () => call<{ subscriptions: { pointId: number; name: string; kinds: KindId[]; crops: string[] }[] }>('GET', '/api/subscriptions'),
  subscribe: (pointId: number, change: { kinds?: KindId[]; crops?: string[] }) =>
    call<{ subscribed: KindId[] | null; myCrops: string[]; kinds: KindId[] }>('PUT', `/api/subscriptions/${pointId}`, change),
  pushKey: () => call<{ key: string }>('GET', '/api/push/key'),
  addDevice: (subscription: PushSubscriptionJSON) => call('POST', '/api/push', subscription),
  removeDevice: (endpoint: string) => call('DELETE', '/api/push', { endpoint }),
  testPush: () => call<{ sent: number }>('POST', '/api/push/test')
}
