import { useState } from 'react'
import { api } from '../../api'
import { addDays, dayInIndia, fromLocalTime, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { isHire, type Booking } from '../operator/work'
import { useStaff } from '../staff'
import { Input, Note, Panel, PanelTitle, StaffForm } from '../ui'
import type { Machine, Options } from './office'

const hourIn = (time: number) => new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })

/** What is free from now until the planned end, or for three more hours when that has passed. */
async function loadFree(booking: Booking) {
  const now = Date.now()
  const end = Math.max(Date.parse(booking.end_at!), now + 3 * 3_600_000)
  const until = !isHire(booking) && end - now > 20 * 3_600_000 ? now + 3 * 3_600_000 : end // the work was planned for a later day
  const [options, machines] = await Promise.all([
    api<Options>('GET', `/bookings/${booking.id}/options?${new URLSearchParams({ start_at: new Date(now).toISOString(), end_at: new Date(until).toISOString(), travel_minutes: '0' })}`),
    api<{ items: Machine[] }>('GET', '/equipment'),
  ])
  const kind = booking.resources.find(({ name }) => name === booking.meter!.equipment)!.kind
  const free = options.resources.filter((resource) => resource.kind === kind && !resource.reason && resource.name !== booking.meter!.equipment)
  return { until, free: free.map((resource) => ({ ...resource, meter: machines.items.find(({ code }) => code === resource.name)?.meter_hours ?? '0' })) }
}

/** The machine broke down in the middle of the job. Both readings are needed, so every hour is billed once. */
export function SwapMachine({ booking, onSaved, onCancel }: { booking: Booking; onSaved: () => void; onCancel: () => void }) {
  const { t } = useStaff()
  const { data, error, reload } = useLoad(`swap ${booking.id}`, () => loadFree(booking))
  const { send, busy, failure } = useSend()
  const [picked, setPicked] = useState('')
  if (!data) return <Waiting error={error} reload={reload} />

  const old = booking.meter!
  const next = data.free.find(({ id }) => String(id) === picked) ?? data.free[0]
  if (!next) return <Note>{t(`No other machine is free now. The operator can finish with the acres done so far and choose to do the rest later, or stop the work if nothing was done. The farmer keeps the place in the queue.`, `अभी कोई दूसरी मशीन खाली नहीं है। ऑपरेटर जितने एकड़ हुए उतना दर्ज करके बाकी काम बाद के लिए रख सकते हैं, या कुछ न हुआ हो तो काम रोक सकते हैं। किसान का नंबर वही रहेगा।`)}</Note>

  async function save({ old_meter_end, new_meter_start, until }: Record<string, string>) {
    if (isHire(booking)) {
      // The new machine stays until the last day of the hire.
      if (await send(`/bookings/${booking.id}/swap`, { resource_id: next.id, old_meter_end, new_meter_start, until: new Date(data!.until).toISOString() })) onSaved()
      else reload()
      return
    }
    const today = dayInIndia(Date.now())
    const tonight = fromLocalTime(`${today}T${until}`)
    // Late in the evening the end can be after midnight.
    const end = Date.parse(tonight) > Date.now() ? tonight : fromLocalTime(`${addDays(today, 1)}T${until}`)
    if (await send(`/bookings/${booking.id}/swap`, { resource_id: next.id, old_meter_end, new_meter_start, until: end })) onSaved()
    else reload()
  }

  return (
    <Panel>
      <PanelTitle>{t(`Finish this job with another machine instead of ${old.equipment}`, `${old.equipment} की जगह दूसरी मशीन से काम पूरा करें`)}</PanelTitle>
      <StaffForm key={next.id} submit={t('Change machine', 'मशीन बदलें')} busy={busy} onSubmit={save} onCancel={onCancel}>
        <Input name="machine" label={t('New machine', 'नई मशीन')} value={String(next.id)} onChange={setPicked} options={data.free.map(({ id, name }) => ({ value: String(id), label: name }))} />
        {!isHire(booking) && <Input name="until" type="time" label={t('Needed until', 'कब तक चाहिए')} defaultValue={hourIn(data.until)} />}
        <Input name="old_meter_end" type="number" label={t(`Meter of ${old.equipment} when it stopped`, `रुकते समय ${old.equipment} का मीटर`)} hint={t(`Last reading: ${old.last_reading}. Ask the operator.`, `पिछली रीडिंग: ${old.last_reading}। ऑपरेटर से पूछें।`)} min={Number(old.last_reading)} step={0.01} />
        <Input name="new_meter_start" type="number" label={t(`Meter of ${next.name} at the start`, `शुरू में ${next.name} का मीटर`)} defaultValue={Number(next.meter)} min={Number(next.meter)} step={0.01} />
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}
