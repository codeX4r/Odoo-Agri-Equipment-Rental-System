import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { formatRupees } from '../../rates'
import { crops as cropNames, parseFieldSize, parsePhone } from '../../requestForm'
import { addBooking, addFarmer, addField, nextId } from '../actions'
import { addDays, fromInputDate, nowText, today, toInputDate, toTime, type Data } from '../data'
import { farmerByPhone, queueOf, rateOf, toAcres } from '../rules'
import { acres, managerPath, useStaff } from '../staff'
import { Facts, Input, PageHead, Panel, PanelTitle, StaffForm } from '../ui'

const services = ['rotavator', 'seed_drill', 'harvester', 'straw_reaper']
const crops = cropNames.map((crop) => crop[0].toUpperCase() + crop.slice(1))

/** The person may be new, so the farmer and field are saved together with the booking. */
export function NewBookingPage() {
  const { data, save, t, label, day } = useStaff()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const request = data.requests.find((item) => item.id === Number(params.get('request')))
  const startFarmer = data.farmers.find((item) => item.id === Number(params.get('farmer')))

  const [phone, setPhone] = useState(startFarmer?.phone ?? request?.phone ?? '')
  const [fieldId, setFieldId] = useState(params.get('field') ?? '')
  const [size, setSize] = useState('')
  const [unit, setUnit] = useState('bigha')
  const [district, setDistrict] = useState('Indore')
  const [service, setService] = useState(request?.need.toLowerCase().includes('seed drill') ? 'seed_drill' : 'rotavator')
  const [groupId, setGroupId] = useState('')
  const [problem, setProblem] = useState('')

  const farmer = farmerByPhone(data, phone)
  const fields = data.fields.filter((field) => field.farmer_id === farmer?.id)
  const field = fields.find((item) => String(item.id) === fieldId) ?? (fieldId === 'new' ? undefined : fields[0])
  const newSize = parseFieldSize(size)
  const area = field?.area_acres ?? (newSize ? toAcres(data, farmer?.district ?? district, newSize, unit) : 0)
  const groups = data.groups.filter((group) => group.service === service)
  const group = groups.find((item) => String(item.id) === groupId)
  const { basis, rate: standardRate } = rateOf(data, service)
  const rate = group?.agreed_rate ?? standardRate
  const received = group?.received_at ?? request?.received_at ?? nowText
  const place = queueOf(data).filter((booking) => toTime(booking.received_at) <= toTime(received)).length + 1

  function book(values: Record<string, string>) {
    if (!farmer && !parsePhone(phone)) return setProblem(t('Enter a 10-digit mobile number.', '10 अंकों का मोबाइल नंबर लिखें।'))
    if (!field && !newSize) return setProblem(t('Enter the field size as a number, for example 3.2.', 'खेत का आकार अंक में लिखें, जैसे 3.2।'))

    let next: Data = data
    const farmer_id = farmer?.id ?? nextId(data.farmers)
    if (!farmer) next = addFarmer(next, { name: values.name, phone, village: values.village, district })
    const field_id = field?.id ?? nextId(next.fields)
    if (!field) next = addField(next, farmer_id, { crop: values.crop, input_area: newSize!, unit })

    const id = nextId(next.bookings)
    next = addBooking(next, { farmer_id, field_id, service, date: fromInputDate(values.date), group: group?.id, request_id: request?.id })
    save(next, ['Added to queue', 'कतार में जोड़ा'], `BK-${id}`, `${label(service)}, ${acres(area)} acres`)
    navigate(managerPath(`bookings/${id}`))
  }

  return (
    <>
      <PageHead
        title={t('New booking', 'नई बुकिंग')}
        body={request ? t(`From request RQ-${request.id}: ${request.need}`, `अनुरोध RQ-${request.id} से: ${request.need}`) : t('The phone number finds a saved farmer', 'फ़ोन नंबर से सहेजा किसान मिल जाता है')}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[1fr_24rem]">
        <Panel index={1}>
          <StaffForm submit={t('Add to queue', 'कतार में जोड़ें')} onSubmit={book} onCancel={() => navigate(-1)}>
            <Input
              name="phone"
              type="tel"
              label={t('Phone', 'फ़ोन')}
              value={phone}
              onChange={(value) => {
                setPhone(value)
                setFieldId('')
                setProblem('')
              }}
              hint={farmer ? t(`Saved farmer: ${farmer.name}, ${farmer.village}`, `सहेजा किसान: ${farmer.name}, ${farmer.village}`) : t('New number. Add the farmer below.', 'नया नंबर। नीचे किसान जोड़ें।')}
            />
            {!farmer && (
              <>
                <Input name="name" label={t('Name', 'नाम')} />
                <Input name="village" label={t('Village', 'गाँव')} />
                <Input name="district" label={t('District', 'ज़िला')} value={district} onChange={setDistrict} options={data.districts.map(({ name }) => ({ value: name, label: name }))} />
              </>
            )}
            {fields.length > 0 && (
              <Input
                name="field"
                label={t('Field', 'खेत')}
                value={field ? String(field.id) : 'new'}
                onChange={setFieldId}
                options={[
                  ...fields.map((item) => ({ value: String(item.id), label: `${label(item.crop)}, ${item.input_area} ${label(item.unit)} = ${acres(item.area_acres)} ${t('acres', 'एकड़')}` })),
                  { value: 'new', label: t('Add another field', 'दूसरा खेत जोड़ें') },
                ]}
              />
            )}
            {!field && (
              <>
                <Input name="crop" label={t('Crop', 'फ़सल')} options={crops.map((value) => ({ value, label: label(value) }))} />
                <Input name="size" label={t('Field size', 'खेत का आकार')} value={size} onChange={setSize} hint={newSize ? `= ${acres(area)} ${t('acres', 'एकड़')}` : undefined} />
                <Input name="unit" label={t('Unit', 'इकाई')} value={unit} onChange={setUnit} options={['bigha', 'acre'].map((value) => ({ value, label: label(value) }))} />
              </>
            )}
            <Input name="service" label={t('Work', 'काम')} value={service} onChange={setService} options={services.map((value) => ({ value, label: label(value) }))} />
            <Input name="date" type="date" label={t('Date wanted', 'कब चाहिए')} defaultValue={toInputDate(addDays(today, 3))} min={toInputDate(today)} max="2027-12-31" />
            <Input
              name="group"
              label={t('Group', 'समूह')}
              value={groupId}
              onChange={setGroupId}
              optional
              options={[{ value: '', label: t('None', 'कोई नहीं') }, ...groups.map((item) => ({ value: String(item.id), label: item.name }))]}
            />
            <p role="alert" className="font-semibold text-error @md:col-span-2">
              {problem}
            </p>
          </StaffForm>
        </Panel>

        <Panel index={2} className="bg-sand p-4 sm:p-5">
          <PanelTitle>{t('Summary', 'सारांश')}</PanelTitle>
          <Facts
            items={[
              [t('Work', 'काम'), label(service)],
              [t('Field', 'खेत'), area ? `${acres(area)} ${t('acres', 'एकड़')}` : '-'],
              [t('Rate', 'दर'), `${formatRupees(rate)} / ${label(basis)}`],
              [t('Estimate', 'अनुमान'), basis === 'acre' && area ? formatRupees(area * rate) : t('By hours worked', 'काम के घंटों से')],
              [t('Request came in', 'अनुरोध का समय'), day(received)],
              [t('Place in queue', 'कतार में नंबर'), place],
            ]}
          />
          <p className="mt-3 text-sm text-muted">{t('The final bill uses what is recorded on the day.', 'पक्का बिल उस दिन दर्ज काम से बनता है।')}</p>
        </Panel>
      </div>
    </>
  )
}
