import { Tractor, TriangleAlert } from 'lucide-react'
import { motion } from 'motion/react'
import { api } from '../../api'
import { rowIn } from '../../motion'
import { formatMoney } from '../../rates'
import { chartColors } from '../chartColors'
import { DayColumns, PieChart } from '../Charts'
import { Progress, SideLink, SideList, Timeline } from '../dashboard'
import { workIcons } from '../icons'
import { addDays, dayInIndia, named, todayInIndia, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import type { Leave } from '../operator/leave'
import type { Booking, Page } from '../operator/work'
import { SeasonNeeds } from './SeasonNeeds'
import { managerPath, plural, useStaff } from '../staff'
import { Bars, ButtonLink, Chip, Figures, PageHead, Panel, PanelTitle, Status, TextLink } from '../ui'
import { LateTools } from './LateTools'
import type { JobList, Machine, RequestList, Resource, Summary } from './office'
import type { Tool } from './tools'

const channelColors: Record<string, string> = { missed_call: 'bg-error', website: 'bg-sky', whatsapp: 'bg-leaf', call: 'bg-amber' }

/** How many jobs start on each of the next 7 days. */
async function loadWeek() {
  const today = todayInIndia()
  const days = Array.from({ length: 7 }, (_, index) => ({ day: addDays(today, index), count: 0 }))
  let cursor: number | null = null
  do {
    const page: Page<Booking> = await api('GET', `/bookings?from=${today}&to=${days[6].day}&limit=100${cursor ? `&cursor=${cursor}` : ''}`)
    for (const { status, start_at } of page.items) {
      const day = status !== 'cancelled' && start_at && days.find((item) => item.day === dayInIndia(start_at))
      if (day) day.count++
    }
    cursor = page.next_cursor
  } while (cursor)
  return days
}

async function loadToday() {
  const [requests, queue, schedule, machines, jobs, leave, money, tools, harvests, messages, late, week] = await Promise.all([
    api<RequestList>('GET', '/requests?limit=100'),
    api<Page<Booking>>('GET', '/bookings?status=queued&limit=100'),
    api<{ resources: Resource[]; bookings: Booking[] }>('GET', `/schedule?date=${todayInIndia()}`),
    api<{ items: Machine[] }>('GET', '/equipment'),
    api<JobList>('GET', '/jobs?limit=1'),
    api<Page<Leave>>('GET', '/leave?status=pending&limit=100'),
    api<Summary>('GET', '/invoices/summary'),
    api<{ items: Tool[] }>('GET', '/tools'),
    api<{ waiting: number }>('GET', '/follow-ups'),
    api<{ waiting: number }>('GET', '/messages?limit=1'),
    api<Page<Booking>>('GET', '/bookings?late=true&limit=100'),
    loadWeek(),
  ])
  return {
    requests,
    queue: queue.items,
    bookings: schedule.bookings,
    machines: machines.items,
    jobs: jobs.counts,
    leaves: leave.items.length,
    money,
    lateTools: tools.items.filter(({ loan }) => loan?.status === 'overdue').length,
    harvests: harvests.waiting,
    messages: messages.waiting,
    late: late.items.length,
    week,
    now: Date.now(),
  }
}

export function DashboardPage() {
  const { t, label } = useStaff()
  const { when, date, span, weekday, dayNumber } = useDates()
  const { data, error, reload } = useLoad('manager dashboard', loadToday)
  if (!data) return <Waiting error={error} reload={reload} />

  const { requests, queue, bookings, machines, jobs, leaves, money, lateTools, harvests, messages, late, week, now } = data
  const isBusy = (code: string) =>
    bookings.some((booking) => booking.status !== 'completed' && Date.parse(booking.leave_at!) <= now && Date.parse(booking.back_at!) > now && booking.resources.some(({ name }) => name === code))
  const tractors = machines.filter(({ kind }) => kind === 'tractor')
  const free = tractors.filter(({ code, status }) => status === 'available' && !isBusy(code))
  const inUse = machines.filter(({ status }) => status !== 'out_of_use')
  const groups = { work: 0, free: 0, service: 0, workshop: 0 }
  for (const { code, status } of inUse) {
    if (status === 'breakdown' || status === 'in_repair') groups.workshop++
    else if (status === 'working' || isBusy(code)) groups.work++
    else if (status === 'available') groups.free++
    else groups.service++
  }
  const missed = requests.items.filter(({ channel }) => channel === 'missed_call').length
  const completed = bookings.filter(({ status }) => status === 'completed').length
  const broken = machines.filter(({ status, booking_ids }) => (status === 'breakdown' || status === 'in_repair') && booking_ids.length > 0)
  const todo = [
    { count: late, text: ['planned jobs nobody started', 'तय काम जो शुरू नहीं हुए'], to: 'schedule/rain?late' },
    { count: messages, text: ['messages to share', 'संदेश भेजने हैं'], to: 'messages' },
    { count: jobs.approved ?? 0, text: ['approved jobs to bill', 'मंज़ूर काम, बिल बनाना है'], to: 'jobs' },
    { count: jobs.disputed ?? 0, text: ['disputes to settle', 'विवाद सुलझाने हैं'], to: 'approvals' },
    { count: jobs.awaiting_approval ?? 0, text: ['jobs waiting for the farmer', 'काम, किसान की हाँ बाकी'], to: 'jobs' },
    { count: leaves, text: ['leave requests to answer', 'छुट्टी के अनुरोध'], to: 'approvals' },
    { count: lateTools, text: ['tools not returned in time', 'औज़ार समय पर नहीं लौटे'], to: 'tools' },
    { count: harvests, text: ['harvests without a straw reaper', 'कटाई, स्ट्रॉ रीपर बाकी'], to: 'harvest' },
  ].filter(({ count }) => count > 0)

  return (
    <>
      <PageHead title={t('Dashboard', 'डैशबोर्ड')} body={t('Everything that needs you today', 'आज जिन कामों पर आपका ध्यान चाहिए')}>
        <ButtonLink to={managerPath('bookings/new')}>{t('New booking', 'नई बुकिंग')}</ButtonLink>
        <ButtonLink to={managerPath('schedule/rain')} look="plain">
          {t('Rain: move bookings', 'बारिश: बुकिंग आगे बढ़ाएँ')}
        </ButtonLink>
      </PageHead>
      <Figures
        items={[
          { label: t('Open requests', 'खुले अनुरोध'), value: requests.counts.open, note: t(plural(missed, 'missed call'), `${missed} मिस्ड कॉल`), to: managerPath('requests') },
          {
            label: t('Waiting in queue', 'कतार में'),
            value: queue.length === 100 ? '100+' : queue.length,
            note: queue[0] && t(`oldest from ${date(queue[0].received_at)}`, `सबसे पुराना ${date(queue[0].received_at)} का`),
            to: managerPath('queue'),
            color: 'bg-amber',
          },
          { label: t('Jobs today', 'आज के काम'), value: bookings.length, note: t(`${completed} completed`, `${completed} पूरे`), to: managerPath('schedule') },
          { label: t('Tractors free now', 'अभी खाली ट्रैक्टर'), value: free.length, note: t(`of ${tractors.length}`, `कुल ${tractors.length} में से`), to: managerPath('schedule') },
          {
            label: t('Money owed', 'बकाया रकम'),
            value: formatMoney(money.owed),
            note: t(plural(money.farmers_owing, 'farmer'), `${money.farmers_owing} किसान`),
            to: managerPath('invoices'),
            color: 'bg-peach',
          },
        ]}
      />
      {broken.map((machine) => (
        <Panel key={machine.id} index={3} className="flex flex-wrap items-center gap-x-4 border-s-4 border-s-error! bg-white px-4 py-2">
          <TriangleAlert aria-hidden className="size-5 shrink-0 text-error" />
          <motion.p variants={rowIn} className="py-1 font-medium">
            {t(
              `${machine.code} is in the workshop (${machine.issue}). ${plural(machine.booking_ids.length, 'booking')} waiting for it.`,
              `${machine.code} वर्कशॉप में है (${machine.issue})। इस पर ${machine.booking_ids.length} बुकिंग हैं।`,
            )}
          </motion.p>
          <TextLink to={managerPath(`schedule/rain?machine=${machine.id}`)}>{t('Move them and tell the farmers', 'आगे बढ़ाएँ और किसानों को बताएँ')}</TextLink>
        </Panel>
      ))}

      <SeasonNeeds />

      <div className="grid items-start gap-5 xl:grid-cols-3">
        <div className="grid min-w-0 gap-5 xl:col-span-2">
          <Panel index={4}>
            <PanelTitle action={bookings.length > 0 && <Progress done={completed} total={bookings.length} label={t('Jobs done today', 'आज पूरे हुए काम')} />}>{t("Today's jobs", 'आज के काम')}</PanelTitle>
            {bookings.length === 0 ? (
              <p className="text-sm text-muted">{t('Nothing is planned today.', 'आज कुछ तय नहीं है।')}</p>
            ) : (
              <Timeline
                stops={bookings.map((booking) => ({
                  id: booking.id,
                  to: managerPath(`bookings/${booking.id}`),
                  icon: workIcons[booking.service] ?? Tractor,
                  title: label(booking.service),
                  note: `${booking.farmer.name}, ${booking.farmer.village}`,
                  detail: `${span(booking.start_at!, booking.end_at!)} · ${booking.resources.map(({ name }) => name).join(', ')}`,
                  done: booking.status === 'completed',
                  status: <Status value={named(booking.status)} />,
                }))}
              />
            )}
            <div className="mt-4">
              <TextLink to={managerPath('schedule')}>{t('Open schedule', 'समय-सारणी खोलें')}</TextLink>
            </div>
          </Panel>
          <Panel index={5}>
            <PanelTitle action={<TextLink to={managerPath('schedule')}>{t('Open schedule', 'समय-सारणी खोलें')}</TextLink>}>{t('Jobs starting in the next 7 days', 'अगले 7 दिन में शुरू होने वाले काम')}</PanelTitle>
            <DayColumns days={week.map(({ day, count }) => ({ key: day, name: weekday(day), number: dayNumber(day), count }))} />
          </Panel>
          <Panel index={5}>
            <PanelTitle action={<TextLink to={managerPath('invoices')}>{t('All dues', 'सभी बकाया')}</TextLink>}>{t('Money owed by village', 'गाँव के हिसाब से बकाया')}</PanelTitle>
            {money.owed_by_village.length === 0 ? (
              <p className="text-sm text-muted">{t('Nobody owes anything.', 'किसी का कुछ बाकी नहीं है।')}</p>
            ) : (
              <Bars items={money.owed_by_village.slice(0, 8).map(({ village, owed }) => ({ label: village, value: Number(owed) }))} />
            )}
            <LateTools dues={money} />
          </Panel>
        </div>
        <div className="grid min-w-0 gap-5">
          {inUse.length > 0 && (
            <Panel index={4}>
              <PanelTitle>{t('Machines now', 'मशीनें अभी')}</PanelTitle>
              <PieChart
                total={t('Machines', 'मशीनें')}
                format={String}
                items={[
                  { label: t('At work', 'काम पर'), value: groups.work, color: chartColors.blue },
                  { label: t('Free', 'खाली'), value: groups.free, color: chartColors.sky },
                  { label: t('Returning or in service', 'लौट रही या सर्विस में'), value: groups.service, color: chartColors.orange },
                  { label: t('In the workshop', 'वर्कशॉप में'), value: groups.workshop, color: chartColors.red },
                ]}
              />
            </Panel>
          )}
          <Panel index={5}>
            <PanelTitle>{t('Waiting for you', 'आपका इंतज़ार')}</PanelTitle>
            <SideList>
              {todo.map(({ count, text: [english, hindi], to }) => (
                <SideLink key={english} to={managerPath(to)}>
                  <strong className="font-semibold">{count}</strong> {t(english, hindi)}
                </SideLink>
              ))}
              {todo.length === 0 && <li className="text-sm text-muted">{t('Nothing is waiting for you.', 'कोई काम बाकी नहीं है।')}</li>}
            </SideList>
          </Panel>
          <Panel index={6}>
            <PanelTitle action={<TextLink to={managerPath('requests')}>{t('See all', 'सभी देखें')}</TextLink>}>{t('Oldest open requests', 'सबसे पुराने अनुरोध')}</PanelTitle>
            <SideList>
              {requests.items.slice(0, 4).map((request) => (
                <motion.li key={request.id} variants={rowIn} className="rounded-lg border border-ink/20 bg-white p-4 text-sm">
                  <p className="font-semibold">{request.name ?? request.farmer?.name ?? request.phone}</p>
                  <p className="text-muted">{request.machine ? label(request.machine) : t('Machine not named', 'मशीन नहीं बताई')}</p>
                  <p className="mt-2 flex items-center justify-between gap-3">
                    <span className="text-muted">{when(request.received_at)}</span>
                    <Chip color={channelColors[request.channel]}>{label(request.channel)}</Chip>
                  </p>
                </motion.li>
              ))}
              {requests.items.length === 0 && <li className="text-sm text-muted">{t('Every request is answered.', 'हर अनुरोध का जवाब दे दिया है।')}</li>}
            </SideList>
          </Panel>
        </div>
      </div>
    </>
  )
}
