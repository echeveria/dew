import { useEffect, useState } from 'react'
import { CROPS, isWarning, ROUGH, type Alert, type KindId } from '../../core/src/alerts.ts'
import type { Day, Step } from '../../core/src/forecast.ts'
import { dayName } from '../../core/src/i18n.ts'
import { localDate } from '../../core/src/forecast.ts'
import { api, ApiError, type PointDetail, type User } from './api.ts'
import { enablePush, usePushState } from './push.ts'
import { errorText, useT } from './texts.ts'
import { Button, Credits, Section, Sheet, SheetHeader, Toggle } from './ui.tsx'
import { CROP_ICON, deg, hour, icon, KIND_ICON } from './weather.ts'

export function PointSheet({ id, user, onClose, onSignIn, onChanged, onEdit, toast }: {
  id: number
  onEdit(): void
  user: User | null
  onClose(): void
  onSignIn(): void
  onChanged(): void
  toast(text: string): void
}) {
  const t = useT()
  const [detail, setDetail] = useState<PointDetail | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    setDetail(null)
    setError('')
    api.point(id).then(found => { if (live) setDetail(found) })
      .catch(problem => { if (live) setError(errorText(problem instanceof ApiError ? problem.code : 'default')) })
    return () => { live = false }
  }, [id, user?.email])

  // after the crops change, the kinds and the warnings do too; no skeleton for that
  function reload() {
    api.point(id).then(setDetail).catch(() => {})
  }

  const point = detail?.point
  const cropLine = point?.crops.length
    ? point.crops.map(crop => `${CROP_ICON[crop] ?? ''} ${t.shared.crops[crop as keyof typeof t.shared.crops] ?? crop}`).join(' · ')
    : undefined

  return (
    <Sheet onClose={onClose} label={point?.name ?? t.loading}>
      <SheetHeader title={point?.name ?? (error ? '—' : t.loading)} subtitle={cropLine} onClose={onClose} closeLabel={t.close}
        actions={detail?.canEdit ? (
          <button onClick={onEdit} aria-label={t.edit} title={t.edit}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300">
            <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
          </button>
        ) : undefined} />
      {error && <p className="text-red-600">{error}</p>}
      {!detail && !error && <Skeleton />}
      {detail && point && point.status !== 'approved' && (
        <Pending detail={detail} user={user} onDone={() => { onChanged(); onClose() }} toast={toast} />
      )}
      {detail?.weather && <Forecast detail={detail} />}
      {detail && point?.status === 'approved' && !detail.weather && <p className="text-slate-500">{t.noForecast}</p>}
      {detail && point?.status === 'approved' && (
        <Subscribe detail={detail} user={user} onSignIn={onSignIn} toast={toast}
          onSaved={(subscribed, cropsChanged) => { setDetail({ ...detail, subscribed }); if (cropsChanged) reload() }} />
      )}
      {detail && (
        <Credits forecastBy={detail.weather ? t.forecastBy : undefined} sourceCode={t.sourceCode}
          updated={detail.weather ? `${t.updated} ${hour(detail.weather.updatedAt, t.lang)}` : undefined} />
      )}
    </Sheet>
  )
}

function Skeleton() {
  return (
    <div className="animate-pulse space-y-3">
      <div className="h-28 rounded-3xl bg-slate-100 dark:bg-slate-800" />
      <div className="h-20 rounded-3xl bg-slate-100 dark:bg-slate-800" />
      <div className="h-40 rounded-3xl bg-slate-100 dark:bg-slate-800" />
    </div>
  )
}

function Forecast({ detail }: { detail: PointDetail }) {
  const t = useT()
  const weather = detail.weather!
  // late in the evening little of today is left: show tomorrow instead
  const first = weather.days[0]
  const late = !!first && first.hoursCovered < 6 && weather.days.length > 1
  const today = late ? weather.days[1] : first
  const now = weather.steps[0]
  const grown = [...detail.point.crops, ...detail.myCrops]
  // the days still to come, without one that is nearly over
  const ahead = late ? weather.days.slice(1) : weather.days
  return (
    <>
      {today && now && <TodayCard day={today} now={now} tomorrow={late} />}
      <Section title={t.warnings}>
        <Warnings alerts={weather.alerts.filter(isWarning)} days={weather.days} />
      </Section>
      <Section title={t.nextHours}>
        <Hours steps={weather.steps.slice(0, 30)} />
      </Section>
      <Section title={t.nextDays}>
        <Days days={weather.days} alerts={weather.alerts} />
      </Section>
      {/* help for the work, after the weather itself */}
      <Section title={`💦 ${t.spraying}`}>
        <Spraying days={ahead.filter(day => day.sprayKnown)} />
      </Section>
      {grown.includes('apiary') && (
        <Section title={`🐝 ${t.bees}`}>
          <Bees days={ahead.slice(0, 5)} />
        </Section>
      )}
      <SeasonCard detail={detail} grown={grown} />
    </>
  )
}

function TodayCard({ day, now, tomorrow }: { day: Day; now: Step; tomorrow: boolean }) {
  const t = useT()
  return (
    <div className="mb-2 overflow-hidden rounded-3xl bg-gradient-to-br from-teal-500 to-sky-600 p-5 text-white shadow-lg shadow-teal-900/20">
      <div className="flex items-center gap-4">
        <span className="text-6xl leading-none drop-shadow">{icon(now.symbol)}</span>
        <div className="flex-1">
          <div className="text-5xl font-light tracking-tight">{deg(now.temp)}</div>
          <div className="text-sm text-white/85">{tomorrow ? t.tomorrow : t.today}: {deg(day.tempMin)} / {deg(day.tempMax)}</div>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
        <Fact label={t.rain} value={`${day.rain} ${t.mm}`} />
        <Fact label={t.wind} value={`${Math.round(now.wind)} ${t.ms}`} />
        <Fact label={t.humidity} value={`${Math.round(now.rh)}%`} />
      </dl>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/15 px-2 py-2 backdrop-blur-sm">
      <dt className="text-[11px] tracking-wide text-white/75 uppercase">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  )
}

function Warnings({ alerts, days }: { alerts: Alert[]; days: Day[] }) {
  const t = useT()
  const soon = new Set(days.slice(0, 5).map(day => day.date))
  // one card per kind: its days, and the sentence of its worst day
  const groups = new Map<KindId, Alert[]>()
  for (const alert of alerts.filter(alert => soon.has(alert.date)).sort((a, b) => a.date.localeCompare(b.date))) {
    groups.set(alert.kind, [...(groups.get(alert.kind) ?? []), alert])
  }
  const cards = [...groups.values()].map(list => ({ list, top: list.reduce((a, b) => (b.level > a.level ? b : a)) }))
    .sort((a, b) => b.top.level - a.top.level || a.list[0].date.localeCompare(b.list[0].date))
  if (!cards.length) {
    return <p className="rounded-2xl bg-emerald-50 p-4 text-[15px] text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">✓ {t.noWarnings}</p>
  }
  return (
    <ul className="space-y-2">
      {cards.map(({ list, top }) => (
        <li key={top.kind}
          className={`flex gap-3 rounded-2xl border-l-4 p-3.5 ${top.level === 2
            ? 'border-red-500 bg-red-50 dark:bg-red-950/40' : 'border-amber-400 bg-amber-50 dark:bg-amber-950/40'}`}>
          <span className="text-2xl leading-none">{KIND_ICON[top.kind]}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold text-slate-900 dark:text-white">{t.shared.kinds[top.kind].name}</span>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${top.level === 2
                ? 'bg-red-500 text-white' : 'bg-amber-400 text-amber-950'}`}>{t.shared.levels[top.level]}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {list.map(alert => (
                <span key={alert.date} className={`rounded-lg px-1.5 py-0.5 text-xs first-letter:uppercase ${alert.level === 2
                  ? 'bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-100' : 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100'}`}>
                  {list.length === 1 ? dayName(alert.date, t.lang) : dayName(alert.date, t.lang, 'short')}
                </span>
              ))}
            </div>
            <p className="mt-1.5 text-sm leading-snug text-slate-700 dark:text-slate-200">{t.shared.alert(top)}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

const THIRSTY = ['potato', 'tomato', 'vegetables', 'orchard', 'field']

type Codling = NonNullable<NonNullable<PointDetail['weather']>['season']['codling']>

/** Where codling moth stands, in a sentence or two. */
function codlingText(t: ReturnType<typeof useT>, c: Codling): string {
  if (c.phase === 'after') return t.codlingAfter[c.generations]
  if (c.phase === 'before') return t.codlingBefore.replace('%1', String(c.sum))
  if (!c.next) return t.codlingAllDone
  const progress = t.codlingProgress.replace('%1', String(c.sum)).replace('%2', String(c.next.sum)).replace('%3', t.codlingNext[c.next.stage])
  if (c.inDays === null) return progress
  return `${progress} ${c.inDays === 0 ? t.codlingToday : t.codlingInDays.replace('%1', String(c.inDays))}`
}

function SeasonCard({ detail, grown }: { detail: PointDetail; grown: string[] }) {
  const t = useT()
  const season = detail.weather?.season
  if (!season) return null
  const codling = season.codling
  const moth = grown.includes('orchard') && codling !== null
  const water = grown.some(crop => THIRSTY.includes(crop)) && season.waterBalance !== null
  if (!moth && !water) return null
  return (
    <Section title={`🗓️ ${t.season}`}>
      <dl className="space-y-2 text-[15px]">
        {moth && (
          <div>
            <dt className="text-sm text-slate-500">🐛 {t.codlingTitle}</dt>
            <dd className="font-semibold text-slate-900 dark:text-white">{codlingText(t, codling!)}</dd>
            <dd className="mt-0.5 text-[13px] leading-snug text-slate-500">{t.codlingHow}</dd>
          </div>
        )}
        {water && (
          <div>
            <dt className="text-sm text-slate-500">💧 {t.seasonBalance}</dt>
            <dd className={`font-semibold ${season.waterBalance! <= -25 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'}`}>
              {season.waterBalance! > 0 ? '+' : ''}{season.waterBalance} {t.mm}
            </dd>
          </div>
        )}
      </dl>
      <p className="mt-2 text-[13px] leading-snug text-slate-500">{t.seasonNote.replace('%1', season.since ? dayName(season.since, t.lang) : '—')}</p>
    </Section>
  )
}

function DayLabel({ date, index }: { date: string; index: number }) {
  const t = useT()
  return (
    <span className="w-24 shrink-0 text-[15px] text-slate-800 first-letter:uppercase dark:text-slate-100">
      {index === 0 && date === localDate(Date.now()) ? t.today : dayName(date, t.lang, 'short').split(',')[0]}
    </span>
  )
}

function Bees({ days }: { days: Day[] }) {
  const t = useT()
  return (
    <>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {days.map((day, index) => {
          const flies = day.beeExact ? day.beeHours >= 2 : day.beeHours >= 3
          const text = day.beeExact
            ? day.beeHours ? `${day.beeHours} ${t.hoursShort} · ${day.beeFrom}–${day.beeTo} ${t.hoursShort}` : t.beesNone
            : flies ? t.beesLikely : t.beesLikelyNot
          return (
            <li key={day.date} className="flex items-center gap-3 py-2.5">
              <DayLabel date={day.date} index={index} />
              <span className="text-xl leading-none">{flies ? '🐝' : '🏠'}</span>
              <span className={`flex-1 text-[15px] ${flies ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-500'}`}>{text}</span>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-[13px] leading-snug text-slate-500">{t.beesHint}</p>
    </>
  )
}

function Spraying({ days }: { days: Day[] }) {
  const t = useT()
  const window = (w: Day['spray']) => w ? `${w.from}–${w.to} ${t.hoursShort}` : t.sprayNone
  return (
    <>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {days.map((day, index) => (
          <li key={day.date} className="flex items-center gap-3 py-2.5">
            <DayLabel date={day.date} index={index} />
            <span className="grid flex-1 grid-cols-2 gap-2 text-[15px]">
              <span className={day.spray ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-400'}>
                <span className="block text-[11px] font-normal tracking-wide text-slate-500 uppercase">💦 {t.sprayAny}</span>
                {window(day.spray)}
              </span>
              <span className={day.sprayNoBees ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-400'}>
                <span className="block text-[11px] font-normal tracking-wide text-slate-500 uppercase">🌙 {t.sprayNoBees}</span>
                {window(day.sprayNoBees)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[13px] leading-snug text-slate-500">{t.sprayHint}</p>
    </>
  )
}

function Hours({ steps }: { steps: Step[] }) {
  const t = useT()
  const maxRain = Math.max(1, ...steps.map(step => step.rain))
  return (
    <div className="-mx-5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
      <ol className="flex gap-1.5">
        {steps.map(step => (
          <li key={step.time} className="flex w-14 shrink-0 flex-col items-center gap-1 rounded-2xl bg-slate-50 py-2.5 dark:bg-slate-800/60">
            <span className="text-xs text-slate-500 dark:text-slate-400">{hour(step.time, t.lang)}</span>
            <span className="text-2xl leading-none">{icon(step.symbol)}</span>
            <span className="text-[15px] font-semibold text-slate-900 dark:text-white">{deg(step.temp)}</span>
            <span className="flex h-6 w-2 items-end overflow-hidden rounded-full bg-sky-100 dark:bg-sky-950" title={`${step.rain} ${t.mm}`}>
              <span className="w-full rounded-full bg-sky-500" style={{ height: `${(step.rain / maxRain) * 100}%` }} />
            </span>
            <span className={`text-[11px] ${step.rh >= 90 ? 'font-semibold text-teal-700 dark:text-teal-300' : 'text-slate-400'}`}>
              {step.rh >= 90 ? '💧' : ''}{Math.round(step.rh)}%
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function Days({ days, alerts }: { days: Day[]; alerts: Alert[] }) {
  const t = useT()
  const low = Math.min(...days.map(day => day.tempMin))
  const high = Math.max(...days.map(day => day.tempMax))
  const span = Math.max(1, high - low)
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {days.map((day, index) => {
        const kinds = [...new Set(alerts.filter(alert => alert.date === day.date && isWarning(alert)).map(alert => alert.kind))] as KindId[]
        return (
          <li key={day.date} className="flex items-center gap-3 py-2.5">
            <span className="w-20 shrink-0 text-[15px] text-slate-800 first-letter:uppercase dark:text-slate-100">
              {index === 0 ? t.today : dayName(day.date, t.lang, 'short').split(',')[0]}
            </span>
            <span className="w-8 text-center text-2xl leading-none">{icon(day.symbol)}</span>
            <span className="w-8 text-right text-sm text-slate-500">{deg(day.tempMin)}</span>
            <span className="relative h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-slate-800">
              <span className="absolute inset-y-0 rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-orange-500"
                style={{ left: `${((day.tempMin - low) / span) * 100}%`, right: `${100 - ((day.tempMax - low) / span) * 100}%` }} />
            </span>
            <span className="w-8 text-sm font-semibold text-slate-900 dark:text-white">{deg(day.tempMax)}</span>
            <span className="w-16 text-right text-xs leading-tight text-sky-700 dark:text-sky-300">
              {day.rain > 0 ? `${day.rain} ${t.mm}` : ''}
              {kinds.length > 0 && <span className="block text-sm">{kinds.map(kind => KIND_ICON[kind]).join('')}</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function Subscribe({ detail, user, onSignIn, onSaved, toast }: {
  detail: PointDetail; user: User | null; onSignIn(): void; onSaved(kinds: KindId[] | null, cropsChanged: boolean): void; toast(text: string): void
}) {
  const t = useT()
  const [push, setPush] = usePushState()
  const [busy, setBusy] = useState(false)
  const chosen = new Set(detail.subscribed ?? [])

  async function toggleCrop(crop: string, on: boolean) {
    const next = on ? [...detail.myCrops, crop] : detail.myCrops.filter(c => c !== crop)
    setBusy(true)
    try {
      const { subscribed } = await api.subscribe(detail.point.id, { crops: next })
      onSaved(subscribed, true)
    } catch (problem) {
      toast(errorText(problem instanceof ApiError ? problem.code : 'default'))
    } finally {
      setBusy(false)
    }
  }

  async function toggle(kind: KindId, on: boolean) {
    const next = new Set(chosen)
    if (on) next.add(kind); else next.delete(kind)
    setBusy(true)
    try {
      const { subscribed } = await api.subscribe(detail.point.id, { kinds: [...next] })
      onSaved(subscribed, false)
      // the first subscription is the moment to ask for notifications
      if (on && push === 'off') setPush(await enablePush())
    } catch (problem) {
      toast(errorText(problem instanceof ApiError ? problem.code : 'default'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title={t.notifyMe}>
      {!user ? (
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
          <p className="mb-3 text-[15px] text-slate-600 dark:text-slate-300">{t.signInToSubscribe}</p>
          <Button onClick={onSignIn}>🔔 {t.signIn}</Button>
        </div>
      ) : (
        <>
          <PushNotice state={push} onEnable={async () => setPush(await enablePush())} />
          <p className="mt-3 mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">{t.myCrops}</p>
          <div className="flex flex-wrap gap-2">
            {CROPS.map(crop => {
              const onPoint = detail.point.crops.includes(crop)
              const on = onPoint || detail.myCrops.includes(crop)
              return (
                <button type="button" key={crop} aria-pressed={on} disabled={busy || onPoint}
                  onClick={() => void toggleCrop(crop, !on)}
                  className={`h-10 rounded-full border px-3.5 text-[15px] transition disabled:cursor-default ${on
                    ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'}
                    ${onPoint ? 'opacity-70' : ''}`}>
                  {onPoint ? '✓ ' : ''}{CROP_ICON[crop]} {t.shared.crops[crop]}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-[13px] leading-snug text-slate-500">{t.myCropsHint}</p>
          <p className="mt-4 mb-1 px-3 text-sm text-slate-500">{t.notifyAbout}</p>
          <div className="-mx-3">
            {detail.kinds.map(kind => (
              <Toggle key={kind} icon={KIND_ICON[kind]} on={chosen.has(kind)} disabled={busy}
                title={ROUGH.includes(kind) ? `${t.shared.kinds[kind].name} · ${t.rough}` : t.shared.kinds[kind].name} detail={t.shared.kinds[kind].about}
                onChange={on => void toggle(kind, on)} />
            ))}
          </div>
        </>
      )}
    </Section>
  )
}

export function PushNotice({ state, onEnable }: { state: ReturnType<typeof usePushState>[0]; onEnable(): void }) {
  const t = useT()
  if (state === 'checking' || state === 'on') return null
  const text = { 'ios-install': t.pushIos, blocked: t.pushBlocked, unsupported: t.pushUnsupported, off: t.pushOff }[state]
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-3.5 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
      <span className="min-w-0 flex-1">{text}</span>
      {state === 'off' && <Button onClick={onEnable} className="min-h-9! py-1.5 text-sm">🔔 {t.pushOn}</Button>}
    </div>
  )
}

function Pending({ detail, user, onDone, toast }: { detail: PointDetail; user: User | null; onDone(): void; toast(text: string): void }) {
  const t = useT()
  const point = detail.point
  async function act(run: () => Promise<unknown>) {
    try { await run(); onDone() } catch (problem) { toast(errorText(problem instanceof ApiError ? problem.code : 'default')) }
  }
  return (
    <div className="space-y-3">
      <p className="rounded-2xl bg-slate-50 p-4 text-[15px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
        ⏳ {point.status === 'rejected' ? t.rejected : t.pendingInfo}
      </p>
      {point.note && <p className="px-1 text-sm text-slate-500 italic">„{point.note}“</p>}
      <div className="flex flex-wrap gap-2">
        {user?.admin && <Button onClick={() => void act(() => api.editPoint(point.id, { status: 'approved' }))}>✓ {t.approve}</Button>}
        {user?.admin && <Button kind="soft" onClick={() => void act(() => api.editPoint(point.id, { status: 'rejected' }))}>{t.reject}</Button>}
        <Button kind="danger" onClick={() => void act(() => api.removePoint(point.id))}>{user?.admin ? t.remove : t.withdraw}</Button>
      </div>
    </div>
  )
}
