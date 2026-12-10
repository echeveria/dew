import { useEffect, useRef, useState, type ReactNode } from 'react'

// Small pieces shared by the screens.

/**
 * A panel over the map: on a phone it rises from the bottom and can be
 * pulled up to full height or swiped down to close; from a tablet on it is
 * a column on the right.
 */
export function Sheet({ children, onClose, label }: { children: ReactNode; onClose(): void; label: string }) {
  const [tall, setTall] = useState(false)
  const start = useRef<number | null>(null)
  const [drag, setDrag] = useState(0)

  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  return (
    <section
      aria-label={label}
      className={`fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-3xl bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.18)]
        transition-[height] duration-300 ease-out dark:bg-slate-900
        md:inset-y-3 md:right-3 md:left-auto md:h-auto! md:w-[420px] md:rounded-3xl md:shadow-2xl
        ${tall ? 'h-[92dvh]' : 'h-[58dvh]'}`}
      style={drag > 0 ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}
    >
      <div
        className="flex shrink-0 cursor-grab touch-none justify-center pt-2.5 pb-1 md:hidden"
        onPointerDown={event => { start.current = event.clientY; (event.target as Element).setPointerCapture(event.pointerId) }}
        onPointerMove={event => { if (start.current !== null) setDrag(Math.max(0, event.clientY - start.current)) }}
        onPointerUp={event => {
          const moved = start.current === null ? 0 : event.clientY - start.current
          start.current = null
          setDrag(0)
          if (moved > 90) { if (tall) setTall(false); else onClose() }
          else if (moved < -40 || Math.abs(moved) < 6) setTall(!tall || moved < -40)
        }}
      >
        <span className="h-1.5 w-11 rounded-full bg-slate-300 dark:bg-slate-600" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:pt-4">
        {children}
      </div>
    </section>
  )
}

export function SheetHeader({ title, subtitle, onClose, closeLabel, actions }: {
  title: ReactNode; subtitle?: ReactNode; onClose(): void; closeLabel: string; actions?: ReactNode
}) {
  return (
    <header className="sticky top-0 z-10 -mx-5 mb-3 flex items-start gap-3 bg-white/95 px-5 pt-1 pb-3 backdrop-blur dark:bg-slate-900/95">
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-xl font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h2>
        {subtitle && <div className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</div>}
      </div>
      {actions}
      <button onClick={onClose} aria-label={closeLabel}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </header>
  )
}

export function Button({ children, onClick, kind = 'primary', disabled, type = 'button', className = '' }: {
  children: ReactNode; onClick?(): void; kind?: 'primary' | 'soft' | 'danger' | 'ghost'; disabled?: boolean; type?: 'button' | 'submit'; className?: string
}) {
  const look = {
    primary: 'bg-teal-600 text-white hover:bg-teal-700 shadow-sm shadow-teal-900/20',
    soft: 'bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
    danger: 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950 dark:text-red-300',
    ghost: 'text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-slate-800'
  }[kind]
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-[15px] font-medium transition
        active:scale-[0.98] disabled:opacity-50 ${look} ${className}`}>
      {children}
    </button>
  )
}

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="mt-6 first:mt-0">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function Toast({ text, onDone }: { text: string; onDone(): void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, 4000)
    return () => clearTimeout(timer)
  }, [text, onDone])
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-[max(4.5rem,calc(env(safe-area-inset-top)+4rem))] z-50 flex justify-center px-4">
      <div className="pointer-events-auto max-w-md rounded-2xl bg-slate-900/90 px-4 py-3 text-sm text-white shadow-xl backdrop-blur dark:bg-white/90 dark:text-slate-900">
        {text}
      </div>
    </div>
  )
}

/** On and off for one thing, with its explanation under the name. */
export function Toggle({ on, onChange, title, detail, icon, disabled }: {
  on: boolean; onChange(next: boolean): void; title: string; detail?: string; icon?: string; disabled?: boolean
}) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-2xl p-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/60 ${disabled ? 'opacity-50' : ''}`}>
      {icon && <span className="mt-0.5 text-xl leading-none">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium text-slate-900 dark:text-slate-100">{title}</span>
        {detail && <span className="mt-0.5 block text-[13px] leading-snug text-slate-500 dark:text-slate-400">{detail}</span>}
      </span>
      <input type="checkbox" className="peer sr-only" checked={on} disabled={disabled} onChange={event => onChange(event.target.checked)} />
      <span className="relative mt-0.5 h-7 w-12 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-teal-600 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500
        after:absolute after:top-0.5 after:left-0.5 after:size-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5 dark:bg-slate-600" />
    </label>
  )
}
