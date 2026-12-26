import { motion } from 'motion/react'
import { Link } from 'react-router'
import { PillLink } from '../../components/PillLink'
import { rowIn } from '../../motion'
import { formatRupees } from '../../rates'
import { breakdownsOf, decisionsFor, jobsToday, type Decision } from '../dashboard'
import { dueOf, duesByVillage, farmerOf, isOpen, owing, queueOf, sum } from '../rules'
import { clock, managerPath, plural, useStaff } from '../staff'
import { Bars, DataTable, Figures, PageHead, Panel, PanelTitle, TextLink } from '../ui'

const decisionPages: Record<Decision['kind'], string> = { downtime: 'jobs', lateTool: 'tools', skipQueue: 'requests', fuel: 'expenses' }

function Decisions() {
  const { data, t } = useStaff()
  const decisions = decisionsFor(data)

  const reasons: Record<Decision['kind'], (amount?: number) => string> = {
    downtime: (hours) => t(`${hours} h not worked. Settle it before billing.`, `${hours} घंटा काम रुका। बिल से पहले तय करें।`),
    lateTool: (days = 0) => t(`${plural(days, 'day')} late`, `${days} दिन देर`),
    skipQueue: () => t('asks to skip the queue', 'कतार में आगे आना चाहते हैं'),
    fuel: (litres) => t(`${litres} litres of diesel with no job`, `${litres} लीटर डीज़ल, कोई काम दर्ज नहीं`),
  }

  return (
    <Panel index={6}>
      <PanelTitle>{t('Needs a decision', 'आपका फ़ैसला चाहिए')}</PanelTitle>
      <ul className="text-sm">
        {decisions.map(({ kind, ref, who, amount }) => (
          <motion.li key={`${kind}-${ref}`} variants={rowIn} className="flex items-center justify-between gap-3 border-t border-ink/15 py-1.5">
            <span>
              <span className="block font-semibold">{[ref, who].filter(Boolean).join(' · ')}</span>
              {reasons[kind](amount)}
            </span>
            <TextLink to={managerPath(decisionPages[kind])}>
              {t('Open', 'खोलें')} <span className="sr-only">{ref}</span>
            </TextLink>
          </motion.li>
        ))}
        {decisions.length === 0 && <li className="py-3 text-muted">{t('Nothing is waiting for you.', 'कोई फ़ैसला बाकी नहीं है।')}</li>}
      </ul>
    </Panel>
  )
}

export function DashboardPage() {
  const { data, t, label, day } = useStaff()
  const jobs = jobsToday(data)
  const queue = queueOf(data)
  const requests = data.requests.filter(isOpen)
  const tractors = data.machines.filter((machine) => machine.kind === 'tractor')
  const unpaid = owing(data)
  const count = <Item,>(items: Item[], match: (item: Item) => boolean) => items.filter(match).length
  const missed = count(requests, (request) => request.channel === 'missed_call')
  const completed = count(jobs, (job) => job.status === 'Completed')
  const farmers = new Set(unpaid.map((invoice) => invoice.farmer_id)).size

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
          { label: t('Open requests', 'खुले अनुरोध'), value: requests.length, note: t(plural(missed, 'missed call'), `${missed} मिस्ड कॉल`), to: managerPath('requests') },
          {
            label: t('Waiting in queue', 'कतार में'),
            value: queue.length,
            note: queue[0] && t(`oldest from ${day(queue[0].received_at.slice(0, 6))}`, `सबसे पुराना ${day(queue[0].received_at.slice(0, 6))} का`),
            to: managerPath('queue'),
            color: 'bg-amber',
          },
          { label: t('Jobs today', 'आज के काम'), value: jobs.length, note: t(`${completed} completed`, `${completed} पूरे`), to: managerPath('schedule') },
          {
            label: t('Tractors free now', 'अभी खाली ट्रैक्टर'),
            value: count(tractors, (tractor) => tractor.status === 'Available'),
            note: t(`of ${tractors.length}`, `कुल ${tractors.length} में से`),
            to: managerPath('schedule'),
          },
          { label: t('Money owed', 'बकाया रकम'), value: formatRupees(sum(unpaid, dueOf)), note: t(plural(farmers, 'farmer'), `${farmers} किसान`), to: managerPath('invoices'), color: 'bg-peach' },
        ]}
      />

      {breakdownsOf(data)
        .filter(({ bookings }) => bookings.length > 0)
        .map(({ code, bookings }) => (
          <Panel key={code} index={3} className="flex flex-wrap items-center justify-between gap-x-4 border-l-8 border-error bg-white px-4 py-2">
            <motion.p variants={rowIn} className="py-1 font-medium">
              {t(
                `${code} is broken down. Back in the queue and waiting for a new machine: ${bookings.join(', ')}.`,
                `${code} ख़राब है। कतार में वापस, नई मशीन चाहिए: ${bookings.join(', ')}।`,
              )}
            </motion.p>
            <Link to={managerPath('queue')} className="inline-flex min-h-11 items-center font-semibold text-error underline underline-offset-4">
              {t('Reassign', 'नई मशीन दें')}
            </Link>
          </Panel>
        ))}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="grid min-w-0 xl:col-span-2">
          <Panel index={4}>
            <PanelTitle action={<TextLink to={managerPath('schedule')}>{t('Open schedule', 'समय-सारणी खोलें')}</TextLink>}>{t("Today's jobs", 'आज के काम')}</PanelTitle>
            <DataTable
              rows={jobs}
              rowKey={(job) => job.id}
              columns={[
                { label: t('Farmer', 'किसान'), value: (job) => farmerOf(data, job.farmer_id).name },
                { label: t('Time', 'समय'), value: (job) => `${clock(job.start)}–${clock(job.end)}` },
                { label: t('Work', 'काम'), value: (job) => label(job.service) },
                { label: t('Machines', 'मशीनें'), value: (job) => [job.tractor, job.drill, job.operator].filter(Boolean).join(', ') },
                { label: t('Status', 'स्थिति'), value: (job) => job.status, look: 'status' },
              ]}
            />
          </Panel>
        </div>

        <Panel index={5}>
          <PanelTitle action={<TextLink to={managerPath('requests')}>{t('Open inbox', 'सभी अनुरोध')}</TextLink>}>{t('Newest requests', 'नए अनुरोध')}</PanelTitle>
          <ul className="text-sm">
            {requests.slice(0, 4).map((request) => (
              <motion.li key={request.id} variants={rowIn} className="border-t border-ink/15 py-3">
                <span className="flex justify-between gap-3">
                  <span className="font-semibold">{request.who}</span>
                  <span className="tabular-nums">{request.received_at.slice(7)}</span>
                </span>
                <span className="text-muted">
                  {label(request.channel)} · {request.need}
                </span>
              </motion.li>
            ))}
          </ul>
        </Panel>

        <Decisions />
        <div className="grid min-w-0 xl:col-span-2">
          <Panel index={7}>
            <PanelTitle action={<TextLink to={managerPath('invoices')}>{t('All dues', 'सभी बकाया')}</TextLink>}>{t('Money owed by village', 'गाँव के हिसाब से बकाया')}</PanelTitle>
            <Bars items={duesByVillage(data)} />
          </Panel>
        </div>
      </div>
    </>
  )
}
