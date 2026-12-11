import { useEffect, useState } from 'react'
import type { KindId } from '../../core/src/alerts.ts'
import { LANGS, type Lang } from '../../core/src/i18n.ts'
import { api, ApiError, type PointSummary, type User } from './api.ts'
import { PushNotice } from './PointSheet.tsx'
import { enablePush, syncPush, usePushState } from './push.ts'
import { errorText, setLang, useT } from './texts.ts'
import { Button, Credits, Section, Sheet, SheetHeader } from './ui.tsx'
import { KIND_ICON } from './weather.ts'

/** Signing in by email, or, once in: language, notifications, subscriptions and requests. */
export function AccountSheet({ user, points, onUser, onClose, onOpenPoint, onAdmin, toast, installPrompt }: {
  user: User | null
  points: PointSummary[]
  onUser(user: User | null): void
  onClose(): void
  onOpenPoint(id: number): void
  onAdmin(): void
  toast(text: string): void
  installPrompt: (() => void) | null
}) {
  const t = useT()
  return (
    <Sheet onClose={onClose} label={t.account}>
      <SheetHeader title={user ? t.account : t.signIn} subtitle={user ? undefined : t.tagline} onClose={onClose} closeLabel={t.close} />
      {user
        ? <Profile user={user} points={points} onUser={onUser} onOpenPoint={onOpenPoint} onAdmin={onAdmin} toast={toast} />
        : <SignIn toast={toast} onUser={onUser} />}
      <Section title={t.language}>
        <LanguagePicker user={user} onUser={onUser} />
      </Section>
      {installPrompt && (
        <div className="mt-6"><Button kind="soft" className="w-full" onClick={installPrompt}>📲 {t.install}</Button></div>
      )}
      <Credits forecastBy={t.forecastBy} sourceCode={t.sourceCode} />
    </Sheet>
  )
}

function SignIn({ toast, onUser }: { toast(text: string): void; onUser(user: User): void }) {
  const t = useT()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [devLink, setDevLink] = useState('')
  const [problem, setProblem] = useState('')
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState('')

  async function enter(value: string) {
    setBusy(true)
    try {
      const answer = await api.loginCode(email, value, t.lang)
      onUser(answer.user)
      toast(t.signedIn)
      void syncPush()
    } catch (problem) {
      toast(errorText(problem instanceof ApiError ? problem.code : 'default'))
      setCode('')
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const answer = await api.login(email, t.lang)
      setSent(true)
      setDevLink(answer.devLink ?? '')
      setDevCode(answer.devCode ?? '')
      setProblem('')
    } catch (problem) {
      toast(errorText(problem instanceof ApiError ? problem.code : 'default'))
      setProblem(problem instanceof ApiError ? problem.detail : '')
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <div className="rounded-3xl bg-teal-50 p-5 text-teal-900 dark:bg-teal-950/50 dark:text-teal-100">
        <div className="mb-2 text-4xl">📬</div>
        <p className="text-[15px]">{t.codeSent}</p>
        <p className="mt-1 text-sm font-medium">{email}</p>
        <form className="mt-4" onSubmit={event => { event.preventDefault(); void enter(code) }}>
          <label className="mb-1.5 block text-sm font-medium">{t.codeLabel}</label>
          <input autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7}
            value={code} disabled={busy} placeholder="000000"
            onChange={event => {
              const digits = event.target.value.replace(/\D/g, '').slice(0, 6)
              setCode(digits)
              if (digits.length === 6) void enter(digits)
            }}
            className="h-14 w-full rounded-2xl border border-teal-200 bg-white text-center font-mono text-2xl tracking-[0.5em] text-slate-900 outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15 dark:border-teal-800 dark:bg-slate-800 dark:text-white" />
          <Button type="submit" disabled={busy || code.length !== 6} className="mt-3 w-full">{t.signIn}</Button>
        </form>
        <button type="button" onClick={() => { setSent(false); setCode('') }} className="mt-3 w-full text-sm text-teal-700 underline dark:text-teal-300">{t.otherEmail}</button>
        {devLink && (
          <div className="mt-4 rounded-2xl bg-white/70 p-3 dark:bg-slate-900/60">
            <p className="mb-2 text-sm">{t.devNoMail} <b className="font-mono">{devCode}</b></p>
            <a href={devLink} className="inline-flex min-h-11 w-full items-center justify-center rounded-2xl bg-teal-600 px-4 font-medium text-white">{t.devLink}</a>
          </div>
        )}
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{t.emailLabel}</span>
        <input type="email" required autoComplete="email" inputMode="email" value={email} onChange={event => setEmail(event.target.value)}
          placeholder="name@example.com"
          className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-base outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
      </label>
      <p className="text-sm text-slate-500">{t.emailHint}</p>
      {problem && <p className="rounded-2xl bg-red-50 p-3 font-mono text-xs break-words text-red-800 dark:bg-red-950/50 dark:text-red-200">{problem}</p>}
      <Button type="submit" disabled={busy || !email} className="w-full">{t.sendLink}</Button>
    </form>
  )
}

function Profile({ user, points, onUser, onOpenPoint, onAdmin, toast }: {
  user: User; points: PointSummary[]; onUser(user: User | null): void; onOpenPoint(id: number): void; onAdmin(): void; toast(text: string): void
}) {
  const t = useT()
  const [push, setPush] = usePushState()
  const [subscriptions, setSubscriptions] = useState<{ pointId: number; name: string; kinds: KindId[] }[] | null>(null)
  useEffect(() => { api.subscriptions().then(found => setSubscriptions(found.subscriptions)).catch(() => setSubscriptions([])) }, [])
  const requests = points.filter(point => point.status !== 'approved' && !point.requester)

  return (
    <>
      <div className="mb-2 flex items-center gap-3 rounded-3xl bg-slate-50 p-4 dark:bg-slate-800/60">
        <span className="grid size-11 place-items-center rounded-full bg-teal-600 text-lg font-semibold text-white uppercase">{user.email[0]}</span>
        <div className="min-w-0 flex-1">
          <div className="text-xs text-slate-500">{t.signedInAs}</div>
          <div className="truncate font-medium text-slate-900 dark:text-white">{user.email}</div>
        </div>
        <Button kind="ghost" onClick={() => void api.logout().then(() => onUser(null))}>{t.signOut}</Button>
      </div>
      {user.admin && <Button kind="soft" className="mb-2 w-full" onClick={onAdmin}>🛠️ {t.admin}</Button>}

      <Section title="🔔">
        {push === 'on' ? (
          <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-3.5 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
            <span className="flex-1">✓ {t.pushReady}</span>
            <Button kind="soft" className="min-h-9! text-sm" onClick={() => void api.testPush().catch(() => toast(errorText('default')))}>{t.pushTest}</Button>
          </div>
        ) : <PushNotice state={push} onEnable={async () => setPush(await enablePush())} />}
      </Section>

      <Section title={t.mySubscriptions}>
        {subscriptions === null ? <p className="text-slate-400">{t.loading}</p>
          : subscriptions.length === 0 ? <p className="text-[15px] text-slate-500">{t.noSubscriptions}</p>
          : (
            <ul className="space-y-1.5">
              {subscriptions.map(sub => (
                <li key={sub.pointId}>
                  <button onClick={() => onOpenPoint(sub.pointId)}
                    className="flex w-full items-center gap-3 rounded-2xl bg-slate-50 p-3.5 text-left hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800">
                    <span className="flex-1 font-medium text-slate-900 dark:text-white">{sub.name}</span>
                    <span className="text-lg">{sub.kinds.map(kind => KIND_ICON[kind]).join(' ')}</span>
                    <span className="text-slate-400">›</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </Section>

      {requests.length > 0 && (
        <Section title={t.myRequests}>
          <ul className="space-y-1.5">
            {requests.map(point => (
              <li key={point.id}>
                <button onClick={() => onOpenPoint(point.id)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-slate-50 p-3.5 text-left dark:bg-slate-800/60">
                  <span className="flex-1 font-medium text-slate-900 dark:text-white">{point.name}</span>
                  <span className="text-sm text-slate-500">{point.status === 'rejected' ? t.rejected : t.pending}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  )
}

function LanguagePicker({ user, onUser }: { user: User | null; onUser(user: User | null): void }) {
  const t = useT()
  const names: Record<Lang, string> = { bg: 'Български', en: 'English' }
  return (
    <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
      {LANGS.map(lang => (
        <button key={lang} onClick={() => {
          setLang(lang)
          if (user) void api.setLang(lang).then(answer => onUser(answer.user)).catch(() => {})
        }}
          className={`h-10 rounded-xl text-[15px] font-medium transition ${t.lang === lang
            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-600 dark:text-white' : 'text-slate-500'}`}>
          {names[lang]}
        </button>
      ))}
    </div>
  )
}
