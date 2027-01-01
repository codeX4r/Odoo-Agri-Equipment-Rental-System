import { useDisconnected, usePortalSend } from '../../offline/usePortal'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { addDays, todayInIndia, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { services, type Service } from '../manager/office'
import type { Booking } from '../operator/work'
import { useStaff } from '../staff'
import { Button, Input, Note, PageHead, Panel, PanelTitle, StaffForm, Tabs, TextButton, TextLink } from '../ui'
import { Posters, Ticket } from './booking'
import { MAX_TOGETHER, useMachineNames } from './machineNames'
import { fieldText, useMyFarmer, type FarmerField } from './farmer'
import { NewProfile } from './NewProfile'
import { HirePicker } from './HirePicker'
import { TimePicker } from './TimePicker'

/** For tools, large fields and days without a free time. The office calls back. */
function AskForm({ machines, note, field, onSent }: { machines: string[]; note?: string; field: FarmerField; onSent: (id: number) => void }) {
  const { t } = useStaff()
  const names = useMachineNames()
  const { send, busy, failure } = useSend()
  const queue = usePortalSend(-field.id, JSON.stringify([field.id, field.crop, field.area_acres]))
  if (queue.rows.some(row => row.body.machine === machines[0])) return (
    <Note>{t('Request saved on this device. Waiting for the office to receive it.', 'अनुरोध इस डिवाइस पर सहेजा गया है। दफ़्तर तक पहुँचना बाकी है।')}</Note>
  )

  return (
    <>
      <StaffForm
        submit={t('Send request', 'अनुरोध भेजें')}
        look="plain"
        busy={busy || queue.busy}
        onSubmit={async ({ wanted_date, note }) => {
          const text = [machines.length > 1 && names(machines as Service[]), note].filter(Boolean).join('. ').slice(0, 500) // the office needs the full list
          const body = { field_id: field.id, machine: machines[0], wanted_date, ...(text && { note: text }) }
          if (queue.enabled) return queue.save('request', body, undefined, result => onSent(result.id))
          const saved = await send<{ id: number }>('/me/rentals/requests', body)
          if (saved) onSent(saved.id)
        }}
      >
        <Input name="wanted_date" type="date" label={t('When?', 'कब?')} defaultValue={addDays(todayInIndia(), 1)} min={todayInIndia()} />
        <Input name="note" label={t('Which time suits you, or anything else (optional)', 'कौन सा समय ठीक है, या और कुछ (ज़रूरी नहीं)')} defaultValue={note} maxLength={500} optional />
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure ?? queue.failure} />
      </div>
    </>
  )
}

export function FarmerRequestPage() {
  const { t, label } = useStaff()
  const offline = useDisconnected()
  const [params] = useSearchParams()
  const { farmer, isNew, error, reload } = useMyFarmer()
  const isPump = params.get('machine') === 'water_pump' // suggested with the weather, and asked for like any tool
  const [machines, setMachines] = useState([isPump ? 'tool' : (params.get('machine') ?? 'tractor')])
  const [fieldId, setFieldId] = useState(params.get('field'))
  const [type, setType] = useState<'hour' | 'hire' | 'acre'>(params.get('type') === 'acre' ? 'acre' : 'hour')
  const [asking, setAsking] = useState(false)
  const [sent, setSent] = useState<number | null>(null)
  const [booked, setBooked] = useState<Booking[] | null>(null)
  if (isNew) return <NewProfile onSaved={reload} />
  if (!farmer) return <Waiting error={error} reload={reload} />

  const field = farmer.fields.find(({ id }) => String(id) === fieldId) ?? farmer.fields[0]
  const chosen = services.filter((service) => machines.includes(service)).flatMap((service) => machines.filter((machine) => machine === service)) as Service[]
  const canChoose = chosen.length > 0 // a tool is asked for, not booked
  const again = (
    <div className="mt-4 flex flex-wrap items-center gap-5">
      <TextLink to="/portal/farmer/bookings">{t('See my bookings', 'मेरी बुकिंग देखें')}</TextLink>
      <Button
        look="plain"
        onClick={() => {
          setSent(null)
          setBooked(null)
          setAsking(false)
        }}
      >
        {t('Book another', 'एक और बुक करें')}
      </Button>
    </div>
  )

  return (
    <>
      <PageHead title={t('Book a machine', 'मशीन बुक करें')} body={t('Book by the hour, by days or by the acre, and see when machines are free.', 'घंटे, दिन या एकड़ से बुक करें और देखें मशीन कब खाली है।')} />
      {booked ? (
        <Panel>
          <p role="status" className="mb-4 text-lg font-semibold">
            {t('Your time is booked.', 'आपका समय बुक हो गया।')}
          </p>
          <div className="space-y-4">
            {booked.map((booking) => (
              <Ticket key={booking.id} booking={booking} />
            ))}
          </div>
          {again}
        </Panel>
      ) : sent ? (
        <Panel>
          <p role="status" className="text-lg font-semibold">
            {t(`We have your request. Its number is RQ-${sent}. We will call you to fix the time.`, `आपका अनुरोध मिल गया। नंबर RQ-${sent} है। समय तय करने के लिए हम फ़ोन करेंगे।`)}
          </p>
          {again}
        </Panel>
      ) : !field ? (
        <Note>
          {t('Add your field first, so we know its size.', 'पहले अपना खेत जोड़ें, ताकि हमें उसका आकार पता हो।')} <TextLink to="/portal/farmer/fields">{t('Add a field', 'खेत जोड़ें')}</TextLink>
        </Note>
      ) : (
        <>
          <Panel>
            <PanelTitle>{t('What do you need?', 'क्या चाहिए?')}</PanelTitle>
            <p className="mb-3 text-sm text-muted">{t(`Tap every machine you need. You can take up to ${MAX_TOGETHER} together.`, `जो मशीनें चाहिए उन्हें दबाएँ। एक साथ ${MAX_TOGETHER} तक ले सकते हैं।`)}</p>
            <Posters value={machines} onChange={setMachines} />
            <div className="mt-4 sm:max-w-sm">
              <Input name="field" label={t('For which field?', 'किस खेत के लिए?')} value={String(field.id)} onChange={setFieldId} options={farmer.fields.map((item) => ({ value: String(item.id), label: `${fieldText(item, label)}, ${item.input_area} ${label(item.unit)}` }))} />
            </div>
            {!offline && canChoose && (
              <div className="mt-5">
                <p className="mb-2 text-sm font-semibold">{t('How do you want to book?', 'कैसे बुक करना है?')}</p>
                <Tabs
                  value={type}
                  onChange={setType}
                  options={[
                    { value: 'hour', label: t('By the hour', 'घंटे से') },
                    { value: 'hire', label: t('By days (weeks, months)', 'दिनों से (हफ़्ते, महीने)') },
                    { value: 'acre', label: t('By the acre', 'एकड़ से') },
                  ]}
                />
              </div>
            )}
          </Panel>
          {!offline && canChoose && type === 'hire' && <HirePicker key={field.id} machines={chosen} field={field} onBooked={setBooked} />}
          {!offline && canChoose && type !== 'hire' && <TimePicker key={`${type} ${field.id}`} type={type} machines={chosen} field={field} onBooked={setBooked} />}
          <Panel index={3}>
            {!offline && canChoose && !asking ? (
              <p className="text-sm">
                {t('No time suits you?', 'कोई समय ठीक नहीं?')} <TextButton onClick={() => setAsking(true)}>{t('Send a request and we will call you', 'अनुरोध भेजें, हम फ़ोन करेंगे')}</TextButton>
              </p>
            ) : (
              <>
                <PanelTitle>{canChoose ? t('Ask us to find a time', 'हमसे समय तय करवाएँ') : t('Ask for a tool', 'औज़ार माँगें')}</PanelTitle>
                <AskForm machines={canChoose ? chosen : ['tool']} note={isPump ? label('water_pump') : undefined} field={field} onSent={setSent} />
              </>
            )}
          </Panel>
        </>
      )}
    </>
  )
}
