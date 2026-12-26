import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { PillLink } from '../../components/PillLink'
import { formatMoney } from '../../rates'
import { fieldText } from '../farmer/farmer'
import { bookingMessage } from '../farmerMessages'
import { named, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { machinesOf, operatorOf } from '../operator/work'
import { managerPath, useStaff } from '../staff'
import { Button, Facts, FarmerMessage, Input, Note, PageHead, Panel, PanelTitle, StaffForm, Status, Steps, TextLink } from '../ui'
import { EditBooking } from './EditBooking'
import type { BookingDetails } from './office'
import { SwapMachine } from './SwapMachine'

export function BookingPage() {
  const { id } = useParams()
  const { t, label } = useStaff()
  const { when, date, clock } = useDates()
  const { data, error, reload } = useLoad<BookingDetails>(`/bookings/${id}`)
  const { send, busy, failure } = useSend()
  const [form, setForm] = useState<'move' | 'cancel' | 'edit' | 'swap' | null>(null)
  if (!data) return <Waiting error={error} reload={reload} />

  const { booking, queue_place, job, invoice, events } = data
  const { farmer, field } = booking
  const isQueued = booking.status === 'queued'
  const isScheduled = booking.status === 'scheduled'
  const reached = ['queued', 'scheduled', 'in_progress', 'completed'].indexOf(booking.status)

  async function change({ reason }: Record<string, string>) {
    const done = form === 'move' ? await send('/bookings/requeue', { booking_ids: [booking.id], reason }) : await send(`/bookings/${booking.id}/cancel`, { reason })
    if (done) setForm(null)
    reload()
  }

  return (
    <>
      <PageHead title={`BK-${booking.id} · ${farmer.name}`} body={`${label(booking.service)} · ${farmer.village}`}>
        {(isQueued || isScheduled) && <PillLink href={managerPath(`schedule/assign/${booking.id}`)}>{isQueued ? t('Assign machine', 'मशीन दें') : t('Change time or machine', 'समय या मशीन बदलें')}</PillLink>}
        {isQueued && (
          <Button look="plain" onClick={() => setForm('edit')}>
            {t('Change booking', 'बुकिंग बदलें')}
          </Button>
        )}
        {isScheduled && (
          <Button look="plain" onClick={() => setForm('move')}>
            {t('Return to queue', 'कतार में वापस भेजें')}
          </Button>
        )}
        {booking.status === 'in_progress' && job?.status === 'running' && booking.meter && (
          <Button look="plain" onClick={() => setForm('swap')}>
            {t('Machine broke down? Change it', 'मशीन ख़राब? बदलें')}
          </Button>
        )}
        {(isQueued || isScheduled) && (
          <Button look="danger" onClick={() => setForm('cancel')}>
            {t('Cancel booking', 'बुकिंग रद्द करें')}
          </Button>
        )}
      </PageHead>
      {form === 'edit' && (
        <EditBooking
          booking={booking}
          onCancel={() => setForm(null)}
          onSaved={() => {
            setForm(null)
            reload()
          }}
        />
      )}
      {form === 'swap' && (
        <SwapMachine
          booking={booking}
          onCancel={() => setForm(null)}
          onSaved={() => {
            setForm(null)
            reload()
          }}
        />
      )}
      {(form === 'move' || form === 'cancel') && (
        <Panel key={form}>
          <StaffForm submit={form === 'move' ? t('Return to queue', 'कतार में वापस भेजें') : t('Cancel booking', 'बुकिंग रद्द करें')} look={form === 'move' ? 'main' : 'danger'} busy={busy} onCancel={() => setForm(null)} onSubmit={change}>
            <Input name="reason" label={t('Reason', 'कारण')} hint={t('Saved in the history. The machines become free.', 'इतिहास में दर्ज होगा। मशीनें खाली हो जाएँगी।')} maxLength={500} />
          </StaffForm>
        </Panel>
      )}
      <Problem error={failure} />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel index={1}>
          <PanelTitle action={<Status value={named(booking.status)} />}>{t('Booking', 'बुकिंग')}</PanelTitle>
          <Facts
            items={[
              [t('Farmer', 'किसान'), <TextLink key="farmer" to={managerPath(`farmers/${farmer.id}`)}>{farmer.name}</TextLink>],
              [t('Field', 'खेत'), `${fieldText(field, label)}, ${field.area_acres} ${t('acres', 'एकड़')}`],
              [t('Date wanted', 'कब चाहिए'), date(booking.requested_date)],
              ...(booking.start_at && booking.end_at
                ? ([
                    [t('Date', 'तारीख़'), date(booking.start_at)],
                    [t('Time', 'समय'), `${clock(booking.start_at)} - ${clock(booking.end_at)}`],
                    [t('Machines', 'मशीनें'), machinesOf(booking)],
                    [t('Operator', 'ऑपरेटर'), operatorOf(booking)],
                  ] as [string, string][])
                : []),
              [t('Agreed rate', 'तय दर'), `${formatMoney(booking.rate)} / ${label(booking.basis)}`],
              ...(queue_place ? [[t('Place in queue', 'कतार में नंबर'), String(queue_place)] as [string, string]] : []),
              ...(booking.group ? [[t('Group', 'समूह'), <TextLink key="group" to={managerPath(`groups?id=${booking.group.id}`)}>{booking.group.name}</TextLink>] as [string, ReactNode]] : []),
              ...(booking.wait_reason ? [[t('Back in queue because', 'कतार में वापस, कारण'), booking.wait_reason] as [string, string]] : []),
            ]}
          />
        </Panel>
        <Panel index={2}>
          <PanelTitle>{t('Hindi message for the farmer', 'किसान के लिए संदेश')}</PanelTitle>
          {isQueued || isScheduled ? (
            <FarmerMessage key={booking.start_at} phone={farmer.phone} text={bookingMessage(booking, queue_place)} />
          ) : (
            <Note>
              {booking.status === 'cancelled' ? t('This booking is cancelled. Call the farmer to tell them.', 'यह बुकिंग रद्द है। किसान को कॉल करके बताएँ।') : t('The work has started, so no confirmation is needed.', 'काम शुरू हो चुका है, इसलिए पक्की बुकिंग का संदेश नहीं चाहिए।')}
            </Note>
          )}
        </Panel>
      </div>

      {booking.status !== 'cancelled' && (
        <Panel index={3}>
          <PanelTitle action={invoice ? <TextLink to={managerPath(`invoices/${invoice.id}`)}>INV-{invoice.id}</TextLink> : job && <TextLink to={managerPath('jobs')}>J-{job.id}</TextLink>}>{t('Progress', 'प्रगति')}</PanelTitle>
          <Steps
            items={[
              { label: t('Requested', 'अनुरोध'), note: when(booking.received_at), done: true },
              { label: t('Scheduled', 'तय'), done: reached >= 1 },
              { label: t('Started', 'शुरू'), done: reached >= 2 },
              { label: t('Completed', 'पूरा'), done: reached >= 3 },
              { label: t('Billed', 'बिल'), done: !!invoice },
              { label: t('Paid', 'चुकता'), done: !!invoice?.paid },
            ]}
          />
        </Panel>
      )}
      {events.length > 0 && (
        <Panel index={4}>
          <PanelTitle>{t('History', 'इतिहास')}</PanelTitle>
          <ul className="text-sm">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap justify-between gap-x-4 border-t border-ink/15 py-2.5">
                <span>
                  <strong className="font-semibold">{label(event.action)}</strong>
                  {event.detail && ` · ${event.detail}`}
                </span>
                <span className="text-muted">
                  {when(event.at)}, {event.by}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  )
}
