import { PillLink } from '../../components/PillLink'
import { farmerOf } from '../rules'
import { clock, managerPath, useStaff } from '../staff'
import { DataTable, PageHead, Panel, TextLink } from '../ui'

export function BookingsPage() {
  const { data, t, label, day } = useStaff()

  return (
    <>
      <PageHead title={t('Bookings', 'बुकिंग')} body={t('Every booking, from the queue to the finished job', 'हर बुकिंग, कतार से पूरे काम तक')}>
        <PillLink href={managerPath('bookings/new')}>{t('New booking', 'नई बुकिंग')}</PillLink>
      </PageHead>
      <Panel index={1}>
        <DataTable
          rows={data.bookings.toReversed()}
          rowKey={(booking) => booking.id}
          search={t('Search farmer or booking', 'किसान या बुकिंग खोजें')}
          filters={[t('Work', 'काम'), t('Status', 'स्थिति')]}
          exportName="bookings"
          columns={[
            { label: t('Booking', 'बुकिंग'), value: (booking) => `BK-${booking.id}` },
            { label: t('Farmer', 'किसान'), value: (booking) => farmerOf(data, booking.farmer_id).name },
            { label: t('Village', 'गाँव'), value: (booking) => farmerOf(data, booking.farmer_id).village },
            { label: t('Work', 'काम'), value: (booking) => label(booking.service) },
            { label: t('Date', 'तारीख़'), value: (booking) => day(booking.date) },
            { label: t('Time', 'समय'), value: (booking) => (booking.start === undefined ? '-' : `${clock(booking.start)}–${clock(booking.end)}`) },
            { label: t('Machines', 'मशीनें'), value: (booking) => [booking.tractor, booking.drill, booking.operator].filter(Boolean).join(', ') || '-' },
            { label: t('Status', 'स्थिति'), value: (booking) => booking.status, look: 'status' },
          ]}
          actions={(booking) => <TextLink to={managerPath(`bookings/${booking.id}`)}>{t('View', 'देखें')}</TextLink>}
        />
      </Panel>
    </>
  )
}
