import type { ComponentType, ReactNode } from 'react'
import { PumpArt, SprayerArt, StrawArt } from './art'
import { useStaff } from './staff'

/** One photo for each type, not of the machine itself. Credits are in public/photo-credits.html. */
const photos: Record<string, string> = { tractor: 'tractor', harvester: 'harvest-day', seed_drill: 'seed-drill' }
/** Types without a free photo have a drawing. */
const drawings: Record<string, ComponentType> = { straw_reaper: StrawArt, battery_sprayer: SprayerArt, water_pump: PumpArt }

/** Fills its frame, which must be `relative` and hide what sticks out. */
export function MachinePhoto({ kind }: { kind: string }) {
  if (photos[kind]) return <img src={`/photos/${photos[kind]}.webp`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-105" />
  const Art = drawings[kind]
  return <span className="absolute inset-0 bg-sky p-[6%]">{Art && <Art />}</span>
}

/** A small picture with the code beside it, for the first column of a table. */
export function MachineName({ code, kind, note }: { code: string; kind: string; note?: ReactNode }) {
  return (
    <span className="group flex items-center gap-3">
      <span className="art-still relative h-12 w-16 shrink-0 overflow-hidden border border-ink/15">
        <MachinePhoto kind={kind} />
      </span>
      <span>
        {code}
        {note && <span className="block font-normal text-muted">{note}</span>}
      </span>
    </span>
  )
}

/** A large picture card with a figure under it. */
export function PhotoCard({ kind, title, value, note, tag }: { kind: string; title: string; value: ReactNode; note?: ReactNode; tag?: string }) {
  const { label } = useStaff()
  return (
    <figure className="group h-full bg-sand">
      <div className="relative aspect-[4/3] overflow-hidden">
        <MachinePhoto kind={kind} />
        {tag && <span className="absolute top-3 left-3 -rotate-3 bg-amber px-2.5 py-1 text-xs font-semibold shadow-[2px_2px_0_var(--color-ink)]">{tag}</span>}
      </div>
      <figcaption className="p-4 text-sm">
        <span className="flex items-baseline justify-between gap-3">
          <strong className="text-base font-semibold">{title}</strong>
          {title !== label(kind) && <span className="text-muted">{label(kind)}</span>}
        </span>
        <span className="mt-1 block text-2xl font-medium tracking-tight tabular-nums">{value}</span>
        {note && <span className="text-muted">{note}</span>}
      </figcaption>
    </figure>
  )
}
