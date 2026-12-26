import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { PillLink } from '../../components/PillLink'
import { formatRupees } from '../../rates'
import { cancelBooking, requeueBookings, startJob } from '../actions'
import { messageText } from '../messages'
import { farmerOf, fieldOf, invoiceStatus, rateOf } from '../rules'
import { acres, clock, managerPath, useStaff } from '../staff'
import { Button, Facts, FarmerMessage, Input, Note, PageHead, Panel, PanelTitle, StaffForm, Status, Steps, TextLink } from '../ui'

export function BookingPage() {
  const { data, save, t, label, day } = useStaff()
  const [form, setForm] = useState<'start' | 'move' | 'cancel' | null>(null)
  const { id } = useParams()
  const booking = data.bookings.find((item) => item.id === Number(id))
  if (!booking) return <Navigate to={managerPath('bookings')} replace />

  const ref = `BK-${booking.id}`
  const farmer = farmerOf(data, booking.farmer_id)
  const field = fieldOf(data, booking.field_id)
  const operator = data.operators.find(({ code }) => code === booking.operator)
  const machine = data.machines.find(({ code }) => code === booking.tractor)
  const job = data.jobs.find((item) => item.booking_id === booking.id)
  const invoice = job && data.invoices.find((item) => item.job_id === job.id)
  const isQueued = booking.status === 'Queued'
  const isScheduled = booking.status === 'Scheduled'
  const reached = ['Queued', 'Scheduled', 'In progress', 'Completed'].indexOf(booking.status)

  return (
    <>
      <PageHead title={`${ref} · ${farmer.name}`} body={`${label(booking.service)} · ${farmer.village}`}>
        {isQueued && <PillLink href={managerPath(`schedule/assign/${booking.id}`)}>{t('Assign machine', 'मशीन दें')}</PillLink>}
        {isScheduled && <Button onClick={() => setForm('start')}>{t('Start work', 'काम शुरू करें')}</Button>}
        {isScheduled && (
          <Button look="plain" onClick={() => setForm('move')}>
            {t('Move', 'आगे बढ़ाएँ')}
          </Button>
        )}
        {(isQueued || isScheduled) && (
          <Button look="danger" onClick={() => setForm('cancel')}>
            {t('Cancel booking', 'बुकिंग रद्द करें')}
          </Button>
        )}
      </PageHead>

      {form === 'start' && (
        <Panel>
          <StaffForm
            submit={t('Start work', 'काम शुरू करें')}
            onCancel={() => setForm(null)}
            onSubmit={({ meter }) => {
              save(startJob(data, booking.id, Number(meter)), ['Started job', 'काम शुरू किया'], ref, `Start meter ${meter}`)
              setForm(null)
            }}
          >
            <Input name="meter" type="number" label={t(`Start meter on ${booking.tractor}`, `${booking.tractor} का शुरुआती मीटर`)} min={machine?.meter} defaultValue={machine?.meter} />
          </StaffForm>
        </Panel>
      )}
      {(form === 'move' || form === 'cancel') && (
        <Panel>
          <StaffForm
            submit={form === 'move' ? t('Return to queue', 'कतार में वापस भेजें') : t('Cancel booking', 'बुकिंग रद्द करें')}
            look={form === 'move' ? 'main' : 'danger'}
            onCancel={() => setForm(null)}
            onSubmit={({ reason }) => {
              if (form === 'move') save(requeueBookings(data, [booking.id], reason), ['Returned to queue', 'कतार में वापस भेजा'], ref, `Reason: ${reason}`)
              else save(cancelBooking(data, booking.id), ['Cancelled booking', 'बुकिंग रद्द की'], ref, `Reason: ${reason}`)
              setForm(null)
            }}
          >
            <Input name="reason" label={t('Reason', 'कारण')} hint={t('Saved in the activity log. The machines become free.', 'गतिविधि लॉग में दर्ज होगा। मशीनें खाली हो जाएँगी।')} />
          </StaffForm>
        </Panel>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel index={1}>
          <PanelTitle action={<Status value={booking.status} />}>{t('Booking', 'बुकिंग')}</PanelTitle>
          <Facts
            items={[
              [t('Farmer', 'किसान'), <TextLink key="farmer" to={managerPath(`farmers/${farmer.id}`)}>{farmer.name}</TextLink>],
              [t('Field', 'खेत'), `${label(field.crop)}, ${acres(field.area_acres)} ${t('acres', 'एकड़')}`],
              [isQueued ? t('Date wanted', 'कब चाहिए') : t('Date', 'तारीख़'), day(booking.date)],
              ...(booking.start === undefined
                ? []
                : ([
                    [t('Time', 'समय'), `${clock(booking.start)}–${clock(booking.end)}`],
                    [t('Machines', 'मशीनें'), [booking.tractor, booking.drill].filter(Boolean).join(', ')],
                    [t('Operator', 'ऑपरेटर'), `${operator?.code} ${operator?.name}`],
                  ] as [string, string][])),
              [t('Agreed rate', 'तय दर'), `${formatRupees(booking.rate)} / ${label(rateOf(data, booking.service).basis)}`],
              ...(booking.requeued ? [[t('Back in queue because', 'कतार में वापस, कारण'), booking.requeued] as [string, string]] : []),
            ]}
          />
        </Panel>

        <Panel index={2}>
          <PanelTitle>{t('Hindi message for the farmer', 'किसान के लिए संदेश')}</PanelTitle>
          {booking.status === 'Cancelled' ? (
            <Note>{t('This booking is cancelled. Call the farmer to tell them.', 'यह बुकिंग रद्द है। किसान को कॉल करके बताएँ।')}</Note>
          ) : (
            <FarmerMessage text={messageText(data, { farmer_id: farmer.id, kind: isQueued ? 'queue' : 'confirmed', ref })} />
          )}
        </Panel>
      </div>

      {booking.status !== 'Cancelled' && (
        <Panel index={3}>
          <PanelTitle action={<>{invoice ? <TextLink to={managerPath(`invoices/${invoice.id}`)}>INV-{invoice.id}</TextLink> : job && <TextLink to={managerPath('jobs')}>J-{job.id}</TextLink>}</>}>
            {t('Progress', 'प्रगति')}
          </PanelTitle>
          <Steps
            items={[
              { label: t('Requested', 'अनुरोध'), note: day(booking.received_at), done: true },
              { label: t('Scheduled', 'तय'), done: reached >= 1 },
              { label: t('Started', 'शुरू'), done: reached >= 2 },
              { label: t('Completed', 'पूरा'), done: reached >= 3 },
              { label: t('Paid', 'चुकता'), done: !!invoice && invoiceStatus(invoice) === 'Paid' },
            ]}
          />
        </Panel>
      )}
    </>
  )
}
