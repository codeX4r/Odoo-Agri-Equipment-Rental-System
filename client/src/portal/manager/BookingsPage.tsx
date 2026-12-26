import { useState } from 'react'
import { api } from '../../api'
import { PillLink } from '../../components/PillLink'
import { named, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import type { Booking, Page } from '../operator/work'
import { managerPath, useStaff } from '../staff'
import { Button, DataTable, PageHead, Panel, SearchBox, Tabs, TextLink } from '../ui'

const statuses = ['all', 'queued', 'scheduled', 'in_progress', 'completed', 'cancelled'] as const

function BookingList({ query }: { query: string }) {
  const { t, label } = useStaff()
  const { date, clock } = useDates()
  const [pages, setPages] = useState(1)
  const { data, error, reload } = useLoad(`bookings ${pages} ${query}`, async () => {
    const items: Booking[] = []
    let next: number | null = null
    for (let page = 0; page < pages; page++) {
      const answer: Page<Booking> = await api('GET', `/bookings?newest=true&limit=50${query}${next ? `&cursor=${next}` : ''}`)
      items.push(...answer.items)
      next = answer.next_cursor
      if (!next) break
    }
    return { items, next }
  })
  if (!data) return <Waiting error={error} reload={reload} />
  if (data.items.length === 0) return <p className="py-4 text-sm">{t('No booking found.', 'कोई बुकिंग नहीं मिली।')}</p>

  return (
    <>
      <DataTable
        rows={data.items}
        rowKey={(booking) => booking.id}
        columns={[
          { label: t('Booking', 'बुकिंग'), value: (booking) => `BK-${booking.id}` },
          { label: t('Farmer', 'किसान'), value: (booking) => booking.farmer.name },
          { label: t('Village', 'गाँव'), value: (booking) => booking.farmer.village },
          { label: t('Work', 'काम'), value: (booking) => label(booking.service) },
          { label: t('Date', 'तारीख़'), value: (booking) => date(booking.start_at ?? booking.requested_date) },
          { label: t('Time', 'समय'), value: (booking) => (booking.start_at && booking.end_at ? `${clock(booking.start_at)} - ${clock(booking.end_at)}` : '-') },
          { label: t('Machines', 'मशीनें'), value: (booking) => booking.resources.map(({ name }) => name).join(', ') || '-', wrap: true },
          { label: t('Status', 'स्थिति'), value: (booking) => named(booking.status), look: 'status' },
        ]}
        actions={(booking) => <TextLink to={managerPath(`bookings/${booking.id}`)}>{t('View', 'देखें')}</TextLink>}
      />
      {data.next && (
        <Button look="plain" onClick={() => setPages(pages + 1)}>
          {t('Show more', 'और दिखाएँ')}
        </Button>
      )}
    </>
  )
}

export function BookingsPage() {
  const { t, label } = useStaff()
  const [status, setStatus] = useState<(typeof statuses)[number]>('all')
  const [search, setSearch] = useState('')
  const query = `${status === 'all' ? '' : `&status=${status}`}${search && `&search=${encodeURIComponent(search)}`}`

  return (
    <>
      <PageHead title={t('Bookings', 'बुकिंग')} body={t('Every booking, from the queue to the finished job', 'हर बुकिंग, कतार से पूरे काम तक')}>
        <PillLink href={managerPath('bookings/new')}>{t('New booking', 'नई बुकिंग')}</PillLink>
      </PageHead>
      <Tabs value={status} onChange={setStatus} options={statuses.map((value) => ({ value, label: value === 'all' ? t('All', 'सभी') : label(named(value)) }))} />
      <Panel index={1}>
        <SearchBox label={t('Search farmer, village or booking', 'किसान, गाँव या बुकिंग खोजें')} onSearch={setSearch} />
        <BookingList key={query} query={query} />
      </Panel>
    </>
  )
}
