import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { assignBooking } from '../actions'
import { fromInputDate, today, toInputDate, type Booking, type Slot } from '../data'
import { farmerOf, fieldOf, findConflicts, freeOptions, queueOf, resourcesFor } from '../rules'
import { acres, clock, managerPath, useStaff } from '../staff'
import { DataTable, Input, Note, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'

const hourOptions = Array.from({ length: 15 }, (_, index) => ({ value: String(index + 6), label: clock(index + 6) }))

/** A rough length for a new slot. The manager can change it. */
const usualHours = 4

function AssignForm({ booking }: { booking: Booking }) {
  const { data, save, t, label } = useStaff()
  const navigate = useNavigate()
  const [slot, setSlot] = useState<Slot>(() => {
    const time = { date: booking.date, start: 6, end: 6 + usualHours }
    return freeOptions(data, booking, time)[0] ?? { ...time, tractor: '', operator: '' }
  })
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState<Slot | null>(null)

  const { machines, drills, operators } = resourcesFor(data, booking.service)
  const earlier = queueOf(data).slice(0, queueOf(data).findIndex((item) => item.id === booking.id))
  const conflicts = tried ? findConflicts(data, booking.id, tried) : []
  const change = (part: Partial<Slot>) => {
    setSlot({ ...slot, ...part })
    setTried(null)
  }

  function assign(chosen: Slot) {
    setTried(chosen)
    if (findConflicts(data, booking.id, chosen).length > 0) return

    const resources = [chosen.tractor, chosen.drill, chosen.operator].filter(Boolean).join(', ')
    const details = `${chosen.date} ${clock(chosen.start)}, ${resources}${reason && `. Served early: ${reason}`}`
    save(assignBooking(data, booking.id, chosen), ['Assigned booking', 'बुकिंग को मशीन दी'], `BK-${booking.id}`, details)
    navigate(managerPath(`bookings/${booking.id}`))
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel index={1}>
        <StaffForm submit={t('Assign', 'तय करें')} onSubmit={() => assign(slot)} onCancel={() => navigate(-1)}>
          <div className="@md:col-span-2">
            <Input name="date" type="date" label={t('Date', 'तारीख़')} value={toInputDate(slot.date)} min={toInputDate(today)} max="2027-12-31" onChange={(value) => value && change({ date: fromInputDate(value) })} />
          </div>
          <Input name="start" label={t('Start', 'शुरू')} options={hourOptions.slice(0, -1)} value={String(slot.start)} onChange={(value) => change({ start: Number(value), end: Math.max(slot.end, Number(value) + 1) })} />
          <Input name="end" label={t('End', 'ख़त्म')} options={hourOptions.filter(({ value }) => Number(value) > slot.start)} value={String(slot.end)} onChange={(value) => change({ end: Number(value) })} />
          <Input name="tractor" label={t('Machine', 'मशीन')} options={machines.map(({ code }) => ({ value: code, label: code }))} value={slot.tractor} onChange={(tractor) => change({ tractor })} />
          {drills.length > 0 && <Input name="drill" label={t('Seed drill', 'सीड ड्रिल')} options={drills.map((value) => ({ value, label: value }))} value={slot.drill ?? ''} onChange={(drill) => change({ drill })} />}
          <Input name="operator" label={t('Operator', 'ऑपरेटर')} options={operators.map(({ code, name }) => ({ value: code, label: `${code} ${name}` }))} value={slot.operator} onChange={(operator) => change({ operator })} />
          {earlier.length > 0 && (
            <div className="@md:col-span-2">
              <Input
                name="reason"
                label={t('Reason for serving early', 'पहले देने का कारण')}
                value={reason}
                onChange={setReason}
                hint={t(`${earlier.length} earlier in the queue. The reason goes in the activity log.`, `कतार में ${earlier.length} इनसे पहले हैं। कारण गतिविधि लॉग में दर्ज होगा।`)}
              />
            </div>
          )}
        </StaffForm>
      </Panel>

      {conflicts.length > 0 && tried ? (
        <Panel key={JSON.stringify(tried)} className="border-l-8 border-error bg-white p-4 sm:p-5">
          <div role="alert">
            <PanelTitle>{t('Already reserved', 'पहले से बुक है')}</PanelTitle>
            <p className="mb-3 text-sm">
              {t(`Nothing was saved. BK-${booking.id} keeps its place in the queue.`, `कुछ सहेजा नहीं गया। कतार में BK-${booking.id} का नंबर वही है।`)}
            </p>
          </div>
          <DataTable
            rows={conflicts}
            rowKey={(other) => other.id}
            columns={[
              { label: t('Busy with', 'किस काम में'), value: (other) => `BK-${other.id} ${label(other.service)}` },
              { label: t('Farmer', 'किसान'), value: (other) => farmerOf(data, other.farmer_id).name },
              { label: t('Time', 'समय'), value: (other) => `${clock(other.start)}–${clock(other.end)}` },
              { label: t('Uses', 'मशीनें'), value: (other) => [other.tractor, other.drill, other.operator].filter(Boolean).join(', '), wrap: true },
            ]}
          />
          <h3 className="mt-5 mb-1 font-semibold">{t('Free at the same time', 'उसी समय खाली')}</h3>
          <DataTable
            rows={freeOptions(data, booking, tried).slice(0, 3)}
            rowKey={(option) => option.tractor}
            columns={[
              { label: t('Machine', 'मशीन'), value: (option) => option.tractor },
              ...(drills.length > 0 ? [{ label: t('Drill', 'ड्रिल'), value: (option: Slot) => option.drill ?? '-' }] : []),
              { label: t('Operator', 'ऑपरेटर'), value: (option) => option.operator },
            ]}
            actions={(option) =>
              earlier.length > 0 && !reason ? (
                <span className="py-3">{t('Write the reason first', 'पहले कारण लिखें')}</span>
              ) : (
                <TextButton onClick={() => assign(option)}>{t('Use this', 'यह चुनें')}</TextButton>
              )
            }
          />
        </Panel>
      ) : (
        <Note>{t('Machine, drill and operator are saved together or not at all. Travel time is a sample of 30 minutes.', 'मशीन, ड्रिल और ऑपरेटर साथ में तय होते हैं, या कुछ भी नहीं। सफ़र का समय नमूने के तौर पर 30 मिनट है।')}</Note>
      )}
    </div>
  )
}

export function AssignPage() {
  const { data, t, label } = useStaff()
  const { id } = useParams()
  // The booking leaves the queue when it is saved, just before this page closes.
  const [booking] = useState(() => queueOf(data).find((item) => item.id === Number(id)))
  if (!booking) return <Navigate to={managerPath('queue')} replace />

  const farmer = farmerOf(data, booking.farmer_id)
  const area = `${acres(fieldOf(data, booking.field_id).area_acres)} ${t('acres', 'एकड़')}`

  return (
    <>
      <PageHead title={t('Assign booking', 'बुकिंग को मशीन दें')} body={`BK-${booking.id} · ${farmer.name} · ${farmer.village} · ${label(booking.service)} · ${area}`} />
      <AssignForm booking={booking} />
    </>
  )
}
