import { ArrowUpRight, Check, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { BodyText, Heading } from '../components/Words'
import { barIn, panelIn, panelStagger, rowIn, stagger } from '../motion'
import { useStaff } from './staff'

const cardColors = { cream: 'bg-cream', amber: 'bg-amber', violet: 'bg-accent text-white' }
export type HeroCard = { label: string; value: string | number; note?: string; to: string; color: keyof typeof cardColors; art: ReactNode }

type HeroProps = { greeting: string; lines: string[]; /** The figure at the start of the first line. A tractor draws a box around it. */ boxed?: string; body: string; /** What the figures cover, such as the period. */ controls?: ReactNode; actions: ReactNode; cards: HeroCard[] }

/** The top of a dashboard: one sentence about today and three figures that open their page. */
export function Hero({ greeting, lines, boxed, body, controls, actions, cards }: HeroProps) {
  return (
    <section className="relative bg-sand">
      <svg aria-hidden viewBox="0 0 1000 120" preserveAspectRatio="none" fill="none" className="pointer-events-none absolute inset-x-0 bottom-full -z-10 h-28 w-full stroke-amber stroke-[1.5] max-xl:hidden print:hidden">
        <path vectorEffect="non-scaling-stroke" d="M430 120Q520 60 560-40" />
        <path vectorEffect="non-scaling-stroke" d="M455 120Q545 60 585-40" />
        <path vectorEffect="non-scaling-stroke" d="M480 120Q570 60 610-40" />
      </svg>
      <div className="grid gap-8 p-5 sm:p-7 xl:grid-cols-[minmax(0,1fr)_minmax(0,36rem)] xl:pr-0">
        <div className="flex flex-col items-start">
          {controls && <div className="mb-5">{controls}</div>}
          <p className="text-lg font-medium">{greeting}</p>
          <Heading as="h1" lines={lines} boxed={boxed} className="mt-4 text-4xl sm:text-5xl xl:text-4xl min-[88rem]:text-5xl" />
          <BodyText delay={0.05} className="mt-4 max-w-md">
            {body}
          </BodyText>
          <div className="mt-auto flex flex-wrap gap-3 pt-6 print:hidden">{actions}</div>
        </div>
        <ul className="grid gap-3 sm:grid-cols-3 xl:-mr-4">
          {cards.map(({ label, value, note, to, color, art }, index) => (
            <motion.li key={label} variants={panelIn} custom={index * panelStagger} initial="hidden" animate="shown">
              <Link to={to} className={`group relative flex h-full min-h-32 flex-col overflow-hidden p-4 sm:min-h-72 ${cardColors[color]}`}>
                <span className="flex items-start justify-between gap-2 text-sm font-semibold">
                  {label}
                  <ArrowUpRight aria-hidden className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
                <span className="mt-2 text-3xl font-medium tracking-tight tabular-nums">{value}</span>
                {note && <span className="text-sm max-sm:max-w-40">{note}</span>}
                <span aria-hidden className="absolute right-0 bottom-0 h-24 w-32 sm:h-auto sm:w-full">
                  {art}
                </span>
              </Link>
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** Two columns split by thin lines that run to the edges of the page. */
export function Board({ children, side }: { children: ReactNode; side: ReactNode }) {
  return (
    <div className="-mx-4 mt-8 border-t border-ink/12 sm:-mx-6 lg:-mx-8 xl:grid xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 divide-y divide-ink/12">{children}</div>
      <div className="min-w-0 divide-y divide-ink/12 border-ink/12 max-xl:border-t xl:border-l">{side}</div>
    </div>
  )
}

type BoardSectionProps = { title: string; note?: string; action?: ReactNode; children: ReactNode; index?: number }

export function BoardSection({ title, note, action, children, index = 0 }: BoardSectionProps) {
  return (
    <motion.section variants={panelIn} custom={index * panelStagger} initial="hidden" animate="shown" className="px-4 py-7 sm:px-6 lg:px-8">
      <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div>
          {note && <p className="text-sm text-muted">{note}</p>}
          <h2 className="text-xl font-medium tracking-tight">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </motion.section>
  )
}

export function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  const percent = total ? Math.round((done / total) * 100) : 0
  return (
    <div className="flex items-center gap-3 text-sm font-medium">
      <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-2 w-40 overflow-hidden rounded-full bg-sand">
        <motion.div variants={barIn} className="h-full origin-left rounded-full bg-accent" style={{ width: `${percent}%` }} />
      </div>
      {percent}%
    </div>
  )
}

/** The square picture at the start of a row. */
export function IconBox({ icon: Icon, dark = false }: { icon: LucideIcon; dark?: boolean }) {
  return (
    <span aria-hidden className={`grid size-11 shrink-0 place-items-center border border-ink ${dark ? 'bg-ink text-cream' : 'bg-sand'}`}>
      <Icon className="size-5" strokeWidth={1.6} />
    </span>
  )
}

export type Stop = { id: number; to: string; icon: LucideIcon; title: string; note: string; detail: string; done: boolean; status: ReactNode }

/** The day in order. A yellow line joins the stops and finished ones get a tick. */
export function Timeline({ stops }: { stops: Stop[] }) {
  const { t } = useStaff()
  return (
    <ol>
      {stops.map(({ id, to, icon, title, note, detail, done, status }, index) => (
        <motion.li key={id} variants={rowIn} className="relative pb-5 last:pb-0">
          {index < stops.length - 1 && <span aria-hidden className="absolute top-11 bottom-0 left-[1.3125rem] w-0.5 bg-amber" />}
          <Link to={to} className="group flex gap-4 sm:gap-6">
            <span className="relative self-start">
              <IconBox icon={icon} dark={!done} />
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

/** A sand block that opens a page. */
export function SideLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <motion.li variants={rowIn}>
      <Link to={to} className="group flex min-h-12 items-center justify-between gap-3 bg-sand px-4 py-2.5 text-sm hover:bg-sand/60">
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
