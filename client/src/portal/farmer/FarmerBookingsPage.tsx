import { useState } from 'react'
import { useNavigate } from 'react-router'
import { formatMoney } from '../../rates'
import { isCode, named, useDates, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { operatorOf, quantityText } from '../operator/work'
import { useStaff } from '../staff'
import { Button, ButtonLink, DataTable, Facts, Note, PageHead, Panel, PanelTitle, Status, TextButton, TextLink } from '../ui'
import { ApproveWork } from './ApproveWork'
import { fieldText } from './farmer'
import { NewProfile } from './NewProfile'
import { useRentals, type Rental } from './rentals'
import { StrawOffers } from './StrawOffers'

/** Asks once more, because the time goes to someone else. */
function CancelBooking({ id, onChanged }: { id: number; onChanged: () => void }) {
  const { t } = useStaff()
  const { send, busy, failure } = useSend()
  const [asked, setAsked] = useState(false)
  if (!asked) return <TextButton onClick={() => setAsked(true)}>{t('Cancel booking', 'बुकिंग रद्द करें')}</TextButton>

  return (
    <div className="w-full">
      <p className="mb-3 text-sm font-semibold">{t('Cancel this booking? Your time and place go to someone else.', 'बुकिंग रद्द करें? आपका समय और नंबर किसी और को मिल जाएगा।')}</p>
      <div className="flex flex-wrap gap-3">
        <Button
          look="danger"
          disabled={busy}
          onClick={async () => {
            await send(`/me/rentals/bookings/${id}/cancel`, {})
            onChanged()
          }}
        >
          {t('Yes, cancel', 'हाँ, रद्द करें')}
        </Button>
        <Button look="plain" onClick={() => setAsked(false)}>
          {t('Keep it', 'रहने दें')}
        </Button>
      </div>
      <div className="mt-3">
        <Problem error={failure} />
      </div>
    </div>
  )
}

function OpenBooking({ rental, index, onChanged }: { rental: Rental; index: number; onChanged: () => void }) {
  const { t, label } = useStaff()
  const { date, span, when } = useDates()
  const { booking, job, queue_place, ahead } = rental

  return (
    <Panel index={index}>
      <PanelTitle action={<Status value={job?.status === 'awaiting_approval' ? 'Awaiting approval' : named(booking.status)} />}>
        {label(booking.service)} · {label(booking.field.crop)}
      </PanelTitle>
      {queue_place && (
        <>
          <p className="my-3 text-lg font-semibold">{t(`Your place in the queue: ${queue_place}`, `कतार में आपका नंबर: ${queue_place}`)}</p>
          {booking.wait_reason && <Note>{t('Your booking had to move. You keep your place.', 'आपकी बुकिंग आगे बढ़ानी पड़ी। आपका नंबर वही है।')}</Note>}
          {ahead.length > 0 && (
            <div className="my-3 text-sm">
              <p className="font-semibold">{t('Before you, by the time they asked:', 'आपसे पहले, जिस समय उन्होंने माँगा:')}</p>
              <ol className="mt-1 list-decimal ps-5">
                {ahead.map((other, place) => (
                  <li key={place}>
                    {other.village}, {when(other.received_at)}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
      <Facts
        items={[
          ...(booking.start_at && booking.end_at
            ? ([
                [t('Day', 'दिन'), date(booking.start_at)],
                [t('Time', 'समय'), span(booking.start_at, booking.end_at)],
                [t('Operator', 'ऑपरेटर'), operatorOf(booking)],
                ...(booking.units ? [[t('Total', 'कुल'), `${quantityText(booking.units, booking.basis, label)}, ${formatMoney(String(booking.units * Number(booking.rate)))}`]] : []),
              ] as [string, string][])
            : ([
                [t('You asked on', 'आपने माँगा'), when(booking.received_at)],
                [t('Date wanted', 'कब चाहिए'), date(booking.requested_date)],
              ] as [string, string][])),
          [t('Field', 'खेत'), `${fieldText(booking.field, label)}, ${booking.field.area_acres} ${t('acres', 'एकड़')}`],
          [t('Rate', 'दर'), `${formatMoney(booking.rate)} / ${label(booking.basis)}${booking.discount_percent ? ` (${t(`${booking.discount_percent}% off`, `${booking.discount_percent}% छूट`)})` : ''}`],
        ]}
      />
      {job?.status === 'disputed' && <Note>{t('You said something is wrong. The manager will call you.', 'आपने बताया कि कुछ गलत है। मैनेजर आपको फ़ोन करेंगे।')}</Note>}
      {(booking.status === 'queued' || booking.status === 'scheduled') && (
        <div className="mt-3 flex flex-wrap gap-x-5 text-sm">
          {booking.status === 'queued' && <TextLink to={`/portal/farmer/request?machine=${booking.service}&field=${booking.field.id}`}>{t('Choose a time', 'समय चुनें')}</TextLink>}
          <CancelBooking id={booking.id} onChanged={onChanged} />
        </div>
      )}
    </Panel>
  )
}

export function FarmerBookingsPage() {
  const { t, label } = useStaff()
  const { date } = useDates()
  const navigate = useNavigate()
  const { data, error, reload } = useRentals()
  const { send, failure } = useSend()
  if (isCode(error, 'PROFILE_MISSING')) return <NewProfile onSaved={reload} />
  if (!data) return <Waiting error={error} reload={reload} />

  const open = data.bookings.filter(({ booking }) => ['queued', 'scheduled', 'in_progress'].includes(booking.status))
  const past = data.bookings.filter((rental) => !open.includes(rental))
  const toApprove = data.bookings.filter(({ job }) => job?.status === 'awaiting_approval')
  const isEmpty = data.bookings.length + data.requests.length + data.tools.length === 0

  return (
    <>
      <PageHead title={t('My bookings', 'मेरी बुकिंग')} body={t('Everyone is served by the time they asked.', 'जिसने पहले माँगा, उसका काम पहले।')}>
        <ButtonLink to="/portal/farmer/request">{t('Book a machine', 'मशीन बुक करें')}</ButtonLink>
      </PageHead>
      <Problem error={failure} />
      {isEmpty && <Panel>{t('You have no bookings yet.', 'अभी आपकी कोई बुकिंग नहीं है।')}</Panel>}
      {toApprove.map(({ booking, job }) => (
        <ApproveWork
          key={job!.id}
          booking={booking}
          job={job!}
          onChanged={reload}
          onApproved={(invoiceId) => navigate(invoiceId ? `/portal/farmer/bills?pay=${invoiceId}` : '/portal/farmer/bills')}
        />
      ))}
      <StrawOffers harvests={data.harvests} onChanged={reload} />
      {data.requests.length > 0 && (
        <Panel index={1}>
          <PanelTitle>{t('Waiting for our call', 'हमारे फ़ोन का इंतज़ार')}</PanelTitle>
          <DataTable
            rows={data.requests}
            rowKey={(request) => request.id}
            columns={[
              { label: t('Machine', 'मशीन'), value: (request) => label(request.machine) },
              { label: t('Number', 'नंबर'), value: (request) => `RQ-${request.id}` },
              { label: t('Date wanted', 'कब चाहिए'), value: (request) => date(request.wanted_date) },
            ]}
            actions={(request) => (
              <TextButton
                onClick={async () => {
                  await send(`/me/rentals/requests/${request.id}/cancel`, {})
                  reload()
                }}
              >
                {t('Cancel', 'रद्द करें')}
              </TextButton>
            )}
          />
        </Panel>
      )}
      <div className="grid items-start gap-4 md:grid-cols-2">
        {open.map((rental, index) => (
          <OpenBooking key={rental.booking.id} rental={rental} index={index} onChanged={reload} />
        ))}
      </div>
      {data.tools.length > 0 && (
        <Panel index={2}>
          <PanelTitle>{t('Tools you have now', 'आपके पास औज़ार')}</PanelTitle>
          <DataTable
            rows={data.tools}
            rowKey={(loan) => loan.id}
            highlight={(loan) => loan.status === 'overdue'}
            columns={[
              { label: t('Tool', 'औज़ार'), value: (loan) => `${label(loan.tool.kind)} ${loan.tool.code}` },
              { label: t('Return by', 'कब लौटाना है'), value: (loan) => date(loan.due_on) },
              { label: t('Hire', 'किराया'), value: (loan) => formatMoney(loan.hire), right: true },
              { label: t('Late charge', 'देर का शुल्क'), value: (loan) => formatMoney(loan.late_charge), right: true },
              { label: t('Your deposit', 'आपकी जमा'), value: (loan) => formatMoney(loan.deposit), right: true },
              { label: t('Status', 'स्थिति'), value: (loan) => named(loan.status), look: 'status' },
            ]}
          />
        </Panel>
      )}
      {past.length > 0 && (
        <Panel index={3}>
          <PanelTitle>{t('Finished', 'पुराना काम')}</PanelTitle>
          <DataTable
            rows={past}
            rowKey={({ booking }) => booking.id}
            columns={[
              { label: t('Work', 'काम'), value: ({ booking }) => label(booking.service) },
              { label: t('Date', 'तारीख़'), value: ({ booking }) => date(booking.start_at ?? booking.requested_date) },
              { label: t('Acres', 'एकड़'), value: ({ job }) => job?.actual_acres ?? '-', right: true },
              { label: t('Amount', 'रकम'), value: ({ job }) => (job?.billing ? formatMoney(job.billing.amount) : '-'), right: true },
              { label: t('Status', 'स्थिति'), value: ({ booking }) => named(booking.status), look: 'status' },
            ]}
            actions={({ job }) => (job?.status === 'invoiced' ? <TextLink to="/portal/farmer/bills">{t('View bill', 'बिल देखें')}</TextLink> : null)}
          />
        </Panel>
      )}
    </>
  )
}
