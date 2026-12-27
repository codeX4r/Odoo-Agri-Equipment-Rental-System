import { useState } from 'react'
import { api } from '../../api'
import { formatMoney } from '../../rates'
import { addDays, todayInIndia, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Service } from '../manager/office'
import { quantityText, type Booking } from '../operator/work'
import { useStaff } from '../staff'
import { Facts, Input, Note, Panel, PanelTitle, Tabs } from '../ui'
import { BookBar, NextDates, Rates, type OfficeBooking, type Quote } from './booking'
import { rentalsOf, useMachineNames } from './machineNames'
import { fieldText, type FarmerField } from './farmer'

type Hire = Quote & {
  days: number
  units: number
  status: 'free' | 'kept' | 'full'
  next_dates: string[]
  start_at: string
  end_at: string
}
const firstLength = { week: 7, month: 30 }
const MAX_DAYS = 92

/** Whole days, paid by the week or month. The server also keeps the machines for the days to return and maintenance. */
export function HirePicker({ machines, field, office, onBooked }: { machines: Service[]; field: FarmerField; office?: OfficeBooking; onBooked: (bookings: Booking[]) => void }) {
  const { t, label } = useStaff()
  const { date, span } = useDates()
  const tomorrow = addDays(todayInIndia(), 1)
  const [unit, setUnit] = useState<'week' | 'month'>('week')
  const [from, setFrom] = useState(tomorrow)
  const [to, setTo] = useState(addDays(tomorrow, firstLength.week - 1))
  const { send, busy, failure } = useSend()
  const names = useMachineNames()(machines)

  const days = (count: number) => t(`${count} ${count === 1 ? 'day' : 'days'}`, `${count} दिन`)
  const isValid = from >= tomorrow && to >= from
  const choice = { field_id: String(field.id), service: machines.join(), unit, from, to, ...(office?.requestId && { request_id: String(office.requestId) }) }
  const { data, error, reload } = useLoad<Hire | null>(`hire ${Object.values(choice).join()}`, async () => (isValid ? api<Hire>('GET', `${rentalsOf(office)}/hire?${new URLSearchParams(choice)}`) : null))

  /** Keeps the number of days when the first day moves. */
  function start(day: string) {
    if (!day) return
    const days = from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) : 0
    setFrom(day)
    setTo(addDays(day, Math.max(0, days)))
  }
  async function book() {
    const made = await send<{ items: Booking[] }>(`${rentalsOf(office)}/bookings`, { ...office?.body, ...(office?.requestId && { request_id: office.requestId }), type: 'hire', field_id: field.id, services: machines, unit, from, to })
    if (made) return onBooked(made.items)
    reload() // someone else may have taken the machine meanwhile
  }

  return (
    <>
      <Panel index={1}>
        <PanelTitle>{t('Choose the days', 'दिन चुनें')}</PanelTitle>
        <Tabs
          value={unit}
          onChange={(value) => {
            setUnit(value)
            setTo(addDays(from, firstLength[value] - 1))
          }}
          options={[
            { value: 'week', label: t('Pay by the week', 'हफ़्ते का किराया') },
            { value: 'month', label: t('Pay by the month', 'महीने का किराया') },
          ]}
        />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input name="from" type="date" label={t('From', 'कब से')} value={from} min={tomorrow} onChange={start} />
          <Input name="to" type="date" label={t('To', 'कब तक')} value={to} min={from} max={addDays(from, MAX_DAYS - 1)} onChange={setTo} />
        </div>
        <p className="mt-3 text-sm">
          {unit === 'week'
            ? t('Paid by whole weeks. 8 days are 2 weeks.', 'पूरे हफ़्ते का किराया लगता है। 8 दिन यानी 2 हफ़्ते।')
            : t('Paid by whole months. One day more than a month is 2 months.', 'पूरे महीने का किराया लगता है। महीने से एक दिन ज़्यादा यानी 2 महीने।')}
        </p>
      </Panel>

      {data === undefined ? (
        <Waiting error={error} reload={reload} />
      ) : data === null ? (
        <Note>{t('Choose the days. The first can be tomorrow, and the last cannot be before the first.', 'दिन चुनें। पहला दिन कल से हो सकता है, और आख़िरी दिन पहले दिन के बाद का।')}</Note>
      ) : data.status === 'free' ? null : (
        <Panel index={2} key={`${unit} ${from} ${to}`}>
          <PanelTitle>{t('Not free for these days', 'इन दिनों मशीन खाली नहीं है')}</PanelTitle>
          <div className="mb-4">
            <NextDates title={data.status === 'kept' ? office ? t('The free machines are kept for farmers who asked earlier.', 'खाली मशीनें पहले माँगने वाले किसानों के लिए हैं।') : t('The free machines are kept for farmers who asked before you.', 'खाली मशीनें उन किसानों के लिए हैं जिन्होंने आपसे पहले माँगा।') : machines.length > 1 ? t('These machines are not all free on these days.', 'ये सब मशीनें इन दिनों साथ में खाली नहीं हैं।') : t('No machine is free for all these days.', 'इन सब दिनों के लिए कोई मशीन खाली नहीं है।')} dates={data.next_dates} isOffice={!!office} onPick={start} />
          </div>
          <Facts
            items={[
              [t('Machines', 'मशीनें'), names],
              [t('Days', 'दिन'), `${from === to ? date(from) : span(data.start_at, data.end_at)} (${days(data.days)})`],
              [t('Paid for', 'किराया लगेगा'), quantityText(data.units, data.basis, label)],
              [t('Rate', 'दर'), <span key="rate"><Rates quote={data} /></span>],
              [t('Total', 'कुल'), <strong key="total" className="text-lg">{formatMoney(data.estimate)}</strong>],
            ]}
          />
        </Panel>
      )}
      <Problem error={failure} />
      {data?.status === 'free' && (
        <BookBar
          title={t('Free for these days', 'इन दिनों मशीन खाली है')}
          when={`${from === to ? date(from) : span(data.start_at, data.end_at)} (${days(data.days)})`}
          place={fieldText(field, label)}
          quantity={quantityText(data.units, data.basis, label)}
          quote={data}
          note={t('Paid by whole weeks or months.', 'पूरे हफ़्ते या महीने का किराया लगता है।')}
          disabled={busy}
          onBook={book}
        />
      )}
    </>
  )
}
