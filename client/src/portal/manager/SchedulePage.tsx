import { motion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { PillLink } from '../../components/PillLink'
import { rowIn } from '../../motion'
import { addDays, nowText, today, toTime, type Booking } from '../data'
import { farmerOf, queueOf, travelHours } from '../rules'
import { clock, managerPath, useStaff } from '../staff'
import { Button, DataTable, PageHead, Panel, PanelTitle, Status, Tabs, TextLink } from '../ui'

const firstHour = 6
const hours = Array.from({ length: 14 }, (_, index) => firstHour + index)
const [nowHours, nowMinutes] = nowText.split(' ')[2].split(':').map(Number)
const now = nowHours + nowMinutes / 60

/** Position on the day line, as a share of its width. */
const place = (start: number, end: number) => ({
  left: `${((start - firstHour) / hours.length) * 100}%`,
  width: `${((end - start) / hours.length) * 100}%`,
})

const blockColors: Record<string, string> = { Completed: 'bg-leaf text-white', 'In progress': 'bg-amber', Scheduled: 'bg-sky' }

const isPlanned = (booking: Booking) => booking.status in blockColors

function DayLine({ date }: { date: string }) {
  const { data, t, day } = useStaff()
  const bookings = data.bookings.filter((booking) => booking.date === date && isPlanned(booking))
  const machines = data.machines.filter((machine) => machine.kind === 'tractor' || bookings.some((booking) => booking.tractor === machine.code))

  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={t(`Machines on ${day(date)}`, `${day(date)} की मशीनें`)}>
      <div className="min-w-[60rem] text-xs">
        <div className="grid grid-cols-[4rem_1fr] border-b border-ink/15 pb-1 text-muted">
          <span />
          <div className="flex">
            {hours.map((hour) => (
              <span key={hour} className="flex-1 tabular-nums">
                {clock(hour)}
              </span>
            ))}
          </div>
        </div>
        {machines.map(({ code, status: machineStatus }) => (
          <motion.div key={code} variants={rowIn} className="grid grid-cols-[4rem_1fr] items-center border-b border-ink/15">
            <span className="text-sm font-semibold">{code}</span>
            <div className="relative h-14">
              {bookings
                .filter((booking) => booking.tractor === code)
                .map((booking) => (
                  <div key={booking.id}>
                    {booking.start! > firstHour && <span className="absolute inset-y-2 bg-ink/15" style={place(booking.start! - travelHours, booking.start!)} />}
                    <Link
                      to={managerPath(`bookings/${booking.id}`)}
                      className={`absolute inset-y-1.5 overflow-hidden rounded-md border border-ink px-2 py-1 leading-tight whitespace-nowrap ${blockColors[booking.status]}`}
                      style={place(booking.start!, booking.end!)}
                    >
                      <span className="block font-semibold">
                        BK-{booking.id} {farmerOf(data, booking.farmer_id).name}
                      </span>
                      {farmerOf(data, booking.farmer_id).village} · {booking.operator}
                    </Link>
                  </div>
                ))}
              {machineStatus === 'Breakdown' && (
                <span className="absolute inset-y-1.5 left-0 flex w-full items-center rounded-md border border-error bg-white px-3 font-semibold text-error">
                  {t('Broken down', 'ख़राब')}: {data.tickets.find((ticket) => ticket.machine === code)?.issue}
                </span>
              )}
              {date === today && <span className="absolute inset-y-0 w-0.5 bg-error" style={{ left: place(now, now).left }} />}
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

export function SchedulePage() {
  const { data, t, label, day } = useStaff()
  const [date, setDate] = useState(today)
  const [view, setView] = useState<'day' | 'week'>('day')
  const [next] = queueOf(data)
  const week = data.bookings
    .filter((booking) => isPlanned(booking) && toTime(booking.date) >= toTime(date) && toTime(booking.date) < toTime(addDays(date, 7)))
    .sort((a, b) => toTime(a.date) - toTime(b.date) || a.start! - b.start!)
  const drillsInUse = data.bookings.filter((booking) => booking.status === 'In progress' && booking.drill)

  return (
    <>
      <PageHead title={t('Schedule', 'समय-सारणी')} body={t('Grey blocks are travel time between villages. The red line is now.', 'सलेटी हिस्सा गाँवों के बीच सफ़र है। लाल रेखा अभी का समय है।')}>
        {next && <PillLink href={managerPath(`schedule/assign/${next.id}`)}>{t('Assign booking', 'बुकिंग को मशीन दें')}</PillLink>}
        <PillLink href={managerPath('schedule/rain')} style="dashed">
          {t('Rain: move bookings', 'बारिश: बुकिंग आगे बढ़ाएँ')}
        </PillLink>
      </PageHead>

      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          value={view}
          onChange={setView}
          options={[
            { value: 'day', label: t('Day', 'दिन') },
            { value: 'week', label: t('7 days', '7 दिन') },
          ]}
        />
        <div className="flex items-center gap-2 text-sm">
          <Button look="plain" onClick={() => setDate(addDays(date, -1))}>
            <span aria-hidden>←</span>
            <span className="sr-only">{t('Previous day', 'पिछला दिन')}</span>
          </Button>
          <strong className="min-w-20 text-center font-semibold" aria-live="polite">
            {day(date)}
          </strong>
          <Button look="plain" onClick={() => setDate(addDays(date, 1))}>
            <span aria-hidden>→</span>
            <span className="sr-only">{t('Next day', 'अगला दिन')}</span>
          </Button>
        </div>
      </div>

      <Panel key={view} index={1}>
        {view === 'day' ? (
          <DayLine key={date} date={date} />
        ) : (
          <DataTable
            rows={week}
            rowKey={(booking) => booking.id}
            columns={[
              { label: t('Date', 'तारीख़'), value: (booking) => day(booking.date) },
              { label: t('Time', 'समय'), value: (booking) => `${clock(booking.start)}–${clock(booking.end)}` },
              { label: t('Farmer', 'किसान'), value: (booking) => farmerOf(data, booking.farmer_id).name },
              { label: t('Village', 'गाँव'), value: (booking) => farmerOf(data, booking.farmer_id).village },
              { label: t('Work', 'काम'), value: (booking) => label(booking.service) },
              { label: t('Machines', 'मशीनें'), value: (booking) => [booking.tractor, booking.drill, booking.operator].filter(Boolean).join(', ') },
              { label: t('Status', 'स्थिति'), value: (booking) => booking.status, look: 'status' },
            ]}
            actions={(booking) => <TextLink to={managerPath(`bookings/${booking.id}`)}>{t('View', 'देखें')}</TextLink>}
          />
        )}
      </Panel>

      <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
        <Panel index={2}>
          <PanelTitle>{t('Operators today', 'आज के ऑपरेटर')}</PanelTitle>
          <ul className="grid grid-cols-2 gap-x-5 text-sm sm:grid-cols-3">
            {data.operators.map((operator) => (
              <motion.li key={operator.code} variants={rowIn} className="border-t border-ink/15 py-2.5">
                <span className="mb-1 block font-semibold">{operator.name}</span>
                <Status value={operator.status} />
              </motion.li>
            ))}
          </ul>
        </Panel>
        <Panel index={3}>
          <PanelTitle>{t('Seed drills', 'सीड ड्रिल')}</PanelTitle>
          <ul className="text-sm">
            {data.drills.map((drill) => {
              const booking = drillsInUse.find((item) => item.drill === drill)
              return (
                <motion.li key={drill} variants={rowIn} className="flex items-center justify-between border-t border-ink/15 py-2">
                  <span className="font-semibold">{drill}</span>
                  {booking ? t(`BK-${booking.id} until ${clock(booking.end)}`, `BK-${booking.id}, ${clock(booking.end)} तक`) : <Status value="Free" />}
                </motion.li>
              )
            })}
          </ul>
        </Panel>
      </div>
    </>
  )
}
