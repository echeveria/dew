import { useCallback, useEffect, useRef, useState } from 'react'
import { AboutSheet } from './AboutSheet.tsx'
import { AccountSheet } from './AccountSheet.tsx'
import { AddPointSheet, Crosshair, EditPointSheet } from './AddPoint.tsx'
import { AdminSheet } from './AdminSheet.tsx'
import { api, ApiError, type PointSummary, type User } from './api.ts'
import { MapView, type MapApi } from './MapView.tsx'
import { PointSheet } from './PointSheet.tsx'
import { syncPush } from './push.ts'
import { errorText, langPicked, setLang, useT } from './texts.ts'
import type { Lang } from '../../core/src/i18n.ts'
import { Toast } from './ui.tsx'

// Where the app is lives in the address after #, so a notification, a
// sign-in link and the back button all land on the right sheet:
//   #/p/12   a point     #/account   the account     #/admin   the admin list
//   #/add    picking a place for a new point          #/login/<token>
//   #/about  what Rosa is and how to use it
type Route =
  | { name: 'map' } | { name: 'point'; id: number } | { name: 'account' } | { name: 'admin' }
  | { name: 'pick' } | { name: 'add'; lat: number; lon: number } | { name: 'login'; token: string }
  | { name: 'edit'; id: number } | { name: 'about' }

function readRoute(): Route {
  const parts = location.hash.replace(/^#\/?/, '').split('/')
  if (parts[0] === 'p' && Number(parts[1]) && parts[2] === 'edit') return { name: 'edit', id: Number(parts[1]) }
  if (parts[0] === 'p' && Number(parts[1])) return { name: 'point', id: Number(parts[1]) }
  if (parts[0] === 'login' && parts[1]) return { name: 'login', token: parts[1] }
  if (parts[0] === 'account') return { name: 'account' }
  if (parts[0] === 'admin') return { name: 'admin' }
  if (parts[0] === 'about') return { name: 'about' }
  if (parts[0] === 'add' && parts[1] && parts[2]) return { name: 'add', lat: Number(parts[1]), lon: Number(parts[2]) }
  if (parts[0] === 'add') return { name: 'pick' }
  return { name: 'map' }
}

function go(hash: string, replace = false) {
  if (replace) history.replaceState(null, '', hash); else history.pushState(null, '', hash)
  dispatchEvent(new HashChangeEvent('hashchange'))
}

const SEEN_ABOUT = 'rosa-seen-about'

interface InstallEvent extends Event { prompt(): Promise<void> }

export function App() {
  const t = useT()
  const [route, setRoute] = useState<Route>(readRoute)
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [points, setPoints] = useState<PointSummary[]>([])
  const [toast, setToast] = useState('')
  const [install, setInstall] = useState<InstallEvent | null>(null)
  const map = useRef<MapApi | null>(null)

  useEffect(() => {
    const changed = () => setRoute(readRoute())
    addEventListener('hashchange', changed)
    addEventListener('popstate', changed)
    const offerInstall = (event: Event) => { event.preventDefault(); setInstall(event as InstallEvent) }
    addEventListener('beforeinstallprompt', offerInstall)
    return () => { removeEventListener('hashchange', changed); removeEventListener('popstate', changed); removeEventListener('beforeinstallprompt', offerInstall) }
  }, [])

  useEffect(() => {
    // opened by a sign-in link: the confirmation below says who is in, and
    // an earlier "nobody" from here must not overwrite it
    if (readRoute().name === 'login') return
    api.me().then(answer => {
      setUser(answer.user)
      if (!answer.user) return
      // a language picked on this device wins; the account learns it
      if (langPicked()) {
        if (answer.user.lang !== t.lang) void api.setLang(t.lang).then(next => setUser(next.user)).catch(() => {})
      } else setLang(answer.user.lang)
    }).catch(() => { setUser(null); setToast(t.offline) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadPoints = useCallback(() => {
    api.points().then(answer => setPoints(answer.points)).catch(() => {})
  }, [])
  useEffect(() => { if (user !== undefined) loadPoints() }, [user, loadPoints])
  // forecasts change through the day: refresh the pins when the app comes back
  useEffect(() => {
    const visible = () => { if (document.visibilityState === 'visible') loadPoints() }
    document.addEventListener('visibilitychange', visible)
    return () => document.removeEventListener('visibilitychange', visible)
  }, [loadPoints])

  // a sign-in link opens the app; confirm it here, once (opening the link
  // fires both hashchange and popstate), then show the map
  const confirmed = useRef('')
  useEffect(() => {
    if (route.name !== 'login' || confirmed.current === route.token) return
    confirmed.current = route.token
    setToast(t.signingIn)
    api.confirm(route.token, t.lang).then(async answer => {
      // ask again, so a browser that refused the session cookie is noticed now
      const check = await api.me()
      setUser(check.user)
      setToast(check.user ? t.signedIn : t.noCookie)
      if (check.user) void syncPush()
      else console.warn('signed in as', answer.user.email, 'but the session cookie was not kept')
    }).catch(problem => {
      setToast(problem instanceof ApiError && problem.code === 'bad-link' ? t.badLink : errorText('default'))
      void api.me().then(answer => setUser(answer.user)).catch(() => setUser(null))
    })
      .finally(() => go('#/', true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route])

  // opening a point by link or from a list flies the map to it
  const flownTo = useRef<number | null>(null)
  useEffect(() => {
    if (route.name !== 'point') { flownTo.current = null; return }
    const point = points.find(p => p.id === route.id)
    if (point && map.current && flownTo.current !== point.id) {
      flownTo.current = point.id
      map.current.flyTo(point.lat, point.lon)
    }
  }, [route, points])

  // the admin list only for the admin; anyone else is told so and sent to the map
  useEffect(() => {
    if (route.name === 'admin' && user !== undefined && !user?.admin) {
      setToast(user ? t.adminOnly : t.errors['not-signed-in'])
      go(user ? '#/' : '#/account', true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, user])

  // a first visit by someone not signed in opens the explanation; anyone
  // signed in already knows the app, and finds it behind the name
  useEffect(() => {
    if (user === undefined || localStorage.getItem(SEEN_ABOUT)) return
    localStorage.setItem(SEEN_ABOUT, '1')
    if (!user && readRoute().name === 'map') go('#/about', true)
  }, [user])

  const close = useCallback(() => go('#/'), [])
  const selected = route.name === 'point' || route.name === 'edit' ? route.id : null
  const sheetOpen = route.name !== 'map' && route.name !== 'pick' && route.name !== 'login'

  return (
    <div className="fixed inset-0 overflow-hidden bg-slate-100 dark:bg-slate-950">
      <MapView points={points} selected={selected} padBottom={sheetOpen}
        onSelect={id => go(`#/p/${id}`, route.name === 'point')} onReady={api => { map.current = api }} />

      {/* the bar on top: name and account */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button onClick={() => go('#/about')} aria-label={t.about.help} title={t.about.help}
          className="pointer-events-auto flex h-12 items-center gap-2 rounded-2xl bg-white/90 pr-3 pl-2.5 shadow-lg shadow-slate-900/10 backdrop-blur transition active:scale-[0.98] dark:bg-slate-900/90">
          <img src="/icon.svg" alt="" className="size-8" />
          <span className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">{t.appName}</span>
          <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-teal-50 text-[13px] font-bold text-teal-700 dark:bg-teal-900/60 dark:text-teal-200">?</span>
        </button>
        <div className="flex-1" />
        <LanguageSwitch onPick={next => { setLang(next); if (user) void api.setLang(next).then(answer => setUser(answer.user)).catch(() => {}) }} />
        <button onClick={() => go('#/account')} aria-label={user ? t.account : t.signIn}
          className={`pointer-events-auto flex h-12 items-center gap-2 rounded-2xl bg-white/90 px-3 shadow-lg shadow-slate-900/10 backdrop-blur transition-[margin] dark:bg-slate-900/90 ${sheetOpen ? 'md:mr-[432px]' : ''}`}>
          {user
            ? <span className="grid size-8 place-items-center rounded-full bg-teal-600 font-semibold text-white uppercase">{user.email[0]}</span>
            : <span className="px-1 text-[15px] font-medium text-teal-700 dark:text-teal-300">{t.signIn}</span>}
        </button>
      </header>

      {/* asking for a new point */}
      {route.name === 'map' && user && (
        <button onClick={() => go('#/add')}
          className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex h-14 -translate-x-1/2 items-center gap-2 rounded-full bg-teal-600 px-6 text-[15px] font-semibold text-white shadow-xl shadow-teal-900/30 transition active:scale-95">
          <span className="text-xl leading-none">＋</span> {user.admin ? t.addPointAdmin : t.addPoint}
        </button>
      )}
      {route.name === 'map' && user && user.admin && points.some(p => p.status === 'pending') && (
        <button onClick={() => go('#/admin')}
          className="absolute top-[max(4.75rem,calc(env(safe-area-inset-top)+4rem))] right-3 z-20 rounded-full bg-amber-400 px-3.5 py-1.5 text-sm font-semibold text-amber-950 shadow-lg">
          {points.filter(p => p.status === 'pending').length} · {t.pendingPoints}
        </button>
      )}
      {route.name === 'pick' && (
        <Crosshair onCancel={close} onPick={() => {
          const { lat, lon } = map.current!.centre()
          go(`#/add/${lat.toFixed(5)}/${lon.toFixed(5)}`, true)
        }} />
      )}

      {route.name === 'point' && (
        <PointSheet id={route.id} user={user ?? null} onClose={close} onSignIn={() => go('#/account')}
          onEdit={() => go(`#/p/${route.id}/edit`)}
          onChanged={loadPoints} toast={setToast} />
      )}
      {route.name === 'account' && (
        <AccountSheet user={user ?? null} points={points} onClose={close} toast={setToast}
          onUser={next => { setUser(next); if (!next) go('#/', true) }}
          onOpenPoint={id => go(`#/p/${id}`)} onAdmin={() => go('#/admin')}
          installPrompt={install ? () => { void install.prompt(); setInstall(null) } : null} />
      )}
      {route.name === 'about' && <AboutSheet onClose={close} />}
      {route.name === 'admin' && user?.admin && (
        <AdminSheet points={points} onClose={close} onChanged={loadPoints} onOpenPoint={id => go(`#/p/${id}`)} toast={setToast} />
      )}
      {route.name === 'edit' && user && points.find(p => p.id === route.id) && (
        <EditPointSheet point={points.find(p => p.id === route.id)!} toast={setToast}
          onClose={() => go(`#/p/${route.id}`, true)}
          onSaved={() => { loadPoints(); go(`#/p/${route.id}`, true) }} />
      )}
      {route.name === 'add' && user && (
        <AddPointSheet place={{ lat: route.lat, lon: route.lon }} user={user} onClose={close} toast={setToast}
          onAdded={id => { loadPoints(); go(`#/p/${id}`, true) }} />
      )}
      {route.name === 'add' && user === null && <AccountSheet user={null} points={[]} onClose={close} onUser={setUser} onOpenPoint={() => {}} onAdmin={() => {}} toast={setToast} installPrompt={null} />}

      {toast && <Toast text={toast} onDone={() => setToast('')} />}
    </div>
  )
}

/** БГ | EN on the map itself, the one in use marked: whoever is or is not signed in. */
function LanguageSwitch({ onPick, className = '' }: { onPick(lang: Lang): void; className?: string }) {
  const t = useT()
  const names: Record<Lang, [string, string]> = { bg: ['БГ', 'Български'], en: ['EN', 'English'] }
  return (
    <div role="group" aria-label={t.language}
      className={`pointer-events-auto flex h-12 items-center gap-0.5 rounded-2xl bg-white/90 p-1 shadow-lg shadow-slate-900/10 backdrop-blur dark:bg-slate-900/90 ${className}`}>
      {(['bg', 'en'] as Lang[]).map(lang => (
        <button key={lang} onClick={() => { if (lang !== t.lang) onPick(lang) }} aria-pressed={lang === t.lang} title={names[lang][1]}
          className={`h-10 min-w-10 rounded-xl px-2 text-sm font-semibold transition ${lang === t.lang
            ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
          {names[lang][0]}
        </button>
      ))}
    </div>
  )
}
