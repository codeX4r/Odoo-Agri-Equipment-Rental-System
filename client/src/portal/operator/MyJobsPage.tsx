import { useAssigned, useField } from '../../offline/useField'
import { formatMoney } from '../../rates'
import { todayInIndia, named, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import type { Cash } from '../manager/CashPanel'
import { acres, useStaff } from '../staff'
import { DataTable, Facts, Note, PageHead, Panel, PanelTitle, Status, TextLink } from '../ui'
import { machinesOf } from './work'

const dayOf = (time: string) => new Date(time).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

export function MyJobsPage() {
  const field = useField()
  const { t, label } = useStaff()
  const { span, date } = useDates()
  // The two lists are separate, so finished work can never push open work off the page.
  const running = useAssigned('/bookings?status=in_progress&limit=100')
  const scheduled = useAssigned('/bookings?status=scheduled&limit=100')
  // Work already finished and approved, shown for reference only.
  const finished = useAssigned('/bookings?status=completed&newest=true&limit=10')
  const cash = useLoad<Cash>('/cash', undefined, !field || field.connection === 'online')
  if (!running.data || !scheduled.data || !finished.data) {
    return (
      <Waiting
        error={running.error ?? scheduled.error ?? finished.error}
        reload={() => {
          running.reload()
          scheduled.reload()
          finished.reload()
        }}
      />
    )
  }

  const today = todayInIndia()
  const jobs = [...running.data.items, ...scheduled.data.items.sort((a, b) => (a.start_at ?? '').localeCompare(b.start_at ?? ''))]

  return (
    <>
      <PageHead title={t('My jobs', 'मेरे काम')} body={t('Work assigned to you', 'आपको दिया गया काम')} />
      {cash.data?.items[0] && <Note>{t(`You carry ${formatMoney(cash.data.items[0].amount)} in cash. Give it to the office.`, `आपके पास ${formatMoney(cash.data.items[0].amount)} नकद है। इसे दफ़्तर में दें।`)}</Note>}
      {jobs.length === 0 && field && field.connection !== 'online' ? <Panel>{t('No saved assignments available. Connect to refresh.', 'काम सहेजा नहीं है। इंटरनेट से जुड़कर फिर देखें।')}</Panel> : jobs.length === 0 && <Panel>{t('No work is assigned to you now.', 'अभी आपको कोई काम नहीं दिया गया है।')}</Panel>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {jobs.map((booking, index) => (
          <Panel key={booking.id} index={index}>
            <PanelTitle action={field?.rows.some(e => e.booking === booking.id)
              ? <span>{t('Pending sync', 'भेजना बाकी है')}</span> : <Status value={named(booking.status)} />}>
              {booking.start_at && booking.end_at ? span(booking.start_at, booking.end_at) : label(booking.service)}
            </PanelTitle>
            <Facts
              items={[
                [t('Day', 'दिन'), booking.start_at ? (dayOf(booking.start_at) === today ? t('Today', 'आज') : date(booking.start_at)) : '-'],
                [t('Farmer', 'किसान'), `${booking.farmer.name}, ${booking.farmer.village}`],
                ...(booking.field.name ? [[t('Field', 'खेत'), booking.field.name] as [string, string]] : []),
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
      {finished.data.items.length > 0 && (
        <Panel index={2}>
          <PanelTitle>{t('Finished lately', 'हाल में पूरे काम')}</PanelTitle>
          <DataTable
            rows={finished.data.items}
            rowKey={(booking) => booking.id}
            columns={[
              { label: t('Farmer', 'किसान'), value: (booking) => `${booking.farmer.name}, ${booking.farmer.village}` },
              { label: t('Work', 'काम'), value: (booking) => label(booking.service) },
              { label: t('Day', 'दिन'), value: (booking) => (booking.start_at ? date(booking.start_at) : '-') },
            ]}
            actions={(booking) => <TextLink to={`/portal/operator/jobs/${booking.id}`}>{t('View', 'देखें')}</TextLink>}
          />
        </Panel>
      )}
    </>
  )
}
