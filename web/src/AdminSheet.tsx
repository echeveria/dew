import { api, ApiError, type PointSummary } from './api.ts'
import { errorText, useT } from './texts.ts'
import { Button, Section, Sheet, SheetHeader } from './ui.tsx'
import { CROP_ICON, LEVEL_STYLE, topLevel } from './weather.ts'

/** For the admin only: the requests to approve, and every point. */
export function AdminSheet({ points, onClose, onChanged, onOpenPoint, toast }: {
  points: PointSummary[]
  onClose(): void
  onChanged(): void
  onOpenPoint(id: number): void
  toast(text: string): void
}) {
  const t = useT()
  const pending = points.filter(point => point.status === 'pending')
  const others = points.filter(point => point.status !== 'pending')

  async function act(run: () => Promise<unknown>) {
    try { await run(); onChanged() } catch (problem) { toast(errorText(problem instanceof ApiError ? problem.code : 'default')) }
  }

  return (
    <Sheet onClose={onClose} label={t.admin}>
      <SheetHeader title={`🛠️ ${t.admin}`} onClose={onClose} closeLabel={t.close} />
      <Section title={`${t.pendingPoints} (${pending.length})`}>
        {pending.length === 0 ? <p className="text-[15px] text-slate-500">{t.nothingPending}</p> : (
          <ul className="space-y-2">
            {pending.map(point => (
              <li key={point.id} className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 dark:border-amber-900 dark:bg-amber-950/30">
                <div className="flex items-baseline gap-2">
                  <span className="flex-1 font-semibold text-slate-900 dark:text-white">{point.name}</span>
                  <span className="text-sm">{point.crops.map(crop => CROP_ICON[crop]).join('')}</span>
                </div>
                <div className="mt-0.5 text-sm text-slate-500">{t.requestedBy} {point.requester ?? '—'} · {point.lat.toFixed(3)}, {point.lon.toFixed(3)}</div>
                {point.note && <p className="mt-1 text-sm text-slate-600 italic dark:text-slate-300">„{point.note}“</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button className="min-h-9!" onClick={() => void act(() => api.editPoint(point.id, { status: 'approved' }))}>✓ {t.approve}</Button>
                  <Button kind="soft" className="min-h-9!" onClick={() => void act(() => api.editPoint(point.id, { status: 'rejected' }))}>{t.reject}</Button>
                  <Button kind="ghost" className="min-h-9!" onClick={() => onOpenPoint(point.id)}>{t.showOnMap}</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title={`${t.allPoints} (${others.length})`}>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {others.map(point => (
            <li key={point.id} className="flex items-center gap-3 py-2.5">
              <span className={`size-2.5 shrink-0 rounded-full ${point.status === 'approved' ? LEVEL_STYLE[topLevel(point.risk)] : 'bg-slate-300'}`} />
              <button className="min-w-0 flex-1 truncate text-left text-[15px] text-slate-900 dark:text-white" onClick={() => onOpenPoint(point.id)}>
                {point.name}
                {point.status === 'rejected' && <span className="ml-2 text-sm text-slate-400">{t.rejected}</span>}
              </button>
              <button className="rounded-xl px-2.5 py-1.5 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
                onClick={() => { if (confirm(t.confirmRemove)) void act(() => api.removePoint(point.id)) }}>{t.remove}</button>
            </li>
          ))}
        </ul>
      </Section>
    </Sheet>
  )
}
