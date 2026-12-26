import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { breakdownMessage, rainMessage } from '../farmerMessages'
import { addDays, todayInIndia, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { isHire, type Booking, type Page } from '../operator/work'
import { managerPath, plural, useStaff } from '../staff'
import { DataTable, FarmerMessage, Input, PageHead, Panel, PanelTitle, StaffForm } from '../ui'

/** Moves bookings back to the queue: those of a rainy day, with `?machine=` all that need a broken machine, or with `?late` those nobody started. */
export function RainPage() {
  const { t, label } = useStaff()
  const { when, date, span } = useDates()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const machine = params.get('machine')
  const isLate = params.has('late')
  const [day, setDay] = useState(() => addDays(todayInIndia(), 1))
  /** Bookings the manager unticked because their field is still dry. */
  const [dry, setDry] = useState<number[]>([])
  const { data, error, reload } = useLoad<Page<Booking>>(`/bookings?status=scheduled&limit=100&${isLate ? 'late=true' : machine ? `equipment_id=${machine}` : `from=${day}&to=${day}`}`)
  const { send, busy, failure } = useSend()
  const affected = data?.items ?? []
  const code = affected[0]?.meter?.equipment ?? ''
  const moving = affected.filter(({ id }) => !dry.includes(id))

  async function move({ reason }: Record<string, string>) {
    if (await send('/bookings/requeue', { booking_ids: moving.map(({ id }) => id), reason })) navigate(managerPath('queue'))
    else reload()
  }

  return (
    <>
      <PageHead title={isLate ? t('Not started: move bookings', 'शुरू नहीं हुए: बुकिंग आगे बढ़ाएँ') : machine ? t(`Breakdown: move bookings of ${code}`, `ख़राबी: ${code} की बुकिंग आगे बढ़ाएँ`) : t('Rain: move bookings', 'बारिश: बुकिंग आगे बढ़ाएँ')} body={t('Send affected bookings back to the queue without losing their place', 'बुकिंग कतार में वापस भेजें, नंबर वही रहेगा')} />
      <Panel index={1}>
        {!machine && !isLate && (
          <div className="mb-5 max-w-xs">
            <Input name="date" type="date" label={t('Date', 'तारीख़')} value={day} min={todayInIndia()} onChange={(value) => value && setDay(value)} />
          </div>
        )}
        {!data ? (
          <Waiting error={error} reload={reload} />
        ) : affected.length === 0 ? (
          <p className="text-sm">{isLate ? t('Every planned job was started.', 'हर तय काम शुरू हुआ।') : machine ? t('No booking is waiting for this machine.', 'इस मशीन पर कोई बुकिंग नहीं है।') : t('No booking is planned on this day.', 'इस दिन कोई बुकिंग तय नहीं है।')}</p>
        ) : (
          <DataTable
            rows={affected}
            rowKey={(booking) => booking.id}
            columns={[
              {
                label: t('Move', 'आगे बढ़ाएँ'),
                value: (booking) => `BK-${booking.id}`,
                show: (booking) => (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2">
                    <input type="checkbox" className="size-5 accent-orange" checked={moving.includes(booking)} onChange={(event) => setDry(event.target.checked ? dry.filter((id) => id !== booking.id) : [...dry, booking.id])} />
                    BK-{booking.id}
                  </label>
                ),
              },
              { label: t('Farmer', 'किसान'), value: (booking) => booking.farmer.name },
              { label: t('Village', 'गाँव'), value: (booking) => booking.farmer.village },
              { label: t('Work', 'काम'), value: (booking) => label(booking.service) },
              { label: t('Time', 'समय'), value: (booking) => `${(machine || isLate) && !isHire(booking) ? `${date(booking.start_at!)}, ` : ''}${span(booking.start_at!, booking.end_at!)}` },
              { label: t('Becomes free', 'क्या खाली होगा'), value: (booking) => booking.resources.map(({ name }) => name).join(', '), wrap: true },
              { label: t('Received', 'कब आया'), value: (booking) => when(booking.received_at) },
            ]}
          />
        )}
      </Panel>
      {moving.length > 0 && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel index={2}>
            <StaffForm submit={t(`Move ${plural(moving.length, 'booking')}`, `${moving.length} बुकिंग आगे बढ़ाएँ`)} busy={busy} onSubmit={move} onCancel={() => navigate(-1)}>
              <div className="@md:col-span-2">
                <Input name="reason" label={t('Reason', 'कारण')} defaultValue={isLate ? t('Work was not started', 'काम शुरू नहीं हुआ') : machine ? t(`${code} broke down`, `${code} ख़राब हो गई`) : t('Rain, field too wet', 'बारिश, खेत गीला है')} maxLength={500} />
              </div>
            </StaffForm>
            <div className="mt-4">
              <Problem error={failure} />
            </div>
          </Panel>
          <Panel index={3}>
            <PanelTitle>{t('Tell each farmer', 'हर किसान को बताएँ')}</PanelTitle>
            <div className="space-y-5">
              {moving.map((booking) => (
                <FarmerMessage key={booking.id} phone={booking.farmer.phone} text={(machine ? breakdownMessage : rainMessage)(booking)} />
              ))}
            </div>
          </Panel>
        </div>
      )}
    </>
  )
}
