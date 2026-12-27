import { Minus, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatMoney } from '../../rates'
import { useDates } from '../live'
import { services, type Service } from '../manager/office'
import { MachinePhoto } from '../MachinePhoto'
import { machinesOf, operatorOf, quantityText, type Basis, type Booking } from '../operator/work'
import { useStaff } from '../staff'
import { Button } from '../ui'
import { MAX_TOGETHER } from './machineNames'

/** The office books for a farmer on the phone. `body` goes with the booking, and the request keeps its place in the queue. */
export type OfficeBooking = { farmerId: number; requestId?: number; firstDay?: string; body: { crop: string; follow_up_id?: number } }

/** What the server says a booking costs. `rate` already has the discount. */
type Price = { basis: Basis; rate: string; full_rate: string; discount_percent: number; estimate: string }
/** The price of each kind of machine, and of all together. */
export type Quote = { basis: Basis; estimate: string; lines: (Price & { service: Service; count: number })[] }

function RateText({ price }: { price: Price }) {
  const { t, label } = useStaff()
  const rate = (
    <>
      <bdi>{formatMoney(price.rate)}</bdi> / {label(price.basis)}
    </>
  )
  if (!price.discount_percent) return rate
  return (
    <>
      <bdi>
        <s className="font-normal text-muted">{formatMoney(price.full_rate)}</s>
      </bdi> {rate} ({t(`${price.discount_percent}% off`, `${price.discount_percent}% छूट`)})
    </>
  )
}

/** "₹1,000 / hour", with the name of each machine when there is more than one kind. */
export function Rates({ quote: { lines } }: { quote: Quote }) {
  const { label } = useStaff()
  return lines.map((line, index) => (
    <span key={line.service}>
      {index > 0 && ' · '}
      {lines.length > 1 && `${label(line.service)} `}
      <RateText price={line} />
    </span>
  ))
}

const stepper = 'grid size-9 cursor-pointer place-items-center rounded-full border border-ink/40 bg-white hover:border-ink disabled:cursor-not-allowed disabled:opacity-40'

/**
 * The machines as posters. A tap adds or removes one, and a chosen one shows how many. Tools are asked for alone.
 * On a phone the posters are swiped sideways.
 */
export function Posters({ value, onChange, withTool = true }: { value: string[]; onChange: (machines: string[]) => void; withTool?: boolean }) {
  const { t, label } = useStaff()

  function toggle(machine: string) {
    const others = value.filter((other) => other !== machine && other !== 'tool')
    if (machine === 'tool' || (others.length === 0 && value.includes(machine))) return onChange([machine])
    if (value.includes(machine)) return onChange(others)
    if (others.length < MAX_TOGETHER) onChange([...others, machine])
  }
  function removeOne(machine: string) {
    const last = value.lastIndexOf(machine)
    onChange(value.filter((_, index) => index !== last))
  }

  return (
    <div role="group" aria-label={t('What do you need?', 'क्या चाहिए?')} className={`-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-2 sm:mx-0 sm:grid sm:scroll-px-0 sm:grid-cols-3 sm:px-0 ${withTool ? 'xl:grid-cols-6' : 'xl:grid-cols-5'}`}>
      {[...services, ...(withTool ? ['tool'] : [])].map((machine) => {
        const count = value.filter((other) => other === machine).length
        return (
          <div key={machine} className={`group w-36 shrink-0 snap-start overflow-hidden rounded-card border transition sm:w-auto ${count ? 'border-ink bg-amber shadow-hard' : 'border-ink/25 bg-white hover:border-ink'}`}>
            <button type="button" aria-pressed={count > 0} onClick={() => toggle(machine)} className="block w-full cursor-pointer text-start text-sm font-semibold">
              <span className="art-still relative block aspect-[4/3] overflow-hidden">
                <MachinePhoto kind={machine} />
              </span>
              <span className="block px-3 py-2.5">{label(machine)}</span>
            </button>
            {count > 0 && machine !== 'tool' && (
              <div className="flex items-center justify-between px-3 pb-3">
                <button type="button" aria-label={t('One less', 'एक कम')} disabled={count === 1} onClick={() => removeOne(machine)} className={stepper}>
                  <Minus aria-hidden className="size-4" />
                </button>
                <output aria-label={t('How many machines', 'कितनी मशीनें')} className="text-lg font-semibold tabular-nums">
                  {count}
                </output>
                <button type="button" aria-label={t('One more', 'एक और')} disabled={value.length >= MAX_TOGETHER} onClick={() => onChange([...value, machine])} className={stepper}>
                  <Plus aria-hidden className="size-4" />
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** The next days on which it is free. One tap goes there. */
export function NextDates({ title, dates, isOffice, onPick }: { title: string; dates: string[]; isOffice: boolean; onPick: (date: string) => void }) {
  const { t } = useStaff()
  const { date } = useDates()
  return (
    <div role="status" className="rounded-card border border-ink/25 bg-sky p-4">
      <p className="font-semibold">{title}</p>
      {dates.length > 0 ? (
        <>
          <p className="mt-1 text-sm">{t('Next free dates. Tap one to choose it.', 'अगली खाली तारीखें। चुनने के लिए दबाएँ।')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {dates.map((day) => (
              <button key={day} type="button" onClick={() => onPick(day)} className="min-h-11 cursor-pointer rounded-full border border-ink/40 bg-white px-4 text-sm font-semibold transition-colors hover:border-ink hover:bg-amber">
                {date(day)}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-1 text-sm">{isOffice ? t('No free date was found soon. Add the work to the queue instead.', 'जल्दी कोई खाली तारीख नहीं मिली। काम को कतार में जोड़ें।') : t('No free date was found soon. Send a request below and we will call you.', 'जल्दी कोई खाली तारीख नहीं मिली। नीचे से अनुरोध भेजें, हम फ़ोन करेंगे।')}</p>
      )}
    </div>
  )
}

type BookBarProps = { title: string; when: string; place: string; quantity: string; quote: Quote; note: string; disabled: boolean; onBook: () => void }

/** The price line by line like a bill. Its total, with the button, stays at the bottom of the screen until it is booked. */
export function BookBar({ title, when, place, quantity, quote, note, disabled, onBook }: BookBarProps) {
  const { t, label } = useStaff()
  return (
    <>
      <section className="card bg-white p-4 pb-14 sm:p-5 sm:pb-14">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm">
            <span className="font-semibold">{when}</span> <span className="text-muted">· {place}</span>
          </p>
        </div>
        <ul className="mt-3 border-t border-ink/15">
          {quote.lines.map((line) => (
            <li key={line.service} className="flex items-center gap-3 border-b border-dashed border-ink/25 py-3">
              <span className="art-still relative size-12 shrink-0 overflow-hidden rounded-lg">
                <MachinePhoto kind={line.service} />
              </span>
              <div className="min-w-0 grow">
                <p className="font-semibold">
                  {line.count > 1 && `${line.count} × `}
                  {label(line.service)}
                </p>
                <p className="text-sm text-muted">
                  {line.count > 1 && line.basis !== 'acre' && `${line.count} × `}
                  {quantity} × <RateText price={line} />
                </p>
              </div>
              <span className="shrink-0 font-semibold tabular-nums">{formatMoney(line.estimate)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted">{note}</p>
      </section>
      <div className="sticky bottom-3 z-10 -mt-14 flex items-center justify-between gap-4 rounded-card bg-ink px-4 py-3 text-cream sm:px-5">
        <p className="min-w-0">
          <span className="block text-xs">{t('Total', 'कुल')}</span>
          <strong className="text-2xl leading-tight font-semibold tabular-nums">{formatMoney(quote.estimate)}</strong>
        </p>
        <Button disabled={disabled} onClick={onBook}>
          {t('Book now', 'अभी बुक करें')}
        </Button>
      </div>
    </>
  )
}

/** The booking as a ticket, to show on the day of the work. */
export function Ticket({ booking }: { booking: Booking }) {
  const { t, label } = useStaff()
  const { date, span } = useDates()
  const { units, basis, rate } = booking
  const facts: [string, ReactNode][] = units
    ? [
        [t('Days', 'दिन'), span(booking.start_at!, booking.end_at!)],
        [t('Total', 'कुल'), `${quantityText(units, basis, label)}, ${formatMoney(String(units * Number(rate)))}`],
      ]
    : [
        [t('Day', 'दिन'), date(booking.start_at!)],
        [t('Time', 'समय'), span(booking.start_at!, booking.end_at!)],
        [t('Rate', 'दर'), `${formatMoney(rate)} / ${label(basis)}`],
      ]
  facts.push([t('Machines', 'मशीनें'), machinesOf(booking)], [t('Operator', 'ऑपरेटर'), operatorOf(booking)])
  const notch = 'absolute size-6 rounded-full border border-ink bg-cream max-sm:top-1/2 max-sm:-translate-y-1/2 sm:left-1/2 sm:-translate-x-1/2'

  return (
    <div className="max-w-2xl overflow-hidden rounded-card">
      <div className="relative flex overflow-hidden rounded-card border border-ink bg-white max-sm:flex-col">
        <div className="art-still relative min-h-36 shrink-0 sm:w-44">
          <MachinePhoto kind={booking.service} />
        </div>
        <div className="grow p-5">
          <p className="text-xl font-semibold">{label(booking.service)}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {facts.map(([name, value]) => (
              <div key={name}>
                <dt className="text-xs text-muted">{name}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative flex shrink-0 flex-col items-center justify-center bg-amber p-5 text-center max-sm:border-t sm:w-36 sm:border-s">
          <span aria-hidden className={`${notch} max-sm:-left-3 sm:-top-3`} />
          <span aria-hidden className={`${notch} max-sm:-right-3 sm:-bottom-3`} />
          <span className="text-xs">{t('Booking number', 'बुकिंग नंबर')}</span>
          <strong className="text-2xl font-semibold">BK-{booking.id}</strong>
        </div>
      </div>
    </div>
  )
}
