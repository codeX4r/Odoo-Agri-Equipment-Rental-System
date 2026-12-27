import { useState } from 'react'
import { useNavigate } from 'react-router'
import { formatMoney } from '../../rates'
import { named, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { machinesOf, meterText, openPause, operatorOf, pauseText, quantityText } from '../operator/work'
import { managerPath, useStaff } from '../staff'
import { Button, DataTable, Facts, Input, Note, PageHead, Panel, PanelTitle, StaffForm, Status, Tabs, TextButton, TextLink } from '../ui'
import type { Invoice, JobList, OfficeJob } from './office'

/** All approved work of one farmer goes on one bill. */
function ReadyToBill({ jobs, onChanged }: { jobs: OfficeJob[]; onChanged: () => void }) {
  const { t, label } = useStaff()
  const { date } = useDates()
  const navigate = useNavigate()
  const { send, busy, failure } = useSend()
  const { farmer } = jobs[0].booking
  const total = jobs.reduce((sum, { job }) => sum + Number(job.billing!.amount), 0)

  async function bill() {
    const invoice = await send<Invoice>('/invoices', { job_ids: jobs.map(({ id }) => id) })
    if (invoice) navigate(managerPath(`invoices/${invoice.id}`))
    else onChanged()
  }

  const [fixing, setFixing] = useState<number | null>(null)
  const wrong = jobs.find(({ id }) => id === fixing)
  async function correct({ actual_acres, idle_hours, reason }: Record<string, string>) {
    if (await send(`/jobs/${fixing}/correct`, { actual_acres, idle_hours, reason }, { version: wrong!.job.version })) setFixing(null)
    onChanged()
  }

  return (
    <Panel index={1}>
      <PanelTitle
        action={
          <Button disabled={busy} onClick={bill}>
            {t(`Make bill, ${formatMoney(String(total))}`, `बिल बनाएँ, ${formatMoney(String(total))}`)}
          </Button>
        }
      >
        {farmer.name}, {farmer.village}
      </PanelTitle>
      <DataTable
        rows={jobs}
        rowKey={({ id }) => id}
        columns={[
          { label: t('Job', 'काम नंबर'), value: ({ id }) => `J-${id}` },
          { label: t('Work', 'काम'), value: ({ booking }) => label(booking.service) },
          { label: t('Done', 'कब हुआ'), value: ({ booking }) => (booking.start_at ? date(booking.start_at) : '-') },
          { label: t('Quantity', 'मात्रा'), value: ({ job }) => quantityText(job.billing!.quantity, job.billing!.basis, label), right: true },
          { label: t('Rate', 'दर'), value: ({ job }) => formatMoney(job.billing!.rate), right: true },
          { label: t('Amount', 'रकम'), value: ({ job }) => formatMoney(job.billing!.amount), right: true },
        ]}
        actions={({ id }) => <TextButton onClick={() => setFixing(id)}>{t('Correct', 'सुधारें')}</TextButton>}
      />
      {wrong && (
        <div className="my-4 rounded-card border border-ink/25 bg-cream/60 p-4">
          <p className="mb-3 text-sm font-semibold">{t(`Correct J-${wrong.id}. Tell the farmer first, because they agreed to the old numbers.`, `J-${wrong.id} सुधारें। पहले किसान को बताएँ, क्योंकि उन्होंने पुराने अंकों पर हाँ कहा था।`)}</p>
          <StaffForm key={wrong.id} submit={t('Save correction', 'सुधार सहेजें')} busy={busy} onSubmit={correct} onCancel={() => setFixing(null)}>
            <Input name="actual_acres" type="number" label={t('Acres done', 'कितने एकड़')} defaultValue={Number(wrong.job.actual_acres)} min={0} step={0.01} />
            <Input name="idle_hours" type="number" label={t('Hours not to charge', 'जिन घंटों का पैसा नहीं लगेगा')} defaultValue={Number(wrong.job.approved_idle_hours)} min={0} step={0.01} />
            <Input name="reason" label={t('Reason', 'कारण')} maxLength={500} />
          </StaffForm>
        </div>
      )}
      <Problem error={failure} />
    </Panel>
  )
}

/** Only the farmer approves or disputes finished work from the farmer portal. Without an account there is nothing to wait for. */
function WaitingJob({ item, onChanged }: { item: OfficeJob; onChanged: () => void }) {
  const { t, label } = useStaff()
  const navigate = useNavigate()
  const { send, busy, failure } = useSend()
  const { booking, job } = item

  async function bill() {
    const done = await send<{ invoice_id: number }>(`/jobs/${job.id}/bill`, {}, { version: job.version })
    if (done) navigate(managerPath(`invoices/${done.invoice_id}`))
    else onChanged()
  }

  return (
    <Panel index={1}>
      <PanelTitle action={<Status value={named(job.status)} />}>
        J-{job.id} · {booking.farmer.name} · {label(booking.service)}
      </PanelTitle>
      <Facts
        items={[
          [t('Meter', 'मीटर'), meterText(job, label('hours'))],
          [t('Hours lost', 'खोया समय'), `${job.idle_hours} ${job.idle_reason ?? ''}`],
          ...(job.pauses.length ? ([[t('Hours paused, engine off', 'रुके घंटे, इंजन बंद'), pauseText(job, t)]] as [string, string][]) : []),
          [t('Area done', 'कितना काम'), t(`${job.actual_acres} acres of a ${booking.field.area_acres} acre field`, `${booking.field.area_acres} एकड़ के खेत में ${job.actual_acres} एकड़`)],
          [t('Diesel', 'डीज़ल'), `${Number(item.litres)} L`],
          [t('Machine and operator', 'मशीन और ऑपरेटर'), `${machinesOf(booking)}, ${operatorOf(booking)}`],
          [t('Amount', 'रकम'), formatMoney(job.billing!.amount)],
        ]}
      />
      {job.status === 'disputed' ? (
        <p className="mt-3 text-sm">
          “{job.dispute_reason}” <TextLink to={managerPath('approvals')}>{t('Settle the dispute', 'विवाद सुलझाएँ')}</TextLink>
        </p>
      ) : !booking.farmer.has_account ? (
        <div className="mt-4 grid justify-items-start gap-4 [&>:first-child]:w-full">
          <Note>{t('This farmer has no account, so no approval is needed.', 'इस किसान का खाता नहीं है, इसलिए मंज़ूरी नहीं चाहिए।')}</Note>
          <Button disabled={busy} onClick={bill}>
            {t('Make bill', 'बिल बनाएँ')}
          </Button>
          <Problem error={failure} />
        </div>
      ) : (
        <div className="mt-4">
          <Note>{t('Waiting for the farmer to approve this work from the farmer portal.', 'किसान के पोर्टल से इस काम की मंज़ूरी का इंतज़ार है।')}</Note>
        </div>
      )}
    </Panel>
  )
}

const tabs = ['approved', 'awaiting_approval', 'disputed', 'running', 'invoiced', 'stopped'] as const

export function JobsPage() {
  const { t, label } = useStaff()
  const { when } = useDates()
  const [tab, setTab] = useState<(typeof tabs)[number]>('approved')
  const { data, error, reload } = useLoad<JobList>(`/jobs?status=${tab}&limit=100`)
  const jobs = data?.items ?? []
  const farmers = [...new Set(jobs.map(({ booking }) => booking.farmer.id))]

  return (
    <>
      <PageHead title={t('Jobs', 'काम')} body={t('Work the operators recorded. It is billed when the farmer approves it, or at once when the farmer has no account.', 'ऑपरेटरों का दर्ज काम। किसान की मंज़ूरी पर बिल बनता है, और खाता न हो तो तुरंत।')} />
      <Tabs value={tab} onChange={setTab} options={tabs.map((value) => ({ value, label: value === 'approved' ? t('Ready to bill', 'बिल के लिए तैयार') : label(named(value)), count: data && (data.counts[value] ?? 0) }))} />
      {!data ? (
        <Waiting error={error} reload={reload} />
      ) : jobs.length === 0 ? (
        <Panel>{t('Nothing here now.', 'अभी यहाँ कुछ नहीं है।')}</Panel>
      ) : tab === 'approved' ? (
        farmers.map((id) => <ReadyToBill key={id} jobs={jobs.filter(({ booking }) => booking.farmer.id === id)} onChanged={reload} />)
      ) : tab === 'awaiting_approval' || tab === 'disputed' ? (
        jobs.map((item) => <WaitingJob key={item.id} item={item} onChanged={reload} />)
      ) : (
        <Panel key={tab} index={1}>
          <DataTable
            rows={jobs}
            rowKey={({ id }) => id}
            columns={[
              { label: t('Job', 'काम नंबर'), value: ({ id }) => `J-${id}` },
              { label: t('Farmer', 'किसान'), value: ({ booking }) => booking.farmer.name },
              { label: t('Work', 'काम'), value: ({ booking }) => label(booking.service) },
              { label: t('Machines', 'मशीनें'), value: ({ booking }) => booking.resources.map(({ name }) => name).join(', '), wrap: true },
              { label: t('Planned', 'तय समय'), value: ({ booking }) => when(booking.start_at) },
              ...(tab === 'running' ? [{ label: t('Status', 'स्थिति'), value: ({ job }: OfficeJob) => (openPause(job) ? 'Paused' : 'Running'), look: 'status' as const }] : []),
              { label: t('Hours paused', 'रुके घंटे'), value: ({ job }) => pauseText(job, t) || '-', wrap: true },
              { label: t('Meter', 'मीटर'), value: ({ job }) => (job.meter_end ? meterText(job, label('hours')) : job.meter_start), right: true },
              ...(tab === 'invoiced' ? [{ label: t('Left to pay', 'देना बाकी'), value: ({ invoice_balance }: OfficeJob) => (invoice_balance !== null && invoice_balance !== undefined ? formatMoney(invoice_balance) : '-'), right: true }] : []),
            ]}
            actions={({ booking, invoice_id }) => (invoice_id ? <TextLink to={managerPath(`invoices/${invoice_id}`)}>INV-{invoice_id}</TextLink> : <TextLink to={managerPath(`bookings/${booking.id}`)}>BK-{booking.id}</TextLink>)}
          />
        </Panel>
      )}
    </>
  )
}
