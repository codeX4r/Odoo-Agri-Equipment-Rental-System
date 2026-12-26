import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef, useState } from 'react'
import { DayPicker, type ChevronProps } from 'react-day-picker'
import { enIN, hi } from 'react-day-picker/locale'
import { localesOf, translate, type Language } from '../languages'
import { rollIn } from '../motion'
import { fieldProps } from './fieldProps'

/* Dates are YYYY-MM-DD. The calendar works with local midnight, so a time zone never moves the day. */
const toDate = (day: string) => new Date(`${day}T00:00:00`)
const toDay = (date: Date) => date.toLocaleDateString('en-CA')

const calendarWidth = 312
const calendarHeight = 420

/** Below the field, or above it when only that side has room. Never off the side of the screen. */
function placeBeside(field: HTMLElement) {
  const { left, top, bottom } = field.getBoundingClientRect()
  const page = document.documentElement
  const opensUp = page.clientHeight - bottom < calendarHeight && top > calendarHeight

  return {
    left: Math.max(8, Math.min(left, page.clientWidth - calendarWidth - 8)) + scrollX,
    top: scrollY + (opensUp ? top - 6 : bottom + 6),
    translate: opensUp ? '0 -100%' : undefined,
  }
}

const icons = { left: ChevronLeft, right: ChevronRight, down: ChevronDown, up: ChevronDown }
const CalendarIcon = ({ orientation = 'down' }: ChevronProps) => {
  const Icon = icons[orientation]
  return <Icon aria-hidden className="size-4" />
}

const navButton = 'grid size-10 cursor-pointer place-items-center rounded-lg hover:bg-sand aria-disabled:pointer-events-none aria-disabled:opacity-30'
const classNames = {
  months: 'relative',
  nav: 'absolute inset-x-0 top-0 flex justify-between',
  button_previous: navButton,
  button_next: navButton,
  month_caption: 'mx-10 flex h-10 items-center justify-center',
  dropdowns: 'flex gap-1.5',
  dropdown_root: 'relative rounded-lg border border-ink/30 hover:border-ink focus-within:outline-3 focus-within:outline-leaf',
  dropdown: 'absolute inset-0 w-full cursor-pointer opacity-0',
  caption_label: 'flex h-9 items-center gap-1 pe-2 ps-3 text-sm font-semibold',
  month_grid: 'mt-2 w-full',
  weekdays: 'flex',
  weekday: 'flex-1 py-1.5 text-xs font-medium text-muted',
  week: 'calendar-week flex',
  day: 'group flex-1 p-0.5',
  day_button:
    'grid h-9 w-full cursor-pointer place-items-center rounded-lg border border-transparent text-sm tabular-nums transition-[background-color,scale] hover:bg-sand active:scale-90 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent group-data-today:border-ink/40 group-aria-selected:border-ink group-aria-selected:bg-amber group-aria-selected:font-semibold',
  outside: 'text-muted/60',
}

export type DatePickerProps = {
  id: string
  name: string
  language: Language
  /** YYYY-MM-DD, or '' for none yet. */
  value: string
  onChange: (day: string) => void
  /** Today as YYYY-MM-DD. */
  today: string
  min?: string
  max?: string
  required?: boolean
  error?: string
}

/** A date field that opens a calendar. The date stays in a real input, so forms read and require it as usual. */
export function DatePicker({ id, name, language, value, onChange, today, min, max, required, error }: DatePickerProps) {
  const t = (english: string, hindi: string) => (language === 'hi' ? hindi : translate(language, english))
  const popoverId = useId()
  const fieldRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<ReturnType<typeof placeBeside>>()
  const [openings, setOpenings] = useState(0) // a new key each time, so the calendar starts at the chosen month
  const [isMissing, setIsMissing] = useState(false)
  const [previous, setPrevious] = useState(value)
  const [isLater, setIsLater] = useState(true)
  if (value !== previous) {
    setPrevious(value)
    setIsLater(value > previous)
  }

  const show = (day: string, options: Intl.DateTimeFormatOptions) => toDate(day).toLocaleDateString(localesOf(language), options)
  const isAllowed = (day: string) => (!min || day >= min) && (!max || day <= max)
  const thisYear = Number(today.slice(0, 4))
  const tomorrow = toDate(today)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const shortcuts = [
    { day: today, label: t('Today', 'आज') },
    { day: toDay(tomorrow), label: t('Tomorrow', 'कल') },
  ].filter(({ day }) => isAllowed(day))

  function choose(day: string) {
    onChange(day)
    setIsMissing(false)
    popoverRef.current?.hidePopover()
  }

  return (
    <div className="relative">
      <input
        type="date"
        name={name}
        value={value}
        required={required}
        min={min}
        max={max}
        tabIndex={-1}
        aria-hidden
        onChange={() => {}}
        onInvalid={(event) => {
          event.preventDefault()
          setIsMissing(true)
          fieldRef.current?.focus()
        }}
        className="pointer-events-none absolute inset-0 opacity-0"
      />
      <button
        {...fieldProps(id, error)}
        ref={fieldRef}
        type="button"
        name={undefined}
        popoverTarget={popoverId}
        aria-haspopup="dialog"
        className={`${fieldProps(id).className} group relative flex cursor-pointer items-center gap-3 text-start hover:bg-sand/40`}
      >
        <CalendarDays aria-hidden className="size-5 shrink-0 text-accent" />
        <span className="grid min-w-0 flex-1">
          <AnimatePresence custom={isLater} initial={false}>
            <motion.span key={value} custom={isLater} variants={rollIn} initial="entering" animate="resting" exit="leaving" className={`truncate [grid-area:1/1] ${value ? '' : 'text-muted'}`}>
              {value ? show(value, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : t('Choose a date', 'तारीख़ चुनें')}
            </motion.span>
          </AnimatePresence>
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
      </button>
      {isMissing && !value && (
        <p role="alert" className="mt-1.5 text-sm font-semibold text-error">
          {t('Choose a date.', 'तारीख़ चुनें।')}
        </p>
      )}

      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        role="dialog"
        aria-label={t('Choose a date', 'तारीख़ चुनें')}
        style={{ ...place, width: calendarWidth }}
        onBeforeToggle={({ newState }) => {
          if (newState !== 'open') return
          setPlace(placeBeside(fieldRef.current!))
          setOpenings((count) => count + 1)
        }}
        onToggle={({ newState }) => {
          if (newState === 'open') popoverRef.current?.querySelector<HTMLElement>('td [tabindex="0"]')?.focus({ preventScroll: true })
        }}
        className="calendar absolute inset-auto m-0 rounded-card border border-ink bg-white p-3 text-ink"
      >
        {openings > 0 && (
          <DayPicker
            key={openings}
            mode="single"
            captionLayout="dropdown"
            showOutsideDays
            weekStartsOn={1}
            locale={language === 'hi' ? hi : enIN}
            today={toDate(today)}
            selected={value ? toDate(value) : undefined}
            defaultMonth={toDate(value || (isAllowed(today) ? today : (min ?? max!)))}
            startMonth={min ? toDate(min) : new Date(thisYear - 5, 0)}
            endMonth={max ? toDate(max) : new Date(thisYear + 3, 11)}
            disabled={(date) => !isAllowed(toDay(date))}
            // Pressing the chosen day again gives undefined. It then stays chosen.
            onSelect={(date) => choose(date ? toDay(date) : value)}
            formatters={{
              formatMonthDropdown: (month) => show(toDay(month), { month: 'short' }),
              formatWeekdayName: (day) => show(toDay(day), { weekday: 'short' }),
            }}
            components={{ Chevron: CalendarIcon }}
            classNames={classNames}
          />
        )}
        {(shortcuts.length > 0 || (!required && value)) && (
          <div className="mt-2 flex gap-2 border-t border-ink/15 pt-2 text-sm font-semibold">
            {shortcuts.map(({ day, label }) => (
              <button key={day} type="button" onClick={() => choose(day)} className="min-h-10 flex-1 cursor-pointer rounded-lg bg-sand px-3 hover:bg-amber">
                {label}
              </button>
            ))}
            {!required && value && (
              <button type="button" onClick={() => choose('')} className="min-h-10 flex-1 cursor-pointer rounded-lg px-3 text-error hover:bg-sand">
                {t('Clear', 'हटाएँ')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
