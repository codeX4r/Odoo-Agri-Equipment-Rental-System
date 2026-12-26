import { useState } from 'react'
import { useNavigate } from 'react-router'
import { requeueBookings } from '../actions'
import { addDays, fromInputDate, today, toInputDate } from '../data'
import { messageText } from '../messages'
import { farmerOf, queueOf } from '../rules'
import { clock, managerPath, plural, useStaff } from '../staff'
import { DataTable, FarmerMessage, Input, PageHead, Panel, PanelTitle, StaffForm } from '../ui'

export function RainPage() {
  const { data, save, t, day } = useStaff()
  const navigate = useNavigate()
  const [date, setDate] = useState(addDays(today, 1))
  /** Bookings the manager unticked because their field is still dry. */
  const [dry, setDry] = useState<number[]>([])
  const affected = data.bookings.filter((booking) => booking.date === date && booking.status === 'Scheduled')
  const moving = affected.filter((booking) => !dry.includes(booking.id)).map((booking) => booking.id)
  const newQueue = queueOf(requeueBookings(data, moving, ''))
  const first = affected.find((booking) => moving.includes(booking.id))

  function move({ reason }: Record<string, string>) {
    save(requeueBookings(data, moving, reason), ['Returned to queue', 'कतार में वापस भेजा'], moving.map((id) => `BK-${id}`).join(', '), `Reason: ${reason}`)
    navigate(managerPath('queue'))
  }

  return (
    <>
      <PageHead
        title={t('Rain: move bookings', 'बारिश: बुकिंग आगे बढ़ाएँ')}
        body={t('Send affected bookings back to the queue without losing their place', 'बुकिंग कतार में वापस भेजें, नंबर वही रहेगा')}
      />
      <Panel index={1}>
        <div className="mb-5 max-w-xs">
          <Input name="date" type="date" label={t('Date', 'तारीख़')} value={toInputDate(date)} min={toInputDate(today)} max="2027-12-31" onChange={(value) => value && setDate(fromInputDate(value))} />
        </div>
        <DataTable
          key={date}
          rows={affected}
          rowKey={(booking) => booking.id}
          columns={[
            {
              label: t('Move', 'आगे बढ़ाएँ'),
              value: (booking) => `BK-${booking.id}`,
              show: (booking) => (
                <label className="flex min-h-11 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-5 accent-orange"
                    checked={moving.includes(booking.id)}
                    onChange={(event) => setDry(event.target.checked ? dry.filter((id) => id !== booking.id) : [...dry, booking.id])}
                  />
                  BK-{booking.id}
                </label>
              ),
            },
            { label: t('Farmer', 'किसान'), value: (booking) => farmerOf(data, booking.farmer_id).name },
            { label: t('Village', 'गाँव'), value: (booking) => farmerOf(data, booking.farmer_id).village },
            { label: t('Time', 'समय'), value: (booking) => `${clock(booking.start)}–${clock(booking.end)}` },
            { label: t('Becomes free', 'क्या खाली होगा'), value: (booking) => [booking.tractor, booking.drill, booking.operator].filter(Boolean).join(', ') },
            { label: t('Received', 'कब आया'), value: (booking) => day(booking.received_at) },
            { label: t('New place', 'नया नंबर'), value: (booking) => newQueue.findIndex((item) => item.id === booking.id) + 1 || '-' },
          ]}
        />
      </Panel>
      {first && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel index={2}>
            <StaffForm submit={t(`Move ${plural(moving.length, 'booking')}`, `${moving.length} बुकिंग आगे बढ़ाएँ`)} onSubmit={move} onCancel={() => navigate(-1)}>
              <div className="@md:col-span-2">
                <Input name="reason" label={t('Reason', 'कारण')} defaultValue={t('Rain, field too wet', 'बारिश, खेत गीला है')} hint={t('A message for each farmer is added to Messages.', 'हर किसान का संदेश "संदेश" पेज में जुड़ जाएगा।')} />
              </div>
            </StaffForm>
          </Panel>
          <Panel index={3}>
            <PanelTitle>{t(`Message for ${farmerOf(data, first.farmer_id).name}`, `${farmerOf(data, first.farmer_id).name} के लिए संदेश`)}</PanelTitle>
            <FarmerMessage text={messageText(data, { farmer_id: first.farmer_id, kind: 'rain', ref: `BK-${first.id}` })} />
          </Panel>
        </div>
      )}
    </>
  )
}
