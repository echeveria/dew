import { useState } from 'react'
import { CROPS } from '../../core/src/alerts.ts'
import { api, ApiError, type PointSummary, type User } from './api.ts'
import { errorText, useT } from './texts.ts'
import { Button, Sheet, SheetHeader } from './ui.tsx'
import { CROP_ICON } from './weather.ts'

/** The crosshair over the map while a place is picked. */
export function Crosshair({ onPick, onCancel }: { onPick(): void; onCancel(): void }) {
  const t = useT()
  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
        <div className="relative -mt-2 size-14">
          <span className="absolute top-1/2 left-0 h-0.5 w-full -translate-y-1/2 bg-teal-700 shadow-[0_0_0_2px_white]" />
          <span className="absolute top-0 left-1/2 h-full w-0.5 -translate-x-1/2 bg-teal-700 shadow-[0_0_0_2px_white]" />
          <span className="absolute inset-3 rounded-full border-[3px] border-teal-700 shadow-[0_0_0_2px_white]" />
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 z-20 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md rounded-3xl bg-white p-4 shadow-2xl dark:bg-slate-900">
          <p className="mb-3 text-center text-[15px] text-slate-600 dark:text-slate-300">{t.pickHint}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button kind="soft" onClick={onCancel}>{t.cancel}</Button>
            <Button onClick={onPick}>📍 {t.pickHere}</Button>
          </div>
        </div>
      </div>
    </>
  )
}

export function AddPointSheet({ place, user, onClose, onAdded, toast }: {
  place: { lat: number; lon: number }
  user: User
  onClose(): void
  onAdded(id: number): void
  toast(text: string): void
}) {
  const t = useT()
  return (
    <Sheet onClose={onClose} label={t.newPoint}>
      <SheetHeader title={t.newPoint} subtitle={`${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}`} onClose={onClose} closeLabel={t.close} />
      <PointForm submitLabel={user.admin ? t.save : t.send} toast={toast} onSave={async values => {
        const { point } = await api.addPoint({ ...values, lat: place.lat, lon: place.lon })
        toast(user.admin ? t.pointAdded : t.requestSent)
        onAdded(point.id)
      }} />
    </Sheet>
  )
}

/** Name, crops and note of a point that exists; whoever asked for it, or the admin. */
export function EditPointSheet({ point, onClose, onSaved, toast }: {
  point: PointSummary
  onClose(): void
  onSaved(): void
  toast(text: string): void
}) {
  const t = useT()
  return (
    <Sheet onClose={onClose} label={t.editPoint}>
      <SheetHeader title={t.editPoint} subtitle={point.name} onClose={onClose} closeLabel={t.close} />
      <PointForm initial={point} submitLabel={t.save} toast={toast} onSave={async values => {
        await api.editPoint(point.id, values)
        toast(t.saved)
        onSaved()
      }} />
    </Sheet>
  )
}

function PointForm({ initial, submitLabel, onSave, toast }: {
  initial?: Pick<PointSummary, 'name' | 'crops' | 'note'>
  submitLabel: string
  onSave(values: { name: string; crops: string[]; note: string }): Promise<void>
  toast(text: string): void
}) {
  const t = useT()
  const [name, setName] = useState(initial?.name ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [crops, setCrops] = useState<string[]>(initial?.crops ?? [])
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await onSave({ name, crops, note })
    } catch (problem) {
      toast(errorText(problem instanceof ApiError ? problem.code : 'default'))
    } finally {
      setBusy(false)
    }
  }

  const field = 'w-full rounded-2xl border border-slate-200 bg-white px-4 text-base outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white'
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{t.name}</span>
        <input required maxLength={60} value={name} onChange={event => setName(event.target.value)} placeholder={t.namePlaceholder} className={`h-12 ${field}`} />
      </label>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">{t.crops}</legend>
        <div className="flex flex-wrap gap-2">
          {CROPS.map(crop => {
            const on = crops.includes(crop)
            return (
              <button type="button" key={crop} aria-pressed={on}
                onClick={() => setCrops(on ? crops.filter(c => c !== crop) : [...crops, crop])}
                className={`h-10 rounded-full border px-3.5 text-[15px] transition ${on
                  ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>
                {CROP_ICON[crop]} {t.shared.crops[crop]}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-[13px] leading-snug text-slate-500">{t.cropsHint}</p>
      </fieldset>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{t.note}</span>
        <textarea maxLength={500} rows={3} value={note} onChange={event => setNote(event.target.value)} className={`py-3 ${field}`} />
      </label>
      <Button type="submit" disabled={busy || !name.trim()} className="w-full">{submitLabel}</Button>
    </form>
  )
}
