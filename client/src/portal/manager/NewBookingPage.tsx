import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api } from '../../api'
import { formatMoney } from '../../rates'
import { crops as cropNames, parsePhone } from '../../requestForm'
import { districtOptions, fieldText, findByPhone, type District, type FarmerField, type FarmerProfile } from '../farmer/farmer'
import { addDays, todayInIndia, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { managerPath, useStaff } from '../staff'
import { Facts, Input, PageHead, Panel, PanelTitle, StaffForm } from '../ui'
import { services, type Group, type Rate, type Request, type Service } from './office'

const crops = cropNames.map((crop) => crop[0].toUpperCase() + crop.slice(1))
const newField = 'new'

/** What the form needs before it can open. */
async function loadStart(requestId: string | null, farmerId: string | null) {
  const [rates, districts, groups, request, farmer] = await Promise.all([
    api<{ items: Rate[] }>('GET', '/rates'),
    api<{ items: District[] }>('GET', '/districts'),
    api<{ items: Group[] }>('GET', '/groups'),
    requestId ? api<Request>('GET', `/requests/${requestId}`) : null,
    farmerId ? api<FarmerProfile>('GET', `/farmers/${farmerId}`) : null,
  ])
  return { rates: rates.items, districts: districts.items, groups: groups.items, request, farmer }
}
type Start = Awaited<ReturnType<typeof loadStart>>

type FormProps = Start & { startGroup: string; startService?: Service; startField: string; followUp: string | null }

/** The person may be new, so the farmer and the field are saved first, and then the booking. */
function BookingForm({ rates, districts, groups, request, farmer: startFarmer, startGroup, startService, startField, followUp }: FormProps) {
  const { t, label } = useStaff()
  const { when } = useDates()
  const navigate = useNavigate()
  const { send, busy, failure } = useSend()
  const asked = services.find((name) => name === request?.machine)
  const [phone, setPhone] = useState(startFarmer?.phone ?? request?.phone ?? '')
  const [fieldId, setFieldId] = useState(startField || String(request?.field_id ?? ''))
  const [crop, setCrop] = useState('')
  const [size, setSize] = useState(request?.input_area ?? '')
  const [unit, setUnit] = useState<'bigha' | 'acre'>(request?.unit ?? 'bigha')
  const [district, setDistrict] = useState(String(districts.find(({ name }) => name === request?.district)?.id ?? districts[0]?.id ?? ''))
  const [groupId, setGroupId] = useState(startGroup)
  const [service, setService] = useState<Service>(groups.find(({ id }) => String(id) === startGroup)?.service ?? startService ?? asked ?? 'seed_drill')
  const [saving, setSaving] = useState(false)

  const digits = parsePhone(phone)
  const lookup = useLoad(`farmer ${digits}`, () => findByPhone(digits))
  const farmer = lookup.data
  const fields = farmer?.fields ?? []
  const chosen = fieldId || (fields.length > 0 ? String(fields[0].id) : newField)
  const field = fields.find(({ id }) => String(id) === chosen)

  const factor = Number((farmer?.district ?? districts.find(({ id }) => String(id) === district))?.acres_per_bigha ?? 0)
  const acres = field ? Number(field.area_acres) : Number(size) * (unit === 'acre' ? 1 : factor)
  const group = groups.find(({ id }) => String(id) === groupId)
  const { basis, rate: standardRate } = rates.find((item) => item.service === service)!
  const rate = group?.agreed_rate ?? standardRate
  const received = group?.received_at ?? request?.received_at

  async function save(values: Record<string, string>) {
    const saved = farmer ?? (await send<FarmerProfile>('/farmers', { name: values.name, phone: digits ?? phone, village: values.village, district_id: Number(district) }))
    if (!saved) return
    const place = field ?? (await send<FarmerField>(`/farmers/${saved.id}/fields`, { crop: values.crop, input_area: size, unit, ...(values.field_name && { name: values.field_name }) }))
    if (place) {
      const booking = await send<{ id: number }>('/bookings', {
        field_id: place.id,
        service,
        requested_date: values.date,
        crop: values.crop,
        ...(request && { request_id: request.id }),
        ...(group && { group_id: group.id }),
        ...(followUp && service === 'straw_reaper' && { follow_up_id: Number(followUp) }),
      })
      if (booking) return navigate(managerPath(`bookings/${booking.id}`))
      setFieldId(String(place.id))
    }
    lookup.reload() // a farmer or field that was saved is found again, so trying once more does not repeat it
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[1fr_24rem]">
      <Panel index={1}>
        <StaffForm
          submit={t('Add to queue', 'कतार में जोड़ें')}
          busy={busy || saving || (lookup.data === undefined && !lookup.error)}
          onSubmit={(values) => {
            setSaving(true)
            void save(values).finally(() => setSaving(false))
          }}
          onCancel={() => navigate(-1)}
        >
          <Input
            name="phone"
            type="tel"
            label={t('Phone', 'फ़ोन')}
            value={phone}
            onChange={(value) => {
              setPhone(value)
              setFieldId('')
            }}
            hint={farmer ? t(`Saved farmer: ${farmer.name}, ${farmer.village}`, `सहेजा किसान: ${farmer.name}, ${farmer.village}`) : digits ? t('New number. Add the farmer below.', 'नया नंबर। नीचे किसान जोड़ें।') : t('10 digits', '10 अंक')}
          />
          {!farmer && (
            <>
              <Input name="name" label={t('Name', 'नाम')} defaultValue={request?.name ?? ''} maxLength={100} />
              <Input name="village" label={t('Village', 'गाँव')} defaultValue={request?.village ?? ''} maxLength={100} />
              <Input name="district" label={t('District', 'ज़िला')} value={district} onChange={setDistrict} options={districtOptions(districts)} />
            </>
          )}
          {fields.length > 0 && (
            <Input
              name="field"
              label={t('Field', 'खेत')}
              value={chosen}
              onChange={(value) => {
                setFieldId(value)
                setCrop('')
              }}
              options={[
                ...fields.map((item) => ({ value: String(item.id), label: `${fieldText(item, label)}, ${item.input_area} ${label(item.unit)} = ${item.area_acres} ${t('acres', 'एकड़')}` })),
                { value: newField, label: t('Add another field', 'दूसरा खेत जोड़ें') },
              ]}
            />
          )}
          <Input
            name="crop"
            label={t('Crop this time', 'इस बार की फ़सल')}
            value={crop || field?.crop || crops.find((name) => name.toLowerCase() === request?.crop?.toLowerCase()) || crops[0]}
            onChange={setCrop}
            options={[...new Set([...(field ? [field.crop] : []), ...crops])].map((value) => ({ value, label: label(value) }))}
          />
          {!field && (
            <>
              <Input name="field_name" label={t('Name or place of the field', 'खेत का नाम या जगह')} hint={t('Such as "near the well".', 'जैसे "कुएँ के पास"।')} maxLength={100} optional />
              <Input name="size" type="number" label={t('Field size', 'खेत का आकार')} value={size} onChange={setSize} min={0.01} max={99999} step={0.01} hint={acres ? `= ${acres.toFixed(2)} ${t('acres', 'एकड़')}` : undefined} />
              <Input name="unit" label={t('Unit', 'इकाई')} value={unit} onChange={(value) => setUnit(value as typeof unit)} options={['bigha', 'acre'].map((value) => ({ value, label: label(value) }))} />
            </>
          )}
          <Input
            name="service"
            label={t('Work', 'काम')}
            value={service}
            onChange={(value) => {
              setService(value as Service)
              setGroupId('')
            }}
            options={services.map((value) => ({ value, label: label(value) }))}
          />
          <Input name="date" type="date" label={t('Date wanted', 'कब चाहिए')} defaultValue={request?.wanted_date && request.wanted_date >= todayInIndia() ? request.wanted_date : addDays(todayInIndia(), 1)} min={todayInIndia()} />
          <Input
            name="group"
            label={t('Group', 'समूह')}
            value={groupId}
            onChange={setGroupId}
            optional
            options={[{ value: '', label: t('None', 'कोई नहीं') }, ...groups.filter((item) => item.service === service).map((item) => ({ value: String(item.id), label: item.name }))]}
          />
        </StaffForm>
        <div className="mt-4">
          <Problem error={failure ?? lookup.error} />
        </div>
      </Panel>

      <Panel index={2} className="bg-sand p-4 sm:p-5">
        <PanelTitle>{t('Summary', 'सारांश')}</PanelTitle>
        <Facts
          items={[
            [t('Work', 'काम'), label(service)],
            [t('Field', 'खेत'), acres ? `${acres.toFixed(2)} ${t('acres', 'एकड़')}` : '-'],
            [t('Rate', 'दर'), `${formatMoney(rate)} / ${label(basis)}`],
            [t('Estimate', 'अनुमान'), basis === 'acre' && acres ? formatMoney(String(Math.round(acres * Number(rate)))) : t('By hours worked', 'काम के घंटों से')],
            [t('Request came in', 'अनुरोध का समय'), received ? when(received) : t('Now', 'अभी')],
          ]}
        />
        <p className="mt-3 text-sm text-muted">{t('The final bill uses what is recorded on the day.', 'पक्का बिल उस दिन दर्ज काम से बनता है।')}</p>
      </Panel>
    </div>
  )
}

export function NewBookingPage() {
  const { t } = useStaff()
  const [params] = useSearchParams()
  const [requestId, farmerId, groupId, fieldId, followUp] = ['request', 'farmer', 'group', 'field', 'follow_up'].map((name) => params.get(name))
  const { data, error, reload } = useLoad(`new booking ${requestId} ${farmerId}`, () => loadStart(requestId, farmerId))

  return (
    <>
      <PageHead title={t('New booking', 'नई बुकिंग')} body={requestId ? t(`From request RQ-${requestId}${data?.request?.note ? `: ${data.request.note}` : ''}`, `अनुरोध RQ-${requestId} से`) : t('The phone number finds a saved farmer', 'फ़ोन नंबर से सहेजा किसान मिल जाता है')} />
      {data ? <BookingForm {...data} startGroup={groupId ?? ''} startService={services.find((name) => name === params.get('service'))} startField={fieldId ?? ''} followUp={followUp} /> : <Waiting error={error} reload={reload} />}
    </>
  )
}
