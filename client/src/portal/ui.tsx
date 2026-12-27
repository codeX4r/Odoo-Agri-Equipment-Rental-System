import { ArrowUpRight } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { DatePicker } from '../components/DatePicker'
import { fieldProps } from '../components/fieldProps'
import { BodyText, Heading } from '../components/Words'
import { barIn, panelIn, panelStagger, rowIn, stagger } from '../motion'
import { formatRupees } from '../rates'
import { downloadCsv } from './csv'
import { statusColors } from './labels'
import { todayInIndia } from './live'
import { artOf } from './pageArt'
import { useStaff } from './staff'

type PanelProps = { children: ReactNode; className?: string; index?: number }

/** A work card. It rises when the page opens, then reveals the parts that use `rowIn`. */
export function Panel({ children, className = 'bg-white/55 p-4 sm:p-5', index = 0 }: PanelProps) {
  return (
    <motion.section className={`card min-w-0 ${className}`} variants={panelIn} custom={index * panelStagger} initial="hidden" animate="shown">
      {children}
    </motion.section>
  )
}

const textStyle = 'inline-flex min-h-11 cursor-pointer items-center font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent'

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className={textStyle}>
      {children}
    </Link>
  )
}

export function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={textStyle}>
      {children}
    </button>
  )
}

const buttonColors = { main: 'border-ink bg-orange shadow-hard active:translate-x-0.5 active:translate-y-[3px] active:shadow-none', plain: 'border-ink/60 bg-white hover:border-ink hover:bg-sand/50', danger: 'border-error bg-white text-error hover:bg-error/5' }
const buttonStyle = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border px-5 text-sm font-semibold transition'

type ButtonProps = { children: ReactNode; onClick?: () => void; look?: keyof typeof buttonColors; disabled?: boolean }

/** Without `onClick` it submits the form around it. */
export function Button({ children, onClick, look = 'main', disabled }: ButtonProps) {
  return (
    <button
      type={onClick ? 'button' : 'submit'}
      onClick={onClick}
      disabled={disabled}
      className={`${buttonStyle} disabled:cursor-not-allowed disabled:opacity-50 ${buttonColors[look]}`}
    >
      {children}
    </button>
  )
}

/** A link that looks like a button. */
export function ButtonLink({ to, children, look = 'main' }: { to: string; children: ReactNode; look?: 'main' | 'plain' }) {
  return (
    <Link to={to} className={`${buttonStyle} max-w-full shrink-0 ${buttonColors[look]}`}>
      {children}
      <ArrowUpRight aria-hidden className="size-4" />
    </Link>
  )
}

export function PanelTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <motion.div variants={rowIn} className="-mt-1.5 mb-2 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
      <h2 className="text-lg font-semibold">{children}</h2>
      {action}
    </motion.div>
  )
}

/** The top of a page. The small moving drawing beside the title follows from the address. */
export function PageHead({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  const [Art, tile] = artOf(useLocation().pathname) ?? []

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 items-center gap-4">
        {Art && (
          <div className={`relative h-18 w-24 shrink-0 overflow-hidden rounded-card border border-ink/25 pt-2 max-sm:hidden print:hidden ${tile}`}>
            <Art />
          </div>
        )}
        <div className="min-w-0">
          <Heading as="h1" lines={[title]} className="text-2xl sm:text-3xl" />
          <BodyText delay={0.05} className="mt-1">
            {body}
          </BodyText>
        </div>
      </div>
      <motion.div variants={stagger(panelStagger, 0.1)} initial="hidden" animate="shown" className="flex flex-wrap gap-3 print:hidden">
        {children}
      </motion.div>
    </div>
  )
}

export function Status({ value }: { value: string }) {
  const { label } = useStaff()
  return (
    <Chip color={statusColors[value]}>{label(value)}</Chip>
  )
}

/** A small white label. The dot repeats its meaning in colour. */
export function Chip({ color = 'bg-muted', children }: { color?: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-white px-2.5 py-1 text-xs font-semibold whitespace-nowrap">
      <span aria-hidden className={`size-2 rounded-full ${color}`} />
      {children}
    </span>
  )
}

type Figure = { label: string; value: ReactNode; note?: string; to?: string; color?: string; art?: ReactNode }

const figureColumns: Record<number, string> = { 3: 'sm:grid-cols-3', 4: 'md:grid-cols-4', 5: 'md:grid-cols-5' }

export function Figures({ items }: { items: Figure[] }) {
  return (
    <div className={`grid grid-cols-2 gap-3 ${figureColumns[items.length]}`}>
      {items.map(({ label, value, note, to, color = 'bg-white/55', art }, index) => {
        const parts = (
          <>
            <motion.span variants={rowIn} className="block text-sm font-medium">
              {label}
            </motion.span>
            <motion.span variants={rowIn} className="my-1 block text-2xl font-semibold tracking-tight 2xl:text-3xl">
              {value}
            </motion.span>
            <motion.span variants={rowIn} className="block text-sm text-ink/75">
              {note}
            </motion.span>
          </>
        )
        const isAlone = items.length % 2 === 1 && index === items.length - 1

        return (
          <Panel key={label} index={index} className={`${color} ${isAlone ? 'max-sm:col-span-2 sm:max-md:col-span-1' : ''}`}>
            {to ? (
              <Link to={to} className="block h-full rounded-card p-4 transition-colors hover:bg-ink/4">
                {parts}
              </Link>
            ) : (
              <div className={`relative overflow-hidden rounded-card p-4 ${art ? (items.length > 3 ? 'lg:min-h-44' : 'min-h-28') : ''}`}>
                {parts}
                {art && <div className="absolute right-0 bottom-0 h-24 w-32 max-lg:hidden">{art}</div>}
              </div>
            )}
          </Panel>
        )
      })}
    </div>
  )
}

type TabsProps<Value extends string> = { label?: string; value: Value; options: { value: Value; label: string; count?: number }[]; onChange: (value: Value) => void }

export function Tabs<Value extends string>({ label, value, options, onChange }: TabsProps<Value>) {
  const pill = useId()

  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2 print:hidden">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className="relative isolate min-h-11 cursor-pointer rounded-full border border-ink/30 bg-white px-4 text-sm font-semibold transition-colors hover:border-ink aria-pressed:border-ink"
        >
          {value === option.value && <motion.span aria-hidden layoutId={pill} transition={{ type: 'spring', duration: 0.5, bounce: 0.25 }} className="absolute inset-0 -z-10 rounded-full bg-amber" />}
          {option.label}
          {option.count !== undefined && ` (${option.count})`}
        </button>
      ))}
    </div>
  )
}

export function Facts({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="text-sm">
      {items.map(([label, value]) => (
        <motion.div key={label} variants={rowIn} className="flex min-h-11 items-center justify-between gap-4 border-t border-ink/15 py-1">
          <dt className="text-muted">{label}</dt>
          <dd className="text-end font-medium">{value}</dd>
        </motion.div>
      ))}
    </dl>
  )
}

export function Bars({ items, format = formatRupees }: { items: { label: string; value: number }[]; format?: (value: number) => string }) {
  const largest = Math.max(...items.map((item) => item.value))

  return (
    <ul className="space-y-3 pt-2 text-sm">
      {items.map(({ label, value }) => (
        <motion.li key={label} variants={rowIn} className="grid grid-cols-[6rem_1fr_auto] items-center gap-3">
          <span>{label}</span>
          <motion.span variants={barIn} className="h-3 origin-left rounded-full bg-orange" style={{ width: `${(value / largest) * 100}%` }} />
          <span className="text-end font-semibold tabular-nums">{format(value)}</span>
        </motion.li>
      ))}
    </ul>
  )
}

export function Steps({ items }: { items: { label: string; note?: string; done: boolean }[] }) {
  return (
    <ol className="grid gap-3 text-sm sm:auto-cols-fr sm:grid-flow-col">
      {items.map(({ label, note, done }) => (
        <motion.li key={label} variants={rowIn} className={`border-t-4 pt-2 ${done ? 'border-leaf' : 'border-ink/20 text-muted'}`}>
          <span className="block font-semibold">
            {done && '✓ '}
            {label}
          </span>
          {note}
        </motion.li>
      ))}
    </ol>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-ink/25 bg-sky px-4 py-3 text-sm font-medium">{children}</p>
}

type InputProps = {
  name: string
  label: string
  hint?: string
  type?: string
  options?: { value: string; label: string }[]
  value?: string
  defaultValue?: string | number
  optional?: boolean
  min?: string | number
  max?: string | number
  step?: string | number
  minLength?: number
  maxLength?: number
  autoComplete?: string
  onChange?: (value: string) => void
}

/** A labelled input, a calendar for `type="date"`, or a list when it has `options`. The browser checks required values and limits. */
export function Input({ label, hint, options, optional, onChange, type = 'text', ...props }: InputProps) {
  const id = useId()
  const { language } = useStaff()
  const [day, setDay] = useState(String(props.defaultValue ?? ''))
  const shared = {
    ...fieldProps(id),
    ...props,
    required: !optional,
    onChange: onChange && ((event: { target: { value: string } }) => onChange(event.target.value)),
  }

  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {options ? (
        <select {...shared}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : type === 'date' ? (
        <DatePicker
          id={id}
          name={props.name}
          language={language}
          value={props.value ?? day}
          onChange={onChange ?? setDay}
          today={todayInIndia()}
          min={props.min as string}
          max={props.max as string}
          required={!optional}
        />
      ) : (
        <input {...shared} type={type} step={props.step ?? (type === 'number' ? 'any' : undefined)} />
      )}
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  )
}

type FormProps = { busy?: boolean; children: ReactNode; submit: string; look?: ButtonProps['look']; onSubmit: (values: Record<string, string>) => void; onCancel?: () => void }

export function StaffForm({ children, submit, look, busy, onSubmit, onCancel }: FormProps) {
  const { t } = useStaff()

  return (
    <form
      className="@container"
      onSubmit={(event) => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)
        onSubmit(Object.fromEntries([...values].map(([name, value]) => [name, String(value).trim()])))
      }}
    >
      <div className="grid gap-4 @md:grid-cols-2">{children}</div>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button look={look} disabled={busy}>
          {submit}
        </Button>
        {onCancel && (
          <Button look="plain" onClick={onCancel}>
            {t('Cancel', 'रहने दें')}
          </Button>
        )}
      </div>
    </form>
  )
}

/** The Hindi text for a farmer. WhatsApp opens the chat with their number, and the sender presses send. */
export function FarmerMessage({ text, phone }: { text: string; phone: string }) {
  const { t } = useStaff()
  const [copied, setCopied] = useState(false)

  return (
    <motion.div variants={rowIn}>
      <p lang="hi" className="rounded-lg border border-leaf bg-white p-4 leading-relaxed whitespace-pre-line">
        {text}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 text-sm print:hidden">
        <a href={`https://wa.me/91${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={textStyle}>
          {t('Share on WhatsApp', 'WhatsApp पर भेजें')}
        </a>
        <TextButton onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>
          {copied ? t('Copied', 'कॉपी हो गया') : t('Copy', 'कॉपी करें')}
        </TextButton>
      </div>
    </motion.div>
  )
}

/** Search answered by the server. It waits until the typing stops. */
export function SearchBox({ label, onSearch }: { label: string; onSearch: (text: string) => void }) {
  const [typed, setTyped] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => onSearch(typed.trim()), 300)
    return () => clearTimeout(timer)
  }, [typed, onSearch])

  return (
    <input
      type="search"
      aria-label={label}
      placeholder={label}
      value={typed}
      maxLength={100}
      onChange={(event) => setTyped(event.target.value)}
      className="mb-4 min-h-11 w-full rounded-lg border border-ink/60 bg-white px-3 text-base transition-colors hover:border-ink placeholder:text-muted sm:w-72"
    />
  )
}

export type Column<Row> = {
  label: string
  value: (row: Row) => string | number
  /** What to show when it differs from `value`, which is used for search and export. */
  show?: (row: Row) => ReactNode
  look?: 'money' | 'status'
  right?: boolean
  wrap?: boolean
}

function Cell<Row>({ column, row }: { column: Column<Row>; row: Row }) {
  const value = column.value(row)
  if (column.show) return column.show(row)
  if (column.look === 'money') return formatRupees(Number(value))
  if (column.look === 'status') return <Status value={String(value)} />
  return value
}

type TableProps<Row> = {
  rows: Row[]
  columns: Column<Row>[]
  rowKey: (row: Row) => string | number
  actions?: (row: Row) => ReactNode
  highlight?: (row: Row) => boolean
  search?: string
  /** Columns that get a list for filtering. */
  filters?: string[]
  exportName?: string
}

/** A table with optional search, filters and CSV export. Below 1024px each row becomes a small block. */
export function DataTable<Row>({ rows, columns, rowKey, actions, highlight, search, filters = [], exportName }: TableProps<Row>) {
  const { t, label } = useStaff()
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const filterColumns = columns.filter((column) => filters.includes(column.label))
  const visible = rows.filter(
    (row) =>
      columns.some((column) => String(column.value(row)).toLowerCase().includes(query.trim().toLowerCase())) &&
      filterColumns.every((column) => !chosen[column.label] || String(column.value(row)) === chosen[column.label]),
  )
  const isRight = (column: Column<Row>) => column.right || column.look === 'money'
  const hasTools = search || filterColumns.length > 0 || exportName

  return (
    <>
      {hasTools && (
        <motion.div variants={rowIn} className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
          {search && (
            <input
              type="search"
              aria-label={search}
              placeholder={search}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="min-h-11 w-full rounded-lg border border-ink/60 bg-white px-3 text-base transition-colors hover:border-ink placeholder:text-muted sm:w-64"
            />
          )}
          {filterColumns.map((column) => (
            <select
              key={column.label}
              aria-label={column.label}
              value={chosen[column.label] ?? ''}
              onChange={(event) => setChosen({ ...chosen, [column.label]: event.target.value })}
              className="min-h-11 rounded-lg border border-ink/60 bg-white ps-3 pe-3 text-sm font-medium transition-colors hover:border-ink"
            >
              <option value="">
                {column.label}: {t('all', 'सभी')}
              </option>
              {[...new Set(rows.map((row) => String(column.value(row))))].sort().map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </select>
          ))}
          {exportName && (
            <Button look="plain" onClick={() => downloadCsv(exportName, columns, visible)}>
              {t('Export CSV', 'CSV निकालें')}
            </Button>
          )}
        </motion.div>
      )}

      <div className={visible.length ? 'overflow-x-auto overflow-y-hidden' : 'hidden'}>
        <table role="table" className="w-full text-start text-sm max-lg:block">
          <thead role="rowgroup" className="text-muted max-lg:sr-only">
            <tr role="row">
              <th role="columnheader" className="w-14 py-2 pe-4 text-start align-bottom font-medium whitespace-nowrap max-lg:hidden">
                {t('S.No.', 'क्र.सं.')}
              </th>
              {columns.map((column) => (
                <th key={column.label} role="columnheader" className={`py-2 pe-4 align-bottom font-medium ${isRight(column) ? 'text-end' : 'text-start'}`}>
                  {column.label}
                </th>
              ))}
              {actions && (
                <th role="columnheader" className="py-2 text-start font-medium print:hidden">
                  {t('Action', 'काम')}
                </th>
              )}
            </tr>
          </thead>
          <tbody role="rowgroup" className="max-lg:block">
            {visible.map((row, place) => (
              <motion.tr
                key={rowKey(row)}
                role="row"
                variants={rowIn}
                className={`border-t border-ink/15 max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-4 max-lg:gap-y-2 max-lg:py-3 ${highlight?.(row) ? 'bg-amber/35 max-lg:px-2' : ''}`}
              >
                <td role="cell" className="text-muted tabular-nums max-lg:col-span-2 max-lg:text-xs lg:py-3 lg:pe-4">
                  <span className="lg:hidden">{t('S.No.', 'क्र.सं.')} </span>
                  {place + 1}
                </td>
                {columns.map((column, index) => (
                  <td
                    key={column.label}
                    role="cell"
                    className={`lg:py-3 lg:pe-4 ${index === 0 ? 'font-semibold max-lg:col-span-2' : ''} ${column.wrap ? 'max-lg:col-span-2 lg:min-w-36' : 'max-lg:min-w-0 max-lg:wrap-anywhere lg:whitespace-nowrap'} ${isRight(column) ? 'tabular-nums lg:text-end' : ''}`}
                  >
                    {index > 0 && <span className="block text-xs text-muted lg:hidden">{column.label}</span>}
                    <Cell column={column} row={row} />
                  </td>
                ))}
                {actions && (
                  <td role="cell" className="print:hidden max-lg:col-span-2">
                    <span className="flex flex-wrap gap-x-4">{actions(row)}</span>
                  </td>
                )}
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
      {visible.length === 0 && <p className="rounded-lg bg-cream/70 px-4 py-6 text-center text-sm text-muted">{t('Nothing to show here.', 'यहाँ दिखाने के लिए कुछ नहीं है।')}</p>}
    </>
  )
}
