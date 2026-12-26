import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { api } from '../../api'
import { addDays, dayInIndia, fromLocalTime, todayInIndia, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { isHire } from '../operator/work'
import { managerPath, useStaff } from '../staff'
import { DataTable, Input, Note, PageHead, Panel, PanelTitle, StaffForm } from '../ui'
import { reasonLabels, type BookingDetails, type Options, type Resource } from './office'

const hourIn = (time: string) => new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })

/** Starts with the time already booked, or the first morning the farmer wanted. */
function firstTime({ booking, travel_minutes }: BookingDetails) {
  if (booking.start_at && booking.end_at) {
    const travel = String((Date.parse(booking.start_at) - Date.parse(booking.leave_at!)) / 60_000)
    return { date: dayInIndia(booking.start_at), last: dayInIndia(booking.end_at), start: hourIn(booking.start_at), end: hourIn(booking.end_at), travel }
  }
  const earliest = Date.now() < Date.parse(fromLocalTime(`${todayInIndia()}T06:00`)) ? todayInIndia() : addDays(todayInIndia(), 1)
  const date = booking.requested_date > earliest ? booking.requested_date : earliest
  const last = addDays(date, (booking.units ?? 1) * (booking.basis === 'month' ? 30 : 7) - 1)
  return { date, last, start: '06:00', end: '10:00', travel: String(travel_minutes) }
}

function AssignForm({ details, reload }: { details: BookingDetails; reload: () => void }) {
  const { booking } = details
  const { t, label } = useStaff()
  const { span } = useDates()
  const navigate = useNavigate()
  const { send, busy, failure } = useSend()
  const [time, setTime] = useState(() => firstTime(details))
  const [changedTravel, setChangedTravel] = useState(!!booking.start_at)
  const [picked, setPicked] = useState<Record<string, string>>(() => Object.fromEntries(booking.resources.map(({ id, kind }) => [kind, String(id)])))

  const hire = isHire(booking) // whole days, so the hours do not matter
  const isValid = time.date && time.travel !== '' && (hire ? time.last >= time.date : time.start && time.end && time.end > time.start)
  const times = { start_at: fromLocalTime(`${time.date}T${hire ? '06:00' : time.start}`), end_at: fromLocalTime(hire ? `${time.last}T18:00` : `${time.date}T${time.end}`), travel_minutes: time.travel }
  const options = useLoad<Options | null>(`options ${booking.id} ${isValid ? Object.values(times).join() : ''}`, async () => {
    if (!isValid) return null
    return api<Options>('GET', `/bookings/${booking.id}/options?${new URLSearchParams(times)}`)
  })
  const data = options.data
  const freeOf = (kind: string) => data?.resources.filter((resource) => resource.kind === kind && !resource.reason) ?? []
  /** The chosen one while it is free, otherwise the first free one whose service is not late. */
  const choiceOf = (kind: string) => freeOf(kind).find(({ id }) => String(id) === picked[kind]) ?? freeOf(kind).find(({ service_hours_left: left }) => left === null || left > 0) ?? freeOf(kind)[0]
  const chosen = data?.needs.map(choiceOf) ?? []
  const isReady = chosen.length > 0 && chosen.every(Boolean)
  const needsReason = booking.status === 'queued' && (data?.waiting_longer ?? 0) > 0
  const serviceLate = chosen.filter((resource) => resource && resource.service_hours_left !== null && resource.service_hours_left <= 0)
  const taken = data?.resources.filter((resource) => resource.reason) ?? []

  const why = ({ reason, booking: other }: Resource) =>
    other ? `BK-${other.id} ${other.farmer}, ${span(other.busy_from, other.busy_until)}${reason === 'booked' ? '' : ` (${label(reasonLabels[reason!])})`}` : label(reasonLabels[reason!])

  async function assign({ reason }: Record<string, string>) {
    const saved = await send(`/bookings/${booking.id}/schedule`, {
      ...times,
      travel_minutes: changedTravel ? Number(time.travel) : undefined, // the server then uses the time of the village
      resource_ids: chosen.map((resource) => resource!.id),
      ...(needsReason && { early_reason: reason }),
    })
    if (saved) return navigate(managerPath(`bookings/${booking.id}`))
    options.reload() // someone else may have taken a machine meanwhile
    reload()
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel index={1}>
        <StaffForm submit={t('Assign', 'तय करें')} busy={busy || !isReady} onSubmit={assign} onCancel={() => navigate(-1)}>
          <Input name="date" type="date" label={hire ? t('First day', 'पहला दिन') : t('Date', 'तारीख़')} value={time.date} min={todayInIndia()} onChange={(date) => setTime({ ...time, date })} />
          <Input name="travel" type="number" label={t('Travel each way (minutes)', 'एक तरफ़ का सफ़र (मिनट)')} value={time.travel} min={0} max={240} step={5} hint={details.travel_saved ? t(`Usual time to ${booking.farmer.village}. The machine is held for the drive too.`, `${booking.farmer.village} का सामान्य समय। सफ़र में भी मशीन बुक रहती है।`) : t(`No time is saved for ${booking.farmer.village}. The one you enter is remembered.`, `${booking.farmer.village} का समय अभी नहीं लिखा है। जो आप लिखेंगे, वह याद रहेगा।`)}
            onChange={(travel) => {
              setTime({ ...time, travel })
              setChangedTravel(true)
            }}
          />
          {hire ? (
            <Input name="last" type="date" label={t('Last day', 'आख़िरी दिन')} value={time.last} min={time.date} hint={t('Paid by whole weeks or months. The machines are also kept for the days to return and maintenance.', 'पूरे हफ़्ते या महीने का किराया लगता है। वापसी और रखरखाव के दिनों में भी मशीन रुकी रहती है।')} onChange={(last) => setTime({ ...time, last })} />
          ) : (
            <>
              <Input name="start" type="time" label={t('Start', 'शुरू')} value={time.start} onChange={(start) => setTime({ ...time, start })} />
              <Input name="end" type="time" label={t('End', 'ख़त्म')} value={time.end} hint={isValid ? undefined : t('The end must be after the start.', 'ख़त्म होने का समय शुरू के बाद का होना चाहिए।')} onChange={(end) => setTime({ ...time, end })} />
            </>
          )}
          {data?.needs.map((kind) => (
            <Input
              key={kind}
              name={kind}
              label={label(kind)}
              value={String(choiceOf(kind)?.id ?? '')}
              onChange={(id) => setPicked({ ...picked, [kind]: id })}
              options={freeOf(kind).length ? freeOf(kind).map(({ id, name, service_hours_left: left }) => ({ value: String(id), label: left !== null && left <= 0 ? `${name} · ${t('service late', 'सर्विस में देर')}` : name })) : [{ value: '', label: t('None free at this time', 'इस समय कोई खाली नहीं') }]}
            />
          ))}
          {serviceLate.map((resource) => (
            <p key={resource!.id} role="status" className="rounded-lg border-2 border-error bg-white px-4 py-3 text-sm font-semibold text-error @md:col-span-2">
              {t(`The service of ${resource!.name} is ${-resource!.service_hours_left!} engine hours late. It may break down in the field. Choose another machine if you can.`, `${resource!.name} की सर्विस ${-resource!.service_hours_left!} घंटे देर से है। खेत में ख़राब हो सकती है। हो सके तो दूसरी मशीन चुनें।`)}
            </p>
          ))}
          {needsReason && (
            <div className="@md:col-span-2">
              <Input
                name="reason"
                label={t('Reason for serving early', 'पहले देने का कारण')}
                hint={t(`${data!.waiting_longer} asked earlier for the same work. The reason is saved in the history.`, `इसी काम के लिए ${data!.waiting_longer} ने पहले माँगा था। कारण इतिहास में दर्ज होगा।`)}
                maxLength={500}
              />
            </div>
          )}
        </StaffForm>
        <div className="mt-4">
          <Problem error={failure ?? options.error} />
        </div>
      </Panel>
      <div className="grid gap-4">
        <Note>{t('Machine and operator are saved together or not at all. Nobody else can book them for this time.', 'मशीन और ऑपरेटर साथ में तय होते हैं, या कुछ भी नहीं। इस समय के लिए इन्हें कोई और बुक नहीं कर सकता।')}</Note>
        {taken.length > 0 && (
          <Panel index={2}>
            <PanelTitle>{t('Not free at this time', 'इस समय खाली नहीं')}</PanelTitle>
            <DataTable
              rows={taken}
              rowKey={(resource) => resource.id}
              columns={[
                { label: t('Name', 'नाम'), value: (resource) => resource.name },
                { label: t('Why', 'क्यों'), value: why, wrap: true },
              ]}
            />
          </Panel>
        )}
      </div>
    </div>
  )
}

export function AssignPage() {
  const { id } = useParams()
  const { t, label } = useStaff()
  const { data, error, reload } = useLoad<BookingDetails>(`/bookings/${id}`)
  if (!data) return <Waiting error={error} reload={reload} />
  const { booking } = data

  return (
    <>
      <PageHead title={t('Assign booking', 'बुकिंग को मशीन दें')} body={`BK-${booking.id} · ${booking.farmer.name} · ${booking.farmer.village} · ${label(booking.service)} · ${booking.field.area_acres} ${t('acres', 'एकड़')}`} />
      {booking.status === 'queued' || booking.status === 'scheduled' ? <AssignForm details={data} reload={reload} /> : <Note>{t('This booking can no longer be scheduled.', 'इस बुकिंग को अब तय नहीं किया जा सकता।')}</Note>}
    </>
  )
}
