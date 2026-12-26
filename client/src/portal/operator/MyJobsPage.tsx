import { todayInIndia, named, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import { acres, useStaff } from '../staff'
import { Facts, PageHead, Panel, PanelTitle, Status, TextLink } from '../ui'
import { machinesOf, type Booking, type Page } from './work'

const dayOf = (time: string) => new Date(time).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

export function MyJobsPage() {
  const { t, label } = useStaff()
  const { clock, date } = useDates()
  // The two lists are separate, so finished work can never push open work off the page.
  const running = useLoad<Page<Booking>>('/bookings?status=in_progress&limit=100')
  const scheduled = useLoad<Page<Booking>>('/bookings?status=scheduled&limit=100')
  if (!running.data || !scheduled.data) {
    return (
      <Waiting
        error={running.error ?? scheduled.error}
        reload={() => {
          running.reload()
          scheduled.reload()
        }}
      />
    )
  }

  const today = todayInIndia()
  const jobs = [...running.data.items, ...scheduled.data.items.sort((a, b) => (a.start_at ?? '').localeCompare(b.start_at ?? ''))]

  return (
    <>
      <PageHead title={t('My jobs', 'मेरे काम')} body={t('Work assigned to you', 'आपको दिया गया काम')} />
      {jobs.length === 0 && <Panel>{t('No work is assigned to you now.', 'अभी आपको कोई काम नहीं दिया गया है।')}</Panel>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {jobs.map((booking, index) => (
          <Panel key={booking.id} index={index}>
            <PanelTitle action={<Status value={named(booking.status)} />}>
              {booking.start_at && booking.end_at ? `${clock(booking.start_at)} - ${clock(booking.end_at)}` : label(booking.service)}
            </PanelTitle>
            <Facts
              items={[
                [t('Day', 'दिन'), booking.start_at ? (dayOf(booking.start_at) === today ? t('Today', 'आज') : date(booking.start_at)) : '-'],
                [t('Farmer', 'किसान'), `${booking.farmer.name}, ${booking.farmer.village}`],
                [t('Work', 'काम'), `${label(booking.service)} · ${acres(Number(booking.field.area_acres))} ${t('acres', 'एकड़')}`],
                [t('Take', 'साथ ले जाएँ'), machinesOf(booking)],
              ]}
            />
            <div className="mt-2">
              <TextLink to={`/portal/operator/jobs/${booking.id}`}>{t('Open job', 'काम खोलें')}</TextLink>
            </div>
          </Panel>
        ))}
      </div>
    </>
  )
}
