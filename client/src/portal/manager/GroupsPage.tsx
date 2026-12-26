import { useState } from 'react'
import { formatRupees } from '../../rates'
import { addBooking, nextId } from '../actions'
import { addDays, fromInputDate, nowText, today, toInputDate, type Booking, type Group } from '../data'
import { farmerOf, fieldOf, rateOf } from '../rules'
import { acres, clock, managerPath, useStaff } from '../staff'
import { Button, DataTable, Facts, Input, Note, PageHead, Panel, PanelTitle, StaffForm, Tabs, TextLink } from '../ui'

function NewGroup({ onDone }: { onDone: (id: number) => void }) {
  const { data, save, t, label } = useStaff()

  function add(values: Record<string, string>) {
    const id = nextId(data.groups)
    const code = `GR-${String(id).padStart(2, '0')}`
    const group: Group = {
      id,
      code,
      name: values.name,
      contact_farmer_id: Number(values.contact),
      families: Number(values.families),
      service: values.service,
      agreed_rate: Number(values.rate),
      received_at: nowText,
    }
    save({ ...data, groups: [...data.groups, group] }, ['Set group rate', 'समूह की दर तय की'], code, `${label(group.service)} ${formatRupees(group.agreed_rate)}`)
    onDone(id)
  }

  return (
    <Panel>
      <PanelTitle>{t('New group', 'नया समूह')}</PanelTitle>
      <StaffForm submit={t('Save group', 'समूह सहेजें')} onSubmit={add} onCancel={() => onDone(0)}>
        <Input name="name" label={t('Group name', 'समूह का नाम')} />
        <Input name="contact" label={t('Contact farmer', 'संपर्क किसान')} options={data.farmers.map(({ id, name, village }) => ({ value: String(id), label: `${name}, ${village}` }))} />
        <Input name="families" type="number" label={t('Families', 'परिवार')} min={2} step={1} defaultValue={10} />
        <Input name="service" label={t('Work', 'काम')} defaultValue="seed_drill" options={['seed_drill', 'rotavator', 'harvester', 'straw_reaper'].map((value) => ({ value, label: label(value) }))} />
        <Input name="rate" type="number" label={t('Agreed rate (₹)', 'तय दर (₹)')} min={1} defaultValue={850} />
      </StaffForm>
    </Panel>
  )
}

export function GroupsPage() {
  const { data, save, t, label, day } = useStaff()
  const [groupId, setGroupId] = useState(data.groups[0].id)
  const [form, setForm] = useState<'group' | 'farmer' | null>(null)
  const group = data.groups.find((item) => item.id === groupId)!
  const members = data.bookings.filter((booking) => booking.group === group.id && booking.status !== 'Cancelled')
  const contact = farmerOf(data, group.contact_farmer_id)
  const { basis, rate } = rateOf(data, group.service)
  const missing = group.families - members.length
  const freeFields = data.fields.filter((field) => !members.some((booking) => booking.field_id === field.id))
  const estimate = (booking: Booking) => (basis === 'acre' ? fieldOf(data, booking.field_id).area_acres * booking.rate : 0)

  function addMember({ field, date }: Record<string, string>) {
    const { id: field_id, farmer_id } = fieldOf(data, Number(field))
    const ref = `BK-${nextId(data.bookings)}`
    save(addBooking(data, { farmer_id, field_id, service: group.service, date: fromInputDate(date), group: group.id }), ['Added to group', 'समूह में जोड़ा'], ref, group.name)
    setForm(null)
  }

  return (
    <>
      <PageHead title={t('Groups', 'समूह')} body={t('One request for many families, with one agreed rate', 'कई परिवारों का एक अनुरोध, एक तय दर')}>
        <Button onClick={() => setForm('group')}>{t('New group', 'नया समूह')}</Button>
      </PageHead>
      {form === 'group' && (
        <NewGroup
          onDone={(id) => {
            if (id) setGroupId(id)
            setForm(null)
          }}
        />
      )}
      {data.groups.length > 1 && (
        <Tabs value={String(group.id)} onChange={(id) => setGroupId(Number(id))} options={data.groups.map(({ id, name }) => ({ value: String(id), label: name }))} />
      )}
      <Panel key={group.id} index={1}>
        <PanelTitle>
          {group.name} · {group.code}
        </PanelTitle>
        <Facts
          items={[
            [t('Contact', 'संपर्क'), `${contact.name}, ${contact.phone}`],
            [t('Families', 'परिवार'), group.families],
            [t('Work', 'काम'), label(group.service)],
            [t('Received', 'कब आया'), day(group.received_at)],
            [t('Agreed rate', 'तय दर'), `${formatRupees(group.agreed_rate)} / ${label(basis)} (${t('standard', 'सामान्य')} ${formatRupees(rate)})`],
          ]}
        />
      </Panel>
      <Panel key={`members-${group.id}`} index={2}>
        <PanelTitle action={<Button onClick={() => setForm('farmer')}>{t('Add farmer', 'किसान जोड़ें')}</Button>}>
          {t(`Farmers added: ${members.length} of ${group.families}`, `जुड़े किसान: ${group.families} में से ${members.length}`)}
        </PanelTitle>
        {form === 'farmer' && (
          <div className="my-4 rounded-card border border-dashed border-ink p-4">
            <StaffForm submit={t('Add to group', 'समूह में जोड़ें')} onSubmit={addMember} onCancel={() => setForm(null)}>
              <Input
                name="field"
                label={t('Farmer and field', 'किसान और खेत')}
                options={freeFields.map((field) => ({ value: String(field.id), label: `${farmerOf(data, field.farmer_id).name}, ${label(field.crop)} ${acres(field.area_acres)} ${t('acres', 'एकड़')}` }))}
              />
              <Input name="date" type="date" label={t('Date wanted', 'कब चाहिए')} defaultValue={toInputDate(addDays(today, 3))} min={toInputDate(today)} max="2027-12-31" />
            </StaffForm>
          </div>
        )}
        <DataTable
          rows={members}
          rowKey={(booking) => booking.id}
          columns={[
            { label: t('Farmer', 'किसान'), value: (booking) => farmerOf(data, booking.farmer_id).name },
            { label: t('Booking', 'बुकिंग'), value: (booking) => `BK-${booking.id}` },
            { label: t('Acres', 'एकड़'), value: (booking) => acres(fieldOf(data, booking.field_id).area_acres), right: true },
            { label: t('Slot', 'समय'), value: (booking) => (booking.start === undefined ? day(booking.date) : `${day(booking.date)}, ${clock(booking.start)}–${clock(booking.end)}`) },
            ...(basis === 'acre' ? [{ label: t('Estimate', 'अनुमान'), value: estimate, look: 'money' as const }] : []),
            { label: t('Status', 'स्थिति'), value: (booking) => booking.status, look: 'status' },
          ]}
          actions={(booking) => <TextLink to={managerPath(`bookings/${booking.id}`)}>{t('View', 'देखें')}</TextLink>}
        />
        {missing > 0 && (
          <div className="mt-4">
            <Note>{t(`${missing} families still need a name, phone and field before they can be booked.`, `${missing} परिवारों का नाम, फ़ोन और खेत अभी बाकी है।`)}</Note>
          </div>
        )}
      </Panel>
    </>
  )
}
