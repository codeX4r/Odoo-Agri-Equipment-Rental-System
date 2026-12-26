import { fieldText, type FarmerProfile } from '../farmer/farmer'
import { todayInIndia, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Booking } from '../operator/work'
import { useStaff } from '../staff'
import { Input, Panel, PanelTitle, StaffForm } from '../ui'
import { services } from './office'

/** Corrects a waiting booking. Its place in the queue stays, because the time of the request stays. */
export function EditBooking({ booking, onSaved, onCancel }: { booking: Booking; onSaved: () => void; onCancel: () => void }) {
  const { t, label } = useStaff()
  const farmer = useLoad<FarmerProfile>(`/farmers/${booking.farmer.id}`)
  const { send, busy, failure } = useSend()
  if (!farmer.data) return <Waiting error={farmer.error} reload={farmer.reload} />

  async function save({ field, service, requested_date, crop }: Record<string, string>) {
    const changes = {
      ...(Number(field) !== booking.field.id && { field_id: Number(field) }),
      ...(service && service !== booking.service && { service }),
      ...(requested_date !== booking.requested_date && { requested_date }),
      ...(crop !== booking.field.crop && { crop }),
    }
    if (Object.keys(changes).length === 0) return onCancel()
    if (await send(`/bookings/${booking.id}/change`, changes)) onSaved()
  }

  return (
    <Panel>
      <PanelTitle>{t('Change booking', 'बुकिंग बदलें')}</PanelTitle>
      <StaffForm submit={t('Save changes', 'बदलाव सहेजें')} busy={busy} onSubmit={save} onCancel={onCancel}>
        <Input name="field" label={t('Field', 'खेत')} defaultValue={booking.field.id} options={farmer.data.fields.map((field) => ({ value: String(field.id), label: `${fieldText(field, label)}, ${field.area_acres} ${t('acres', 'एकड़')}` }))} />
        <Input name="crop" label={t('Crop this time', 'इस बार की फ़सल')} defaultValue={booking.field.crop} maxLength={50} />
        {!booking.group && <Input name="service" label={t('Work', 'काम')} defaultValue={booking.service} options={services.map((value) => ({ value, label: label(value) }))} hint={t('Other work gets the standard rate of today.', 'दूसरे काम पर आज की सामान्य दर लगेगी।')} />}
        <Input name="requested_date" type="date" label={t('Date wanted', 'कब चाहिए')} defaultValue={booking.requested_date < todayInIndia() ? todayInIndia() : booking.requested_date} min={todayInIndia()} />
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}
