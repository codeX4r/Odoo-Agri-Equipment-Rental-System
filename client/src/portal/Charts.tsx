import { motion } from 'motion/react'
import { useState } from 'react'
import { barIn, columnIn, rowIn } from '../motion'
import { formatRupees } from '../rates'

type Format = (value: number) => string
export type Slice = { label: string; value: number; color: string }

const RADIUS = 54
const AROUND = 2 * Math.PI * RADIUS
const GAP = 2

function Dot({ color }: { color: string }) {
  return <span aria-hidden className="inline-block size-3 shrink-0 rounded-full" style={{ background: color }} />
}

/** Parts of a whole. The list beside it has every value, and pointing at a part shows it in the middle. */
export function PieChart({ items, total: totalLabel, format = formatRupees }: { items: Slice[]; total: string; format?: Format }) {
  const [active, setActive] = useState<string | null>(null)
  const shown = items.filter(({ value }) => value > 0)
  const total = shown.reduce((sum, { value }) => sum + value, 0)
  const middle = shown.find(({ label }) => label === active) ?? { label: totalLabel, value: total }
  const percent = (value: number) => {
    const share = (value / total) * 100
    return share < 1 ? '<1%' : `${share > 99 && share < 100 ? 99 : Math.round(share)}%`
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4 pt-2">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 132 132" aria-hidden className="size-full -rotate-90">
          {shown.map(({ label, value, color }, index) => {
            const before = shown.slice(0, index).reduce((sum, item) => sum + item.value, 0)
            const gap = shown.length > 1 ? GAP : 0
            return (
              <motion.circle
                key={label}
                variants={rowIn}
                cx="66"
                cy="66"
                r={RADIUS}
                fill="none"
                stroke={color}
                strokeWidth={active === label ? 24 : 20}
                strokeDasharray={`${Math.max(1, (value / total) * AROUND - gap)} ${AROUND}`}
                strokeDashoffset={(-before / total) * AROUND}
                onPointerEnter={() => setActive(label)}
                onPointerLeave={() => setActive(null)}
                className="transition-[stroke-width]"
              />
            )
          })}
        </svg>
        <p aria-hidden className="pointer-events-none absolute inset-8 flex flex-col items-center justify-center text-center text-[0.7rem] leading-tight">
          <span className="text-muted">{middle.label}</span>
          <strong className="text-sm font-semibold">{format(middle.value)}</strong>
        </p>
      </div>
      <ul className="min-w-52 flex-1 text-sm">
        {shown.map(({ label, value, color }) => (
          <motion.li
            key={label}
            variants={rowIn}
            onPointerEnter={() => setActive(label)}
            onPointerLeave={() => setActive(null)}
            className="flex min-h-10 items-center gap-2.5 border-t border-ink/15 py-1 first:border-t-0"
          >
            <Dot color={color} />
            <span className="min-w-0 flex-1">{label}</span>
            <span className="font-semibold tabular-nums">{format(value)}</span>
            <span dir="ltr" className="w-9 text-right text-muted tabular-nums rtl:text-left">{percent(value)}</span>
          </motion.li>
        ))}
      </ul>
    </div>
  )
}

type Pair = { label: string; values: [first: number, second: number] }

/** Two amounts for each name on one scale, such as income and cost for each machine. */
export function PairBars({ items, names, colors }: { items: Pair[]; names: [string, string]; colors: [string, string] }) {
  const largest = Math.max(...items.flatMap(({ values }) => values))

  return (
    <>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-sm text-muted">
        {names.map((name, index) => (
          <li key={name} className="flex items-center gap-2">
            <Dot color={colors[index]} />
            {name}
          </li>
        ))}
      </ul>
      <ul className="mt-3 space-y-3 text-sm">
        {items.map(({ label, values }) => (
          <motion.li key={label} variants={rowIn} className="grid grid-cols-[4rem_1fr] items-center gap-3">
            <span className="font-medium">{label}</span>
            <div className="space-y-0.5">
              {values.map((value, index) => (
                <div key={names[index]} className="flex items-center gap-2">
                  <span className="sr-only">{names[index]}</span>
                  {/* The longest bar leaves room for its amount. */}
                  <motion.span variants={barIn} className="h-3 min-w-0.5 origin-left rounded-e-sm rtl:origin-right" style={{ width: `calc((100% - 6.5rem) * ${value / largest})`, background: colors[index] }} />
                  <span className="text-xs tabular-nums">{formatRupees(value)}</span>
                </div>
              ))}
            </div>
          </motion.li>
        ))}
      </ul>
    </>
  )
}

/** One count for each day. */
export function DayColumns({ days }: { days: { key: string; name: string; number: string; count: number }[] }) {
  const largest = Math.max(1, ...days.map(({ count }) => count))

  return (
    <ol className="grid grid-cols-7 gap-2 pt-2 text-center text-xs">
      {days.map(({ key, name, number, count }) => (
        <motion.li key={key} variants={rowIn}>
          <div className="flex h-32 flex-col items-center justify-end border-b border-ink/40">
            <span className="mb-1 text-sm font-semibold tabular-nums">{count}</span>
            <motion.span variants={columnIn} className="w-full max-w-10 origin-bottom rounded-t-sm bg-accent" style={{ height: `${(count / largest) * 80}%` }} />
          </div>
          <span className="mt-1.5 block truncate text-muted">{name}</span>
          <span className="font-medium">{number}</span>
        </motion.li>
      ))}
    </ol>
  )
}
