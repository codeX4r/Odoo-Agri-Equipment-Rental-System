import { ArrowUpRight, Check, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { barIn, rowIn, stagger } from '../motion'
import { useStaff } from './staff'

export function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  const percent = total ? Math.round((done / total) * 100) : 0
  return (
    <div className="flex items-center gap-3 text-sm font-medium">
      <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-2 w-40 overflow-hidden rounded-full bg-sand">
        <motion.div variants={barIn} className="h-full origin-left rounded-full bg-leaf" style={{ width: `${percent}%` }} />
      </div>
      {percent}%
    </div>
  )
}

/** The small picture at the start of a row. */
export function IconBox({ icon: Icon, isNext = false }: { icon: LucideIcon; isNext?: boolean }) {
  return (
    <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-lg border border-ink/60 ${isNext ? 'bg-sky' : 'bg-sand'}`}>
      <Icon className="size-5" strokeWidth={1.6} />
    </span>
  )
}

export type Stop = { id: number; to: string; icon: LucideIcon; title: string; note: string; detail: string; done: boolean; status: ReactNode }

/** The day in order. An amber line joins the stops and finished ones get a tick. */
export function Timeline({ stops }: { stops: Stop[] }) {
  const { t } = useStaff()
  return (
    <ol>
      {stops.map(({ id, to, icon, title, note, detail, done, status }, index) => (
        <motion.li key={id} variants={rowIn} className="relative pb-5 last:pb-0">
          {index < stops.length - 1 && <span aria-hidden className="absolute top-11 bottom-0 left-[1.3125rem] w-0.5 bg-amber" />}
          <Link to={to} className="group flex gap-4 sm:gap-6">
            <span className="relative self-start">
              <IconBox icon={icon} isNext={!done} />
              {done && (
                <span className="absolute -bottom-2 left-1/2 grid size-5 -translate-x-1/2 place-items-center rounded-full border border-ink bg-amber">
                  <Check aria-label={t('Done', 'पूरा')} className="size-3" strokeWidth={2.5} />
                </span>
              )}
            </span>
            <span className="grid min-w-0 flex-1 items-center gap-x-6 gap-y-1 text-sm md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
              <span>
                <span className="block text-base font-semibold group-hover:underline">{title}</span>
                <span className="text-muted">{note}</span>
              </span>
              <span className="text-muted">{detail}</span>
              <span>{status}</span>
            </span>
          </Link>
        </motion.li>
      ))}
    </ol>
  )
}

/** A row that opens a page. */
export function SideLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <motion.li variants={rowIn}>
      <Link to={to} className="group flex min-h-12 items-center justify-between gap-3 rounded-lg border border-ink/20 bg-white px-4 py-2.5 text-sm transition-colors hover:border-ink">
        <span className="min-w-0 flex-1">{children}</span>
        <ArrowUpRight aria-hidden className="size-4 shrink-0 text-muted group-hover:text-ink" />
      </Link>
    </motion.li>
  )
}

export function SideList({ children }: { children: ReactNode }) {
  return (
    <motion.ul variants={stagger(0.03)} className="space-y-2">
      {children}
    </motion.ul>
  )
}
