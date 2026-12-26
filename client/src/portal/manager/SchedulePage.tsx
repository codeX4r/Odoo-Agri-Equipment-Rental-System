import { motion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../../api'
import { PillLink } from '../../components/PillLink'
import { rowIn } from '../../motion'
import { addDays, fromLocalTime, named, todayInIndia, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import type { Booking, Page } from '../operator/work'
import { clock as hourText, managerPath, useStaff } from '../staff'
import { Button, DataTable, Input, PageHead, Panel, Status, Tabs, TextLink } from '../ui'
import { reasonLabels, type Resource } from './office'

const firstHour = 5
const hours = Array.from({ length: 16 }, (_, index) => firstHour + index)
const blockColors: Record<string, string> = { completed: 'bg-leaf text-white', in_progress: 'bg-amber', scheduled: 'bg-sky' }

/** Every machine and operator on one day, so staff see at a glance who is free and when. */
function DayLine({ date }: { date: string }) {
  const { t, label } = useStaff()
  const dates = useDates()
  const { data, error, reload } = useLoad(`schedule ${date}`, async () => ({ ...(await api<{ resources: Resource[]; bookings: Booking[] }>('GET', `/schedule?date=${date}`)), now: Date.now() }))
  if (!data) return <Waiting error={error} reload={reload} />

  const dayStart = Date.parse(fromLocalTime(`${date}T00:00`))
  const share = (time: string | number) => Math.min(100, Math.max(0, (((new Date(time).getTime() - dayStart) / 3_600_000 - firstHour) / hours.length) * 100))
  const place = (from: string, until: string) => ({ left: `${share(from)}%`, width: `${share(until) - share(from)}%` })
  const order = ['tractor', 'seed_drill', 'harvester', 'straw_reaper', 'operator']
  const rows = data.resources.toSorted((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name))
  const blocked = (resource: Resource) => resource.reason && resource.reason !== 'booked'

  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={t(`Machines and operators on ${dates.date(date)}`, `${dates.date(date)} की मशीनें और ऑपरेटर`)}>
      <div className="min-w-[64rem] text-xs">
        <div className="grid grid-cols-[9rem_1fr] border-b border-ink/15 pb-1 text-muted">
          <span />
          <div className="flex">
            {hours.map((hour) => (
              <span key={hour} className="flex-1 tabular-nums">
                {hourText(hour)}
              </span>
            ))}
          </div>
        </div>
        {rows.map((resource) => (
          <motion.div key={resource.id} variants={rowIn} className="grid grid-cols-[9rem_1fr] items-center border-b border-ink/15">
            <span className="pr-2">
              <span className="block text-sm font-semibold">{resource.name}</span>
              <span className="text-muted">{label(resource.kind)}</span>
            </span>
            <div className="relative h-14">
              {data.bookings
                .filter((booking) => booking.resources.some(({ id }) => id === resource.id))
                .map((booking) => (
                  <div key={booking.id}>
                    <span className="absolute inset-y-2 bg-ink/15" style={place(booking.leave_at!, booking.back_at!)} />
                    <Link
                      to={managerPath(`bookings/${booking.id}`)}
                      className={`absolute inset-y-1.5 overflow-hidden rounded-md border border-ink px-2 py-1 leading-tight whitespace-nowrap ${blockColors[booking.status]}`}
                      style={place(booking.start_at!, booking.end_at!)}
                    >
                      <span className="block font-semibold">
                        BK-{booking.id} {booking.farmer.name}
                      </span>
                      {booking.farmer.village}
                    </Link>
                  </div>
                ))}
              {blocked(resource) && (
                <span className="absolute inset-y-1.5 left-0 flex w-full items-center rounded-md border border-error bg-white/85 px-3 font-semibold text-error">{label(reasonLabels[resource.reason!])}</span>
              )}
              {date === todayInIndia() && <span className="absolute inset-y-0 w-0.5 bg-error" style={{ left: `${share(data.now)}%` }} />}
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function WeekList({ date }: { date: string }) {
  const { t, label } = useStaff()
  const dates = useDates()
  const { data, error, reload } = useLoad<Page<Booking>>(`/bookings?from=${date}&to=${addDays(date, 6)}&limit=100`)
  if (!data) return <Waiting error={error} reload={reload} />
  const rows = data.items.filter(({ start_at }) => start_at).sort((a, b) => a.start_at!.localeCompare(b.start_at!))
  if (rows.length === 0) return <p className="text-sm">{t('Nothing is planned in these 7 days.', 'इन 7 दिनों में कुछ तय नहीं है।')}</p>

  return (
    <DataTable
      rows={rows}
      rowKey={(booking) => booking.id}
      columns={[
        { label: t('Date', 'तारीख़'), value: (booking) => dates.date(booking.start_at!) },
        { label: t('Time', 'समय'), value: (booking) => `${dates.clock(booking.start_at!)} - ${dates.clock(booking.end_at!)}` },
        { label: t('Farmer', 'किसान'), value: (booking) => booking.farmer.name },
        { label: t('Village', 'गाँव'), value: (booking) => booking.farmer.village },
        { label: t('Work', 'काम'), value: (booking) => label(booking.service) },
        { label: t('Machines', 'मशीनें'), value: (booking) => booking.resources.map(({ name }) => name).join(', '), wrap: true },
        { label: t('Status', 'स्थिति'), value: (booking) => booking.status, show: (booking) => <Status value={named(booking.status)} /> },
      ]}
      actions={(booking) => <TextLink to={managerPath(`bookings/${booking.id}`)}>{t('View', 'देखें')}</TextLink>}
    />
  )
}

export function SchedulePage() {
  const { t } = useStaff()
  const [date, setDate] = useState(todayInIndia)
  const [view, setView] = useState<'day' | 'week'>('day')

  return (
    <>
      <PageHead title={t('Schedule', 'समय-सारणी')} body={t('Grey blocks are travel time. The red line is now. An empty row is free.', 'सलेटी हिस्सा सफ़र का समय है। लाल रेखा अभी का समय है। खाली पंक्ति मतलब खाली मशीन।')}>
        <PillLink href={managerPath('queue')}>{t('Assign from queue', 'कतार से मशीन दें')}</PillLink>
        <PillLink href={managerPath('schedule/rain')} style="dashed">
          {t('Rain: move bookings', 'बारिश: बुकिंग आगे बढ़ाएँ')}
        </PillLink>
      </PageHead>
      <div className="flex flex-wrap items-end gap-3">
        <Tabs
          value={view}
          onChange={setView}
          options={[
            { value: 'day', label: t('Day', 'दिन') },
            { value: 'week', label: t('7 days', '7 दिन') },
          ]}
        />
        <Button look="plain" onClick={() => setDate(addDays(date, -1))}>
          <span aria-hidden>←</span>
          <span className="sr-only">{t('Previous day', 'पिछला दिन')}</span>
        </Button>
        <Input name="date" type="date" label={t('Day', 'दिन')} value={date} onChange={(value) => value && setDate(value)} />
        <Button look="plain" onClick={() => setDate(addDays(date, 1))}>
          <span aria-hidden>→</span>
          <span className="sr-only">{t('Next day', 'अगला दिन')}</span>
        </Button>
      </div>
      <Panel key={view} index={1}>
        {view === 'day' ? <DayLine date={date} /> : <WeekList date={date} />}
      </Panel>
    </>
  )
}
