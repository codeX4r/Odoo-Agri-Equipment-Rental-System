import { formatMoney } from '../../rates'
import { useSession } from '../../session'
import { useDates, useRefresh } from '../live'
import { Waiting } from '../liveUi'
import { sum } from '../rules'
import { useStaff } from '../staff'
import { ButtonLink, Facts, Figures, Note, PageHead, Panel, PanelTitle, TextLink } from '../ui'
import { useMyFarmer } from './farmer'
import { NewProfile } from './NewProfile'
import { useRentals } from './rentals'
import { StrawOffers } from './StrawOffers'

/** What needs the farmer today: work to approve, the next visit and money left to pay. */
function Now() {
  const { t, label } = useStaff()
  const { when } = useDates()
  const { data, error, reload } = useRentals()
  useRefresh(reload) // a harvest may finish while the page is open
  if (!data) return <Waiting error={error} reload={reload} />

  const toApprove = data.bookings.filter(({ job }) => job?.status === 'awaiting_approval').length
  const next = data.bookings.filter(({ booking }) => booking.status === 'scheduled').sort((a, b) => a.booking.start_at!.localeCompare(b.booking.start_at!))[0]?.booking
  const waiting = data.bookings.find(({ queue_place }) => queue_place)
  const owed = sum(data.invoices, ({ balance }) => Number(balance))
  const place = '/portal/farmer/bookings'

  return (
    <>
      {toApprove > 0 && (
        <Note>
          {t('Finished work is waiting for your answer.', 'पूरा हुआ काम आपकी हाँ का इंतज़ार कर रहा है।')} <TextLink to={place}>{t('Check it', 'देखें')}</TextLink>
        </Note>
      )}
      <StrawOffers harvests={data.harvests} onChanged={reload} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <ButtonLink to="/portal/farmer/request">{t('Book a machine', 'मशीन बुक करें')}</ButtonLink>
      </div>
      <Figures
        items={[
          next
            ? { label: t('Next visit', 'अगला काम'), value: label(next.service), note: when(next.start_at), to: place, color: 'bg-sky' }
            : waiting
              ? { label: t('Your place in the queue', 'कतार में आपका नंबर'), value: waiting.queue_place!, note: label(waiting.booking.service), to: place, color: 'bg-amber' }
              : { label: t('Next visit', 'अगला काम'), value: '-', note: data.requests.length ? t('We will call you', 'हम फ़ोन करेंगे') : t('Nothing booked', 'कुछ बुक नहीं'), to: place },
          { label: t('Left to pay', 'देना बाकी'), value: formatMoney(String(owed)), to: '/portal/farmer/bills', color: owed ? 'bg-peach' : undefined },
        ]}
      />
    </>
  )
}

export function FarmerHomePage() {
  const { t } = useStaff()
  const { user } = useSession()
  const { farmer, isNew, error, reload } = useMyFarmer()

  return (
    <>
      <PageHead title={t(`Hello, ${farmer?.name ?? user?.name}`, `नमस्ते, ${farmer?.name ?? user?.name} जी`)} body={t('Your details and fields with Dharti Agri Rentals', 'धरती एग्री रेंटल्स में आपकी जानकारी और खेत')} />
      {isNew ? (
        <NewProfile onSaved={reload} />
      ) : !farmer ? (
        <Waiting error={error} reload={reload} />
      ) : (
        <>
          <Now />
          <Figures
            items={[
              { label: t('Fields', 'खेत'), value: farmer.field_count, to: '/portal/farmer/fields', color: 'bg-sky' },
              { label: t('Total land', 'कुल ज़मीन'), value: `${farmer.total_acres} ${t('acres', 'एकड़')}`, to: '/portal/farmer/fields' },
            ]}
          />
          <Panel index={1}>
            <PanelTitle action={<TextLink to="/portal/farmer/profile">{t('Change', 'बदलें')}</TextLink>}>{t('My details', 'मेरी जानकारी')}</PanelTitle>
            <Facts
              items={[
                [t('Mobile number', 'मोबाइल नंबर'), farmer.phone],
                [t('Village', 'गाँव'), farmer.village],
                [t('District', 'ज़िला'), farmer.district.name],
              ]}
            />
          </Panel>
          {farmer.field_count === 0 && (
            <Note>
              {t('Add your first field, so staff know its size when you call.', 'अपना पहला खेत जोड़ें, ताकि फ़ोन करने पर स्टाफ़ को उसका आकार पता हो।')} <TextLink to="/portal/farmer/fields">{t('Add a field', 'खेत जोड़ें')}</TextLink>
            </Note>
          )}
        </>
      )}
    </>
  )
}
