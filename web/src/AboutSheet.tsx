import type { CSSProperties } from 'react'
import { ROUGH, type KindId } from '../../core/src/alerts.ts'
import { useT } from './texts.ts'
import { Button, Credits, Section, Sheet, SheetHeader } from './ui.tsx'
import { KIND_ICON } from './weather.ts'

// What Rosa is, what the pins on the map mean and how to use it. It opens by
// itself on the first visit, and from the name at the top after that.

const KINDS: { kind: KindId; crops?: string }[] = [
  { kind: 'blight', crops: '🥔🍅' }, { kind: 'downy', crops: '🍇' }, { kind: 'powdery', crops: '🍇' },
  { kind: 'botrytis', crops: '🍇' }, { kind: 'wintercold', crops: '🍇' }, { kind: 'scab', crops: '🍎' }, { kind: 'fireblight', crops: '🍎' },
  { kind: 'codling', crops: '🍎' }, { kind: 'irrigation', crops: '🥔🍅🥬🍎🌾' },
  { kind: 'rain' }, { kind: 'storm' }, { kind: 'frost' }, { kind: 'heat' }
]

// not dangers but chances: when work can be done
const HELPS: { kind: KindId; crops?: string }[] = [
  { kind: 'spray' }, { kind: 'spraybees' }, { kind: 'bees', crops: '🐝' }
]

export function AboutSheet({ onClose }: { onClose(): void }) {
  const t = useT()
  const a = t.about
  return (
    <Sheet onClose={onClose} label={a.title} startTall>
      <SheetHeader title={a.title} onClose={onClose} closeLabel={t.close} />

      <div className="rounded-3xl bg-gradient-to-br from-teal-600 to-emerald-600 p-5 text-white shadow-lg shadow-teal-900/20">
        <div className="flex items-center gap-3">
          <img src="/icon.svg" alt="" className="size-12 rounded-2xl bg-white/15 p-1.5" />
          <div>
            <div className="text-2xl font-semibold tracking-tight">{t.appName}</div>
            <div className="text-sm text-white/85">{t.tagline}</div>
          </div>
        </div>
        <p className="mt-4 text-[15px] leading-relaxed"><b>{a.notForecast}</b> {a.intro}</p>
      </div>
      <p className="mt-3 flex gap-2.5 rounded-2xl bg-amber-50 p-3.5 text-sm leading-snug text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <span aria-hidden="true">💡</span><span>{a.caution}</span>
      </p>

      <Section title={a.mapTitle}>
        <ul className="space-y-1">
          <Legend ring="#10b981" text={a.green} />
          <Legend ring="#f59e0b" text={a.amber} />
          <Legend ring="#ef4444" warning text={a.red} />
          <Legend ring="#94a3b8" pending text={a.pending} />
        </ul>
        <p className="mt-3 text-sm leading-snug text-slate-500 dark:text-slate-400">{a.pinNote}</p>
      </Section>

      <Section title={a.howTitle}>
        <ol className="space-y-3">
          {a.steps.map(([title, text], index) => (
            <li key={title} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-teal-100 text-sm font-semibold text-teal-800 dark:bg-teal-900/60 dark:text-teal-200">{index + 1}</span>
              <div className="min-w-0 pt-0.5">
                <div className="font-medium text-slate-900 dark:text-white">{title}</div>
                <p className="mt-0.5 text-sm leading-snug text-slate-600 dark:text-slate-300">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section title={a.kindsTitle}>
        <Kinds list={KINDS} />
      </Section>

      <Section title={a.helpsTitle}>
        <p className="mb-3 text-sm leading-snug text-slate-600 dark:text-slate-300">{a.helpsIntro}</p>
        <Kinds list={HELPS} />
        <p className="mt-3 text-sm leading-snug text-slate-500 dark:text-slate-400">{a.helpsNote}</p>
      </Section>

      <Button onClick={onClose} className="mt-6 w-full">{a.start}</Button>
      <Credits forecastBy={t.forecastBy} sourceCode={t.sourceCode} />
    </Sheet>
  )
}

function Kinds({ list }: { list: { kind: KindId; crops?: string }[] }) {
  const t = useT()
  const a = t.about
  return (
    <ul className="grid gap-2">
      {list.map(({ kind, crops }) => (
        <li key={kind} className="flex gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <span className="text-2xl leading-none" aria-hidden="true">{KIND_ICON[kind]}</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="font-medium text-slate-900 dark:text-white">{t.shared.kinds[kind].name}</span>
              {ROUGH.includes(kind) && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-900/50 dark:text-amber-100">{a.rough}</span>}
              <span className="ml-auto shrink-0 text-xs text-slate-500 dark:text-slate-400">{crops ? `${a.onlyFor} ${crops}` : a.everyPoint}</span>
            </div>
            <p className="mt-0.5 text-[13px] leading-snug text-slate-600 dark:text-slate-300">{t.shared.kinds[kind].about}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** A pin as the map draws it, beside what it means. */
function Legend({ ring, text, warning, pending }: { ring: string; text: string; warning?: boolean; pending?: boolean }) {
  return (
    <li className="flex items-center gap-4 py-1.5">
      <span className={`pin pointer-events-none w-[84px] shrink-0 pb-2 ${warning ? 'pin-warning' : ''} ${pending ? 'pin-pending' : ''}`} aria-hidden="true">
        <span className="pin-face" style={{ '--ring': ring } as CSSProperties}>
          <span className="pin-icon">{pending ? '⏳' : warning ? '🌧️' : '⛅'}</span>
          {!pending && <span className="pin-temp">{warning ? '11°' : '18°'}</span>}
        </span>
      </span>
      <span className="text-[15px] leading-snug text-slate-700 dark:text-slate-200">{text}</span>
    </li>
  )
}
