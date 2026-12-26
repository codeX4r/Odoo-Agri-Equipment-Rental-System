import type { ComponentType, ReactNode } from 'react'
import { Photo } from '../components/Photo'
import { StrawArt } from './art'
import { useStaff } from './staff'

/** One photo for each type, not of the machine itself. Credits are in public/photo-credits.html. */
const photos: Record<string, string> = { tractor: 'tractor-wide', rotavator: 'rotavator-wide', tool: 'sprayer-wide', harvester: 'harvest-day-wide', seed_drill: 'seed-drill-wide', battery_sprayer: 'sprayer-wide', water_pump: 'pump-wide' }
/** Types without a free photo have a drawing. */
const drawings: Record<string, ComponentType> = { straw_reaper: StrawArt }

/** Fills its frame, which must be `relative` and hide what sticks out. */
export function MachinePhoto({ kind }: { kind: string }) {
  if (photos[kind]) return <Photo name={photos[kind]} className="absolute inset-0 size-full transition-transform duration-500 group-hover:scale-105" />
  const Art = drawings[kind]
  return <span className="absolute inset-0 bg-sky p-[6%]">{Art && <Art />}</span>
}

/** A small picture with the code beside it, for the first column of a table. */
export function MachineName({ code, kind, note }: { code: string; kind: string; note?: ReactNode }) {
  return (
    <span className="group flex items-center gap-3">
      <span className="art-still relative h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-ink/20">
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
    <figure className="card group h-full overflow-hidden bg-white/55">
      <div className="relative aspect-[4/3] overflow-hidden">
        <MachinePhoto kind={kind} />
        {tag && <span className="absolute top-3 start-3 rounded-full border border-ink bg-amber px-2.5 py-1 text-xs font-semibold">{tag}</span>}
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
