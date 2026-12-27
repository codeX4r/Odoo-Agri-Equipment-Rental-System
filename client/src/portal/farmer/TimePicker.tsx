import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { formatMoney } from '../../rates'
import { addDays, fromLocalTime, todayInIndia, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Service } from '../manager/office'
import { quantityText, type Booking } from '../operator/work'
import { useStaff } from '../staff'
import { Input, Note, Panel, PanelTitle } from '../ui'
import { BookBar, NextDates, Rates, type OfficeBooking, type Quote } from './booking'
import { fieldText, type FarmerField } from './farmer'
import { rentalsOf } from './machineNames'

type Time = { start_at: string; end_at: string; free: number; status: 'free' | 'kept' | 'full' }
type Times = Quote & {
  acres: string
  max_acres: string
  discount: { from_acres: string; percent: number }
  hours: number
  max_hours: number
  last_day: string
  days: { date: string; times: Time[] }[]
  /** The days with a free start, also after the ones shown, and the hours it can start. */
  free_days: { date: string; hours: number[] }[]
}

const WEEK = 7
const NEXT_SHOWN = 5
const looks = {
  free: 'border-leaf bg-white text-leaf hover:bg-leaf/10',
  few: 'border-ink/40 bg-amber/50 hover:bg-amber',
  taken: 'border-ink/15 bg-sand text-muted',
  chosen: 'border-leaf bg-leaf text-white',
}
/** The hour in India, 0 to 23. */
const hourOf = (time: string) => new Date(Date.parse(time) + 5.5 * 3_600_000).getUTCHours()
const arrow = 'grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-ink/40 bg-white transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40'

/** The value after typing has paused, so not every digit asks the server. */
function useSettled(value: string) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 500)
    return () => clearTimeout(timer)
  }, [value])
  return settled
}

type TimePickerProps = { type: 'hour' | 'acre'; machines: Service[]; field: FarmerField; office?: OfficeBooking; onBooked: (bookings: Booking[]) => void }

/** Some hours or some acres on one day. The farmer, or the office for them, sees when machines are free and takes a time. The server checks it again and holds the machines at once. */
export function TimePicker({ type, machines, field, office, onBooked }: TimePickerProps) {
  const { t, label } = useStaff()
  const { date, clock, span } = useDates()
  const today = todayInIndia()
  const [from, setFrom] = useState(office?.firstDay && office.firstDay > today ? office.firstDay : today)
  const [day, setDay] = useState<string>()
  const [start, setStart] = useState<string>()
  const [hours, setHours] = useState('2')
  const [typed, setTyped] = useState<string>() // until then the whole field, or what is left of it
  const acres = useSettled(typed ?? '')
  const amount: Record<string, string> = { ...(type === 'hour' ? { hours } : Number(acres) > 0 && { acres }), ...(office?.requestId && { request_id: String(office.requestId) }) }
  const { data, error, reload } = useLoad<Times>(`${rentalsOf(office)}/times?${new URLSearchParams({ type, field_id: String(field.id), service: machines.join(), from, ...amount })}`)
  const { send, busy, failure } = useSend()

  const isLastOne = ({ status, free }: Time) => machines.length === 1 && status === 'free' && free === 1 // for several machines a time is free for all of them or not
  const isTyping = typed !== undefined && typed !== acres
  const howMuch = (note?: ReactNode) => (
    <Panel index={1}>
      <PanelTitle>{type === 'hour' ? t('How many hours?', 'कितने घंटे?') : t('How many acres?', 'कितने एकड़?')}</PanelTitle>
      <div className="max-w-xs">
        {type === 'hour' ? (
          <Input name="hours" label={t('Hours of work', 'काम के घंटे')} value={hours} onChange={setHours} options={Array.from({ length: 12 }, (_, index) => String(index + 1)).map((value) => ({ value, label: quantityText(value, 'hour', label) }))} />
        ) : (
          <Input name="acres" type="number" label={t('Acres to do', 'कितने एकड़ करना है')} value={typed ?? data?.max_acres ?? field.area_acres} onChange={setTyped} min={0.01} max={Number(data?.max_acres ?? field.area_acres)} step={0.01} />
        )}
      </div>
      {note && <div className="mt-3 text-sm">{note}</div>}
    </Panel>
  )
  if (!data) {
    return (
      <>
        {howMuch()}
        <Waiting error={error} reload={reload} />
      </>
    )
  }
  if (data.hours > data.max_hours) {
    return (
      <>
        {howMuch()}
        <Note>{office ? t(`${data.acres} acres need more than one day. Choose fewer acres, book by days, or add it to the queue.`, `${data.acres} एकड़ में एक दिन से ज़्यादा लगेगा। कम एकड़ चुनें, दिनों से बुक करें, या कतार में जोड़ें।`) : t(`${data.acres} acres need more than one day. Choose fewer acres, book by days, or send us a request below.`, `${data.acres} एकड़ में एक दिन से ज़्यादा लगेगा। कम एकड़ चुनें, दिनों से बुक करें, या नीचे से अनुरोध भेजें।`)}</Note>
      </>
    )
  }
  const offer = t(`${data.discount.percent}% off from ${Number(data.discount.from_acres)} acres in one booking.`, `एक बुकिंग में ${Number(data.discount.from_acres)} एकड़ या ज़्यादा पर ${data.discount.percent}% छूट।`)

  const freeOn = (times: Time[]) => times.filter(({ status }) => status === 'free').length
  // Opens on the first day with a free time.
  const shown = data.days.find((item) => item.date === day) ?? data.days.find(({ times }) => freeOn(times)) ?? data.days[0]
  const picked = shown.times.find((time) => time.start_at === start)
  const chosen = picked?.status === 'free' ? picked : undefined
  const parts: [string, Time[]][] = [
    [t('Morning', 'सुबह'), shown.times.filter((time) => hourOf(time.start_at) < 12)],
    [t('Afternoon', 'दोपहर'), shown.times.filter((time) => hourOf(time.start_at) >= 12 && hourOf(time.start_at) < 16)],
    [t('Evening', 'शाम'), shown.times.filter((time) => hourOf(time.start_at) >= 16)],
  ]
  // For a taken time the same hour on later days, and for a full day any hour.
  const isFull = freeOn(shown.times) === 0
  const hour = picked && !chosen ? hourOf(picked.start_at) : undefined
  const later = data.free_days.filter((item) => item.date > shown.date)
  const sameHour = hour === undefined ? [] : later.filter(({ hours: free }) => free.includes(hour))
  const next = (sameHour.length ? sameHour : later).slice(0, NEXT_SHOWN).map((item) => item.date)

  function move(days: number) {
    const first = addDays(from, days)
    setFrom(first < today ? today : first)
    setDay(undefined)
    setStart(undefined)
  }
  function goTo(date: string) {
    if (!data!.days.some((item) => item.date === date)) setFrom(date)
    setDay(date)
    setStart(sameHour.length ? new Date(fromLocalTime(`${date}T${String(hour).padStart(2, '0')}:00`)).toISOString() : undefined)
  }

  async function book(time: Time) {
    const made = await send<{ items: Booking[] }>(`${rentalsOf(office)}/bookings`, { ...office?.body, ...(office?.requestId && { request_id: office.requestId }), type, field_id: field.id, services: machines, start_at: time.start_at, ...(type === 'hour' ? { hours: data!.hours } : { acres: data!.acres }) })
    if (made) return onBooked(made.items)
    reload() // someone else may have taken it meanwhile
  }

  return (
    <>
      {howMuch(
        <>
          <p>
            <Rates quote={data} /> · {t('about', 'लगभग')} <strong>{formatMoney(data.estimate)}</strong>
          </p>
          {type === 'acre' && data.discount.percent > 0 && <p className="mt-1">{offer}</p>}
        </>,
      )}
      <Panel index={2}>
        <PanelTitle>{t('Choose a day', 'दिन चुनें')}</PanelTitle>
        <div className="flex items-center gap-2">
          <button type="button" aria-label={t('Earlier days', 'पहले के दिन')} disabled={from <= today} onClick={() => move(-WEEK)} className={arrow}>
            <ChevronLeft aria-hidden className="size-5 rtl:rotate-180" />
          </button>
          <div role="group" aria-label={t('Day', 'दिन')} className="flex min-w-0 grow snap-x gap-2 overflow-x-auto py-1">
            {data.days.map((item) => {
              const [weekday, ...rest] = date(item.date).split(' ')
              return (
                <button
                  key={item.date}
                  type="button"
                  aria-pressed={item === shown}
                  onClick={() => {
                    setDay(item.date)
                    setStart(undefined)
                  }}
                  className={`min-w-20 grow cursor-pointer snap-start rounded-card border px-2 py-2.5 text-center text-xs transition-colors ${item === shown ? 'border-ink bg-ink text-cream' : freeOn(item.times) ? 'border-ink/25 bg-white hover:border-ink' : 'border-ink/15 bg-sand text-muted'}`}
                >
                  <span className="block">{weekday.replace(',', '')}</span>
                  <span className="my-0.5 block text-base font-semibold whitespace-nowrap">{rest.join(' ')}</span>
                  {freeOn(item.times) ? t('Free', 'खाली') : t('Full', 'भरा हुआ')}
                </button>
              )
            })}
          </div>
          <button type="button" aria-label={t('Later days', 'बाद के दिन')} disabled={addDays(from, WEEK) > data.last_day} onClick={() => move(WEEK)} className={arrow}>
            <ChevronRight aria-hidden className="size-5 rtl:rotate-180" />
          </button>
        </div>
      </Panel>

      <Panel index={3}>
        <PanelTitle>
          {t('Choose a start time', 'शुरू का समय चुनें')}: {date(shown.date)}
        </PanelTitle>
        <p className="mb-4 text-sm">
          {type === 'acre' ? t(`${data.acres} acres take about ${data.hours} hours.`, `${data.acres} एकड़ में लगभग ${data.hours} घंटे लगेंगे।`) : office ? t(`The machines are held for ${quantityText(data.hours, 'hour', label)} from the time you choose.`, `चुने समय से ${quantityText(data.hours, 'hour', label)} तक मशीनें रोकी जाएँगी।`) : machines.length > 1 ? t(`The machines are yours for ${quantityText(data.hours, 'hour', label)} from the time you choose.`, `चुने समय से ${quantityText(data.hours, 'hour', label)} तक मशीनें आपकी हैं।`) : t(`The machine is yours for ${quantityText(data.hours, 'hour', label)} from the time you choose.`, `चुने समय से ${quantityText(data.hours, 'hour', label)} तक मशीन आपकी है।`)}
        </p>
        {shown.times.length === 0 && <p className="mb-4 text-sm">{t('It is too late for this day. Choose another day.', 'इस दिन के लिए देर हो चुकी है। दूसरा दिन चुनें।')}</p>}
        <div className="space-y-4">
          {parts.map(
            ([name, times]) =>
              times.length > 0 && (
                <div key={name} role="group" aria-label={name} className="gap-4 sm:flex">
                  <p className="w-24 shrink-0 text-sm font-semibold text-muted max-sm:mb-2 sm:pt-3">{name}</p>
                  <div className="grid grow grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                    {times.map((time) => (
                      <button
                        key={time.start_at}
                        type="button"
                        aria-pressed={time === picked}
                        onClick={() => setStart(time.start_at)}
                        className={`min-h-14 cursor-pointer rounded-lg border px-1 py-2 text-center text-xs transition-colors aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ink ${looks[time === chosen ? 'chosen' : isLastOne(time) ? 'few' : time.status === 'free' ? 'free' : 'taken']}`}
                      >
                        <span className={`block text-sm font-semibold whitespace-nowrap ${time.status === 'free' ? '' : 'line-through'}`}>{clock(time.start_at)}</span>
                        {time.status === 'free' ? (machines.length > 1 ? t('All free', 'सब खाली') : t(`${time.free} left`, `${time.free} बाकी`)) : t('Booked', 'बुक है')}
                      </button>
                    ))}
                  </div>
                </div>
              ),
          )}
        </div>
        {shown.times.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-ink/15 pt-4 text-xs text-muted">
            {(
              [
                ['free', t('Free', 'खाली')],
                ...(machines.length === 1 ? [['few', t('Last one', 'आख़िरी')] as const] : []),
                ['taken', t('Booked', 'बुक है')],
                ['chosen', t('Chosen', 'चुना हुआ')],
              ] as const
            ).map(([look, name]) => (
              <li key={look} className="flex items-center gap-2">
                <span aria-hidden className={`size-4 rounded border ${looks[look]}`} />
                {name}
              </li>
            ))}
          </ul>
        )}
        {(isFull || hour !== undefined) && (
          <div className="mt-5">
            <NextDates title={hour === undefined ? (machines.length > 1 ? t('These machines are not free together on this day.', 'ये सब मशीनें इस दिन साथ में खाली नहीं हैं।') : t('No machine is free on this day.', 'इस दिन कोई मशीन खाली नहीं है।')) : t(`${clock(picked!.start_at)} is not free on this day.`, `इस दिन ${clock(picked!.start_at)} खाली नहीं है।`)} dates={next} isOffice={!!office} onPick={goTo} />
          </div>
        )}
      </Panel>

      <Problem error={failure} />
      {chosen && (
        <BookBar
          key={chosen.start_at}
          title={t('Estimate', 'अनुमान')}
          when={`${date(chosen.start_at)}, ${span(chosen.start_at, chosen.end_at)}`}
          place={fieldText(field, label)}
          quantity={quantityText(type === 'acre' ? data.acres! : data.hours, type, label)}
          quote={data}
          note={type === 'acre' ? t('The bill follows the acres really done.', 'बिल उतने एकड़ का बनेगा जितना काम हुआ।') : t('The bill follows the hours on the meter.', 'बिल मीटर के घंटों से बनेगा।')}
          disabled={busy || isTyping}
          onBook={() => book(chosen)}
        />
      )}
    </>
  )
}
