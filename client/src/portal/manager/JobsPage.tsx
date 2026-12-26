import { useState } from 'react'
import { useNavigate } from 'react-router'
import { formatRupees } from '../../rates'
import { billJob, finishJob, nextId } from '../actions'
import type { Job } from '../data'
import { billOf, bookingOf, farmerOf, fieldOf, hoursBetween } from '../rules'
import { acres, clock, managerPath, plural, useStaff } from '../staff'
import { DataTable, Facts, Input, PageHead, Panel, PanelTitle, StaffForm, Status, Tabs, TextButton, TextLink } from '../ui'

function ReviewJob({ job }: { job: Job }) {
  const { data, save, t, label } = useStaff()
  const navigate = useNavigate()
  const [idle, setIdle] = useState(String(job.idle_hours))
  const booking = bookingOf(data, job.booking_id)
  const fuel = data.fuel.filter((entry) => entry.job === `J-${job.id}`)
  const fieldAcres = fieldOf(data, booking.field_id).area_acres
  const { meterHours, basis, quantity, rate, total } = billOf(data, job, Number(idle))

  function approve({ approved_by, reason }: Record<string, string>) {
    const invoiceId = nextId(data.invoices)
    const who = approved_by === 'farmer' ? 'Farmer agreed' : 'Manager decision'
    const next = billJob(data, job.id, { idle_hours: Number(idle), reason, approved_by: approved_by as 'farmer' | 'manager' })
    save(next, ['Approved work and made bill', 'काम मंज़ूर किया, बिल बनाया'], `INV-${invoiceId}`, `J-${job.id}, idle ${idle} h. ${who}: ${reason}`)
    navigate(managerPath(`invoices/${invoiceId}`))
  }

  return (
    <Panel index={1}>
      <PanelTitle action={<Status value={job.status} />}>
        J-{job.id} · {farmerOf(data, booking.farmer_id).name} · {label(booking.service)}
      </PanelTitle>
      <div className="grid gap-6 lg:grid-cols-2">
        <Facts
          items={[
            [t('Meter', 'मीटर'), `${job.meter_start.toFixed(1)} – ${job.meter_end!.toFixed(1)} (${t(plural(meterHours, 'hour'), `${meterHours} घंटे`)})`],
            [t('Idle time', 'रुका समय'), t(plural(job.idle_hours!, 'hour'), `${job.idle_hours} घंटे`)],
            [t('Area done', 'कितना काम'), t(`${acres(job.actual_acres!)} acres of a ${acres(fieldAcres)} acre field`, `${acres(fieldAcres)} एकड़ के खेत में ${acres(job.actual_acres!)} एकड़`)],
            [t('Diesel', 'डीज़ल'), fuel.length ? `${fuel.reduce((litres, entry) => litres + entry.litres, 0)} ${t('litres', 'लीटर')}` : '-'],
            [t('Machine and operator', 'मशीन और ऑपरेटर'), `${booking.tractor}, ${booking.operator}`],
          ]}
        />
        <div>
          <StaffForm submit={t('Approve and make bill', 'मंज़ूर करें और बिल बनाएँ')} onSubmit={approve}>
            <Input name="idle_hours" type="number" label={t('Idle hours to take off', 'कितने घंटे घटाने हैं')} value={idle} onChange={setIdle} min={0} max={meterHours} step={0.1} />
            <Input
              name="approved_by"
              label={t('Approved by', 'किसने मंज़ूर किया')}
              options={[
                { value: 'farmer', label: t('Farmer agreed', 'किसान सहमत है') },
                { value: 'manager', label: t('Manager decides the dispute', 'मैनेजर का फ़ैसला') },
              ]}
            />
            <div className="@md:col-span-2">
              <Input name="reason" label={t('Reason', 'कारण')} hint={t('A manager decision is never recorded as farmer consent.', 'मैनेजर का फ़ैसला किसान की सहमति नहीं माना जाता।')} />
            </div>
            <p className="rounded-lg bg-amber/50 px-3 py-2.5 font-semibold @md:col-span-2" aria-live="polite">
              {t(plural(quantity, basis), `${quantity} ${label(basis)}`)} × {formatRupees(rate)} = {formatRupees(total)}
            </p>
          </StaffForm>
        </div>
      </div>
    </Panel>
  )
}

function FinishJob({ job, onDone }: { job: Job; onDone: () => void }) {
  const { data, save, t } = useStaff()
  const booking = bookingOf(data, job.booking_id)
  const [end, setEnd] = useState('')

  function finish({ acres: done, idle }: Record<string, string>) {
    const readings = { meter_end: Number(end), idle_hours: Number(idle), actual_acres: Number(done) }
    save(finishJob(data, job.id, readings), ['Finished job', 'काम पूरा किया'], `J-${job.id}`, `Meter ${end}, idle ${idle} h, ${done} acres`)
    onDone()
  }

  return (
    <Panel>
      <PanelTitle>
        {t('Finish', 'पूरा करें')} J-{job.id} · {farmerOf(data, booking.farmer_id).name}
      </PanelTitle>
      <StaffForm submit={t('Send for approval', 'मंज़ूरी के लिए भेजें')} onSubmit={finish} onCancel={onDone}>
        <Input name="end" type="number" label={t('End meter', 'आख़िरी मीटर')} value={end} onChange={setEnd} min={job.meter_start} step={0.1} hint={t(`Started at ${job.meter_start}`, `${job.meter_start} से शुरू`)} />
        <Input name="acres" type="number" label={t('Acres done', 'कितने एकड़')} min={0.1} defaultValue={fieldOf(data, booking.field_id).area_acres} />
        <Input name="idle" type="number" label={t('Idle hours', 'रुके घंटे')} min={0} max={end ? Math.max(0, hoursBetween(job.meter_start, Number(end))) : undefined} defaultValue={0} />
      </StaffForm>
    </Panel>
  )
}

export function JobsPage() {
  const { data, t, label } = useStaff()
  const [tab, setTab] = useState('Awaiting approval')
  const [finishing, setFinishing] = useState<number | null>(null)
  const jobs = data.jobs.filter((job) => job.status === tab)
  const count = (status: string) => data.jobs.filter((job) => job.status === status).length
  const finishingJob = jobs.find((job) => job.id === finishing)

  return (
    <>
      <PageHead title={t('Jobs', 'काम')} body={t('Check what the operator recorded before it is billed', 'बिल से पहले ऑपरेटर का दर्ज काम जाँचें')} />
      <Tabs value={tab} onChange={setTab} options={['Awaiting approval', 'Running', 'Invoiced'].map((value) => ({ value, label: label(value), count: count(value) }))} />
      {tab === 'Awaiting approval' && jobs.length > 0 ? (
        jobs.map((job) => <ReviewJob key={job.id} job={job} />)
      ) : (
        <>
          {finishingJob && <FinishJob key={finishingJob.id} job={finishingJob} onDone={() => setFinishing(null)} />}
          <Panel key={tab} index={1}>
            <DataTable
              rows={jobs}
              rowKey={(job) => job.id}
              columns={[
                { label: t('Farmer', 'किसान'), value: (job) => farmerOf(data, bookingOf(data, job.booking_id).farmer_id).name },
                { label: t('Job', 'काम नंबर'), value: (job) => `J-${job.id}` },
                { label: t('Work', 'काम'), value: (job) => label(bookingOf(data, job.booking_id).service) },
                { label: t('Machines', 'मशीनें'), value: (job) => [bookingOf(data, job.booking_id).tractor, bookingOf(data, job.booking_id).drill, bookingOf(data, job.booking_id).operator].filter(Boolean).join(', ') },
                { label: t('Planned time', 'तय समय'), value: (job) => `${clock(bookingOf(data, job.booking_id).start)}–${clock(bookingOf(data, job.booking_id).end)}` },
                { label: t('Start meter', 'शुरुआती मीटर'), value: (job) => job.meter_start.toFixed(1), right: true },
              ]}
              actions={(job) => {
                const invoice = data.invoices.find((item) => item.job_id === job.id)
                return invoice ? <TextLink to={managerPath(`invoices/${invoice.id}`)}>INV-{invoice.id}</TextLink> : <TextButton onClick={() => setFinishing(job.id)}>{t('Finish', 'पूरा करें')}</TextButton>
              }}
            />
          </Panel>
        </>
      )}
    </>
  )
}
