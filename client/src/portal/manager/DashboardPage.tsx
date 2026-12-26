import { Tractor, TriangleAlert } from 'lucide-react'
import { motion } from 'motion/react'
import { api } from '../../api'
import { rowIn } from '../../motion'
import { formatMoney } from '../../rates'
import { useSession } from '../../session'
import { FieldArt, PhoneArt, TractorArt } from '../art'
import { Board, BoardSection, Hero, Progress, SideLink, SideList, Timeline } from '../dashboard'
import { workIcons } from '../icons'
import { named, todayInIndia, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import type { Leave } from '../operator/leave'
import type { Booking, Page } from '../operator/work'
import { managerPath, plural, useStaff } from '../staff'
import { Bars, ButtonLink, Chip, Panel, Status, TextLink } from '../ui'
import { LateTools } from './LateTools'
import type { JobList, Machine, RequestList, Resource, Summary } from './office'
import type { Tool } from './tools'

const channelColors: Record<string, string> = { missed_call: 'bg-error', website: 'bg-accent', whatsapp: 'bg-leaf', call: 'bg-amber' }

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
  const { user } = useSession()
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
  const waiting = todo.reduce((total, { count }) => total + count, 0)
  const headline =
    bookings.length === 0
      ? [t('No jobs planned', 'आज कोई काम'), t('for today', 'तय नहीं है')]
      : completed === 0
        ? [t(`${plural(bookings.length, 'job')} planned`, `आज ${bookings.length} काम`), t('for today', 'तय')]
        : [t(`${completed} of ${plural(bookings.length, 'job')}`, `आज ${bookings.length} में से`), t('done today', `${completed} काम पूरे`)]

  return (
    <>
      <Hero
        greeting={t(`Hello, ${user?.name}`, `नमस्ते, ${user?.name} जी`)}
        lines={headline}
        boxed={bookings.length === 0 ? undefined : completed === 0 ? t(plural(bookings.length, 'job'), `आज ${bookings.length} काम`) : t(`${completed} of ${bookings.length}`, `आज ${bookings.length} में से`)}
        body={waiting ? t(`${plural(waiting, 'item')} below ${waiting === 1 ? 'needs' : 'need'} you today.`, `नीचे ${waiting} कामों पर आपका ध्यान चाहिए।`) : t('Nothing else is waiting for you.', 'और कोई काम बाकी नहीं है।')}
        actions={
          <>
            <ButtonLink to={managerPath('bookings/new')}>{t('New booking', 'नई बुकिंग')}</ButtonLink>
            <ButtonLink to={managerPath('schedule/rain')} look="plain">
              {t('Rain: move bookings', 'बारिश: बुकिंग आगे बढ़ाएँ')}
            </ButtonLink>
          </>
        }
        cards={[
          { label: t('Open requests', 'खुले अनुरोध'), value: requests.counts.open, note: t(plural(missed, 'missed call'), `${missed} मिस्ड कॉल`), to: managerPath('requests'), color: 'cream', art: <PhoneArt /> },
          { label: t('Waiting in queue', 'कतार में'), value: queue.length === 100 ? '100+' : queue.length, note: queue[0] && t(`oldest from ${date(queue[0].received_at)}`, `सबसे पुराना ${date(queue[0].received_at)} का`), to: managerPath('queue'), color: 'amber', art: <FieldArt /> },
          { label: t('Tractors free now', 'अभी खाली ट्रैक्टर'), value: free.length, note: t(`of ${tractors.length}`, `कुल ${tractors.length} में से`), to: managerPath('schedule'), color: 'violet', art: <TractorArt /> },
        ]}
      />
      {broken.map((machine) => (
        <Panel key={machine.id} index={3} className="flex flex-wrap items-center gap-x-4 bg-white px-4 py-2">
          <TriangleAlert aria-hidden className="size-5 text-error" />
          <motion.p variants={rowIn} className="py-1 font-medium">
            {t(`${machine.code} is in the workshop (${machine.issue}). ${plural(machine.booking_ids.length, 'booking')} waiting for it.`, `${machine.code} वर्कशॉप में है (${machine.issue})। इस पर ${machine.booking_ids.length} बुकिंग हैं।`)}
          </motion.p>
          <TextLink to={managerPath(`schedule/rain?machine=${machine.id}`)}>{t('Move them and tell the farmers', 'आगे बढ़ाएँ और किसानों को बताएँ')}</TextLink>
        </Panel>
      ))}

      <Board
        side={
          <>
            <BoardSection index={5} title={t('Waiting for you', 'आपका इंतज़ार')}>
              <SideList>
                {todo.map(({ count, text: [english, hindi], to }) => (
                  <SideLink key={english} to={managerPath(to)}>
                    <strong className="font-semibold">{count}</strong> {t(english, hindi)}
                  </SideLink>
                ))}
                {todo.length === 0 && <li className="text-sm text-muted">{t('Nothing is waiting for you.', 'कोई काम बाकी नहीं है।')}</li>}
              </SideList>
            </BoardSection>
            <BoardSection index={6} title={t('Oldest open requests', 'सबसे पुराने अनुरोध')} action={<TextLink to={managerPath('requests')}>{t('See all', 'सभी देखें')}</TextLink>}>
              <SideList>
                {requests.items.slice(0, 4).map((request) => (
                  <motion.li key={request.id} variants={rowIn} className="bg-sand p-4 text-sm">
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
            </BoardSection>
          </>
        }
      >
        <BoardSection index={4} note={date(todayInIndia())} title={t("Today's jobs", 'आज के काम')} action={bookings.length > 0 && <Progress done={completed} total={bookings.length} label={t('Jobs done today', 'आज पूरे हुए काम')} />}>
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
                detail: `${clock(booking.start_at!)} - ${clock(booking.end_at!)} · ${booking.resources.map(({ name }) => name).join(', ')}`,
                done: booking.status === 'completed',
                status: <Status value={named(booking.status)} />,
              }))}
            />
          )}
          <div className="mt-4">
            <TextLink to={managerPath('schedule')}>{t('Open schedule', 'समय-सारणी खोलें')}</TextLink>
          </div>
        </BoardSection>
        <BoardSection
          index={5}
          note={t(`${formatMoney(money.owed)} from ${plural(money.farmers_owing, 'farmer')}`, `${money.farmers_owing} किसानों पर ${formatMoney(money.owed)}`)}
          title={t('Money owed by village', 'गाँव के हिसाब से बकाया')}
          action={<TextLink to={managerPath('invoices')}>{t('All dues', 'सभी बकाया')}</TextLink>}
        >
          {money.owed_by_village.length === 0 ? <p className="text-sm text-muted">{t('Nobody owes anything.', 'किसी का कुछ बाकी नहीं है।')}</p> : <Bars items={money.owed_by_village.slice(0, 8).map(({ village, owed }) => ({ label: village, value: Number(owed) }))} />}
          <LateTools dues={money} />
        </BoardSection>
      </Board>
    </>
  )
}
