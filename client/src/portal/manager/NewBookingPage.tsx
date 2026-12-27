import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api } from '../../api'
import { formatMoney } from '../../rates'
import { crops as cropNames, parsePhone } from '../../requestForm'
import { Posters, Ticket, type OfficeBooking } from '../farmer/booking'
import { districtOptions, fieldText, findByPhone, type District, type FarmerField, type FarmerProfile } from '../farmer/farmer'
import { HirePicker } from '../farmer/HirePicker'
import { MAX_TOGETHER, useMachineNames } from '../farmer/machineNames'
import { TimePicker } from '../farmer/TimePicker'
import { addDays, todayInIndia, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Booking } from '../operator/work'
import { managerPath, useStaff } from '../staff'
import { Button, Facts, Input, Note, PageHead, Panel, PanelTitle, StaffForm, Tabs, TextLink } from '../ui'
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

type QueueProps = { machines: Service[]; field: FarmerField; crop: string; rates: Rate[]; groups: Group[]; groupId: string; setGroupId: (id: string) => void; request: Request | null; followUp?: number; onBooked: (bookings: Booking[]) => void }

/** Work without a time yet, or at the rate of a group. The machines and time are given later from the queue. */
function QueueForm({ machines, field, crop, rates, groups, groupId, setGroupId, request, followUp, onBooked }: QueueProps) {
  const { t, label } = useStaff()
  const { when } = useDates()
  const names = useMachineNames()
  const { send, busy, failure } = useSend()
  const kinds = [...new Set(machines)]
  const offered = kinds.length === 1 ? groups.filter(({ service }) => service === kinds[0]) : [] // a group agreed a rate for one kind of work
  const group = offered.find(({ id }) => String(id) === groupId)
  const received = group?.received_at ?? request?.received_at

  return (
    <Panel index={2}>
      <PanelTitle>{t('Add to the queue', 'कतार में जोड़ें')}</PanelTitle>
      <StaffForm
        submit={t('Add to queue', 'कतार में जोड़ें')}
        busy={busy}
        onSubmit={async ({ date }) => {
          const made = await send<{ items: Booking[] }>('/bookings/together', {
            field_id: field.id,
            services: machines,
            requested_date: date,
            crop,
            ...(request && { request_id: request.id }),
            ...(group && { group_id: group.id }),
            ...(followUp && { follow_up_id: followUp }),
          })
          if (made) onBooked(made.items)
        }}
      >
        <Input name="date" type="date" label={t('Date wanted', 'कब चाहिए')} defaultValue={request?.wanted_date && request.wanted_date >= todayInIndia() ? request.wanted_date : addDays(todayInIndia(), 1)} min={todayInIndia()} />
        {offered.length > 0 && (
          <Input name="group" label={t('Group', 'समूह')} value={group ? groupId : ''} onChange={setGroupId} optional options={[{ value: '', label: t('None', 'कोई नहीं') }, ...offered.map((item) => ({ value: String(item.id), label: item.name }))]} />
        )}
      </StaffForm>
      <div className="mt-4">
        <Facts
          items={[
            [t('Machines', 'मशीनें'), names(machines)],
            ...kinds.map((kind): [string, string] => {
              const { basis, rate } = rates.find(({ service }) => service === kind)!
              return [`${t('Rate', 'दर')}, ${label(kind)}`, `${formatMoney(group?.agreed_rate ?? rate)} / ${label(basis)}`]
            }),
            [t('Request came in', 'अनुरोध का समय'), received ? when(received) : t('Now', 'अभी')],
          ]}
        />
      </div>
      <p className="mt-3 text-sm text-muted">{t('The final bill uses what is recorded on the day.', 'पक्का बिल उस दिन दर्ज काम से बनता है।')}</p>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}

type FormProps = Start & { startGroup: string; startService?: Service; startField: string; followUp?: number }

/** The person may be new, so the farmer and the field are saved first. Then the same machines, times and prices follow as in the farmer portal. */
function BookingForm({ rates, districts, groups, request, farmer: startFarmer, startGroup, startService, startField, followUp }: FormProps) {
  const { t, label } = useStaff()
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
  const [machines, setMachines] = useState<string[]>([groups.find(({ id }) => String(id) === startGroup)?.service ?? startService ?? asked ?? 'tractor'])
  const [type, setType] = useState<'hour' | 'hire' | 'acre' | 'queue'>(startGroup ? 'queue' : 'hour')
  const [saving, setSaving] = useState(false)
  const [booked, setBooked] = useState<Booking[] | null>(null)

  const digits = parsePhone(phone)
  const lookup = useLoad(`farmer ${digits}`, () => findByPhone(digits))
  const farmer = lookup.data
  const fields = farmer?.fields ?? []
  const chosen = fieldId || (fields.length > 0 ? String(fields[0].id) : newField)
  const field = fields.find(({ id }) => String(id) === chosen)

  const factor = Number((farmer?.district ?? districts.find(({ id }) => String(id) === district))?.acres_per_bigha ?? 0)
  const usedUnit = factor ? unit : 'acre'
  const acres = Number(size) * (usedUnit === 'acre' ? 1 : factor)
  const cropNow = crop || field?.crop || crops.find((name) => name.toLowerCase() === request?.crop?.toLowerCase()) || crops[0]
  const wanted = services.filter((service) => machines.includes(service)).flatMap((service) => machines.filter((machine) => machine === service)) as Service[]

  async function save(values: Record<string, string>) {
    const saved = farmer ?? (await send<FarmerProfile>('/farmers', { name: values.name, phone: digits ?? phone, village: values.village, district_id: Number(district) }))
    if (!saved) return
    const place = await send<FarmerField>(`/farmers/${saved.id}/fields`, { crop: cropNow, input_area: size, unit: usedUnit, ...(values.field_name && { name: values.field_name }) })
    if (place) setFieldId(String(place.id))
    lookup.reload() // what was saved is found again, so trying once more does not repeat it
  }

  if (booked) {
    return (
      <Panel>
        <p role="status" className="mb-4 text-lg font-semibold">
          {booked[0].start_at ? t('Booked. The machines and operators are held.', 'बुक हो गया। मशीनें और ऑपरेटर तय हो गए।') : t('Added to the queue.', 'कतार में जुड़ गया।')}
        </p>
        <div className="space-y-4">
          {booked.map((booking) => (
            <div key={booking.id}>
              {booking.start_at ? <Ticket booking={booking} /> : <span className="font-semibold">{label(booking.service)}. </span>}
              <TextLink to={managerPath(`bookings/${booking.id}`)}>{t(`Open BK-${booking.id}`, `BK-${booking.id} खोलें`)}</TextLink>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <Button look="plain" onClick={() => setBooked(null)}>
            {t('Book another', 'एक और बुक करें')}
          </Button>
        </div>
      </Panel>
    )
  }

  const cropInput = <Input name="crop" label={t('Crop this time', 'इस बार की फ़सल')} value={cropNow} onChange={setCrop} options={[...new Set([...(field ? [field.crop] : []), cropNow, ...crops])].map((value) => ({ value, label: label(value) }))} />
  const office: OfficeBooking | undefined = farmer ? { farmerId: farmer.id, requestId: request?.id, body: { crop: cropNow, ...(followUp && wanted.includes('straw_reaper') && { follow_up_id: followUp }) }, firstDay: request?.wanted_date ?? undefined } : undefined

  return (
    <>
      <Panel index={1}>
        <PanelTitle>{t('Farmer and field', 'किसान और खेत')}</PanelTitle>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
          {field && cropInput}
        </div>
        {!field && digits && lookup.data !== undefined && (
          <div className="mt-4">
            <StaffForm
              submit={t('Save and see free times', 'सहेजें और खाली समय देखें')}
              busy={busy || saving}
              onSubmit={(values) => {
                setSaving(true)
                void save(values).finally(() => setSaving(false))
              }}
              onCancel={() => navigate(-1)}
            >
              {!farmer && (
                <>
                  <Input name="name" label={t('Name', 'नाम')} defaultValue={request?.name ?? ''} maxLength={100} />
                  <Input name="village" label={t('Village', 'गाँव')} defaultValue={request?.village ?? ''} maxLength={100} />
                  <Input name="district" label={t('District', 'ज़िला')} value={district} onChange={setDistrict} options={districtOptions(districts)} />
                </>
              )}
              {cropInput}
              <Input name="field_name" label={t('Name or place of the field', 'खेत का नाम या जगह')} hint={t('Such as "near the well".', 'जैसे "कुएँ के पास"।')} maxLength={100} optional />
              <Input name="size" type="number" label={t('Field size', 'खेत का आकार')} value={size} onChange={setSize} min={0.01} max={99999} step={0.01} hint={acres ? `= ${acres.toFixed(2)} ${t('acres', 'एकड़')}` : undefined} />
              <Input name="unit" label={t('Unit', 'इकाई')} value={usedUnit} onChange={(value) => setUnit(value as typeof unit)} options={(factor ? ['bigha', 'acre'] : ['acre']).map((value) => ({ value, label: label(value) }))} />
            </StaffForm>
          </div>
        )}
        {digits && lookup.data !== undefined && !farmer?.has_account && (
          <p className="mt-4 text-sm text-muted">{t('This farmer has no account. The bill is made when the work is finished, without an approval, and they pay in cash or online with your help.', 'इस किसान का खाता नहीं है। काम पूरा होते ही बिना मंज़ूरी के बिल बनेगा, और वे नकद या आपकी मदद से ऑनलाइन भुगतान करेंगे।')}</p>
        )}
        <div className="mt-4 empty:hidden">
          <Problem error={failure ?? lookup.error} />
        </div>
      </Panel>

      <Panel index={2}>
        <PanelTitle>{t('Machines', 'मशीनें')}</PanelTitle>
        <p className="mb-3 text-sm text-muted">{t(`Tap every machine the farmer needs, up to ${MAX_TOGETHER} together.`, `किसान को जो मशीनें चाहिए उन्हें दबाएँ, एक साथ ${MAX_TOGETHER} तक।`)}</p>
        <Posters value={machines} onChange={setMachines} withTool={false} />
        <p className="mt-5 mb-2 text-sm font-semibold">{t('How to book?', 'कैसे बुक करना है?')}</p>
        <Tabs
          value={type}
          onChange={setType}
          options={[
            { value: 'hour', label: t('By the hour', 'घंटे से') },
            { value: 'hire', label: t('By days (weeks, months)', 'दिनों से (हफ़्ते, महीने)') },
            { value: 'acre', label: t('By the acre', 'एकड़ से') },
            { value: 'queue', label: t('Queue, no time yet', 'कतार, समय बाद में') },
          ]}
        />
      </Panel>

      {!field || !office ? (
        <Note>{t('Fill in the farmer and field first. Then you see the free times and prices.', 'पहले किसान और खेत भरें। फिर खाली समय और दाम दिखेंगे।')}</Note>
      ) : type === 'queue' ? (
        <QueueForm machines={wanted} field={field} crop={cropNow} rates={rates} groups={groups} groupId={groupId} setGroupId={setGroupId} request={request} followUp={wanted.includes('straw_reaper') ? followUp : undefined} onBooked={setBooked} />
      ) : type === 'hire' ? (
        <HirePicker key={field.id} machines={wanted} field={field} office={office} onBooked={setBooked} />
      ) : (
        <TimePicker key={`${type} ${field.id}`} type={type} machines={wanted} field={field} office={office} onBooked={setBooked} />
      )}
    </>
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
      {data ? <BookingForm {...data} startGroup={groupId ?? ''} startService={services.find((name) => name === params.get('service'))} startField={fieldId ?? ''} followUp={Number(followUp) || undefined} /> : <Waiting error={error} reload={reload} />}
    </>
  )
}
