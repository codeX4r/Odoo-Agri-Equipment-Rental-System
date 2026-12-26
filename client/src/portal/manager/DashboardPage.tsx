import { motion } from 'motion/react'
import { api } from '../../api'
import { PillLink } from '../../components/PillLink'
import { rowIn } from '../../motion'
import { formatMoney } from '../../rates'
import { named, todayInIndia, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import type { Leave } from '../operator/LeavePage'
import type { Booking, Page } from '../operator/work'
import { managerPath, plural, useStaff } from '../staff'
import { Bars, DataTable, Figures, PageHead, Panel, PanelTitle, TextLink } from '../ui'
import { LateTools } from './LateTools'
import type { JobList, Machine, RequestList, Resource, Summary } from './office'
import type { Tool } from './tools'

async function loadToday() {
  const [requests, queue, schedule, machines, jobs, leave, money, tools, harvests, messages, late] = await Promise.all([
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
  ])
  return { requests, queue: queue.items, bookings: schedule.bookings, machines: machines.items, jobs: jobs.counts, leaves: leave.items.length, money, lateTools: tools.items.filter(({ loan }) => loan?.status === 'overdue').length, harvests: harvests.waiting, messages: messages.waiting, late: late.items.length, now: Date.now() }
}

export function DashboardPage() {
  const { t, label } = useStaff()
  const { when, date, clock } = useDates()
  const { data, error, reload } = useLoad('manager dashboard', loadToday)
  if (!data) return <Waiting error={error} reload={reload} />

  const { requests, queue, bookings, machines, jobs, leaves, money, lateTools, harvests, messages, late, now } = data
  const isBusy = (code: string) => bookings.some((booking) => booking.status !== 'completed' && Date.parse(booking.leave_at!) <= now && Date.parse(booking.back_at!) > now && booking.resources.some(({ name }) => name === code))
  const tractors = machines.filter(({ kind }) => kind === 'tractor')
  const free = tractors.filter(({ code, status }) => status === 'available' && !isBusy(code))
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
        <PillLink href={managerPath('bookings/new')}>{t('New booking', 'नई बुकिंग')}</PillLink>
        <PillLink href={managerPath('schedule/rain')} style="dashed">
          {t('Rain: move bookings', 'बारिश: बुकिंग आगे बढ़ाएँ')}
        </PillLink>
      </PageHead>
      <Figures
        items={[
          { label: t('Open requests', 'खुले अनुरोध'), value: requests.counts.open, note: t(plural(missed, 'missed call'), `${missed} मिस्ड कॉल`), to: managerPath('requests') },
          { label: t('Waiting in queue', 'कतार में'), value: queue.length === 100 ? '100+' : queue.length, note: queue[0] && t(`oldest from ${date(queue[0].received_at)}`, `सबसे पुराना ${date(queue[0].received_at)} का`), to: managerPath('queue'), color: 'bg-amber' },
          { label: t('Jobs today', 'आज के काम'), value: bookings.length, note: t(`${completed} completed`, `${completed} पूरे`), to: managerPath('schedule') },
          { label: t('Tractors free now', 'अभी खाली ट्रैक्टर'), value: free.length, note: t(`of ${tractors.length}`, `कुल ${tractors.length} में से`), to: managerPath('schedule') },
          { label: t('Money owed', 'बकाया रकम'), value: formatMoney(money.owed), note: t(plural(money.farmers_owing, 'farmer'), `${money.farmers_owing} किसान`), to: managerPath('invoices'), color: 'bg-peach' },
        ]}
      />
      {broken.map((machine) => (
        <Panel key={machine.id} index={3} className="flex flex-wrap items-center gap-x-4 border-l-8 border-error bg-white px-4 py-2">
          <motion.p variants={rowIn} className="py-1 font-medium">
            {t(`${machine.code} is in the workshop (${machine.issue}). ${plural(machine.booking_ids.length, 'booking')} waiting for it.`, `${machine.code} वर्कशॉप में है (${machine.issue})। इस पर ${machine.booking_ids.length} बुकिंग हैं।`)}
          </motion.p>
          <TextLink to={managerPath(`schedule/rain?machine=${machine.id}`)}>{t('Move them and tell the farmers', 'आगे बढ़ाएँ और किसानों को बताएँ')}</TextLink>
        </Panel>
      ))}

      <div className="grid items-start gap-4 xl:grid-cols-3">
        <div className="grid min-w-0 gap-4 xl:col-span-2">
          <Panel index={4}>
            <PanelTitle action={<TextLink to={managerPath('schedule')}>{t('Open schedule', 'समय-सारणी खोलें')}</TextLink>}>{t("Today's jobs", 'आज के काम')}</PanelTitle>
            {bookings.length === 0 ? (
              <p className="text-sm">{t('Nothing is planned today.', 'आज कुछ तय नहीं है।')}</p>
            ) : (
              <DataTable
                rows={bookings}
                rowKey={(booking) => booking.id}
                columns={[
                  { label: t('Farmer', 'किसान'), value: (booking) => booking.farmer.name },
                  { label: t('Time', 'समय'), value: (booking) => `${clock(booking.start_at!)} - ${clock(booking.end_at!)}` },
                  { label: t('Work', 'काम'), value: (booking) => label(booking.service) },
                  { label: t('Machines', 'मशीनें'), value: (booking) => booking.resources.map(({ name }) => name).join(', '), wrap: true },
                  { label: t('Status', 'स्थिति'), value: (booking) => named(booking.status), look: 'status' },
                ]}
                actions={(booking) => <TextLink to={managerPath(`bookings/${booking.id}`)}>{t('View', 'देखें')}</TextLink>}
              />
            )}
          </Panel>
          <Panel index={5}>
            <PanelTitle action={<TextLink to={managerPath('invoices')}>{t('All dues', 'सभी बकाया')}</TextLink>}>{t('Money owed by village', 'गाँव के हिसाब से बकाया')}</PanelTitle>
            {money.owed_by_village.length === 0 ? <p className="text-sm">{t('Nobody owes anything.', 'किसी का कुछ बाकी नहीं है।')}</p> : <Bars items={money.owed_by_village.slice(0, 8).map(({ village, owed }) => ({ label: village, value: Number(owed) }))} />}
            <LateTools dues={money} />
          </Panel>
        </div>
        <div className="grid min-w-0 gap-4">
          <Panel index={6}>
            <PanelTitle>{t('Waiting for you', 'आपका इंतज़ार')}</PanelTitle>
            <ul className="text-sm">
              {todo.map(({ count, text: [english, hindi], to }) => (
                <motion.li key={english} variants={rowIn} className="flex items-center justify-between gap-3 border-t border-ink/15 py-1.5">
                  <span>
                    <strong className="font-semibold">{count}</strong> {t(english, hindi)}
                  </span>
                  <TextLink to={managerPath(to)}>{t('Open', 'खोलें')}</TextLink>
                </motion.li>
              ))}
              {todo.length === 0 && <li className="py-3 text-muted">{t('Nothing is waiting for you.', 'कोई काम बाकी नहीं है।')}</li>}
            </ul>
          </Panel>
          <Panel index={7}>
            <PanelTitle action={<TextLink to={managerPath('requests')}>{t('Open inbox', 'सभी अनुरोध')}</TextLink>}>{t('Oldest open requests', 'सबसे पुराने अनुरोध')}</PanelTitle>
            <ul className="text-sm">
              {requests.items.slice(0, 4).map((request) => (
                <motion.li key={request.id} variants={rowIn} className="border-t border-ink/15 py-3">
                  <span className="flex justify-between gap-3">
                    <span className="font-semibold">{request.name ?? request.farmer?.name ?? request.phone}</span>
                    <span>{when(request.received_at)}</span>
                  </span>
                  <span className="text-muted">
                    {label(request.channel)}
                    {request.machine && ` · ${label(request.machine)}`}
                  </span>
                </motion.li>
              ))}
              {requests.items.length === 0 && <li className="py-3 text-muted">{t('Every request is answered.', 'हर अनुरोध का जवाब दे दिया है।')}</li>}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  )
}
