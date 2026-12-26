import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { addDays, todayInIndia, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Button, Input, Note, PageHead, Panel, StaffForm, TextLink } from '../ui'
import { fieldText, useMyFarmer } from './farmer'
import { NewProfile } from './NewProfile'

const machines = ['rotavator', 'seed_drill', 'harvester', 'straw_reaper', 'tool']

export function FarmerRequestPage() {
  const { t, label } = useStaff()
  const { farmer, isNew, error, reload } = useMyFarmer()
  const { send, busy, failure } = useSend()
  const [sent, setSent] = useState<number | null>(null)
  const [params] = useSearchParams()
  if (isNew) return <NewProfile onSaved={reload} />
  if (!farmer) return <Waiting error={error} reload={reload} />
  const selected = farmer.fields.find(field => String(field.id) === params.get('field'))
  const pump = selected && params.get('machine') === 'water_pump'
  const suggestion = pump ? 'tool' : selected && machines.find(value => value === params.get('machine'))

  return (
    <>
      <PageHead title={t('Ask for a machine', 'मशीन मँगाएँ')} body={t('You do not need to tell us your field again. We call you to fix the time.', 'खेत की जानकारी दोबारा नहीं देनी है। समय तय करने के लिए हम फ़ोन करेंगे।')} />
      {sent ? (
        <Panel>
          <p role="status" className="mb-4 text-lg font-semibold">
            {t(`We have your request. Its number is RQ-${sent}.`, `आपका अनुरोध मिल गया। नंबर RQ-${sent} है।`)}
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <TextLink to="/portal/farmer/bookings">{t('See my bookings', 'मेरी बुकिंग देखें')}</TextLink>
            <Button look="plain" onClick={() => setSent(null)}>
              {t('Ask for another', 'एक और मँगाएँ')}
            </Button>
          </div>
        </Panel>
      ) : farmer.fields.length === 0 ? (
        <Note>
          {t('Add your field first, so we know its size.', 'पहले अपना खेत जोड़ें, ताकि हमें उसका आकार पता हो।')} <TextLink to="/portal/farmer/fields">{t('Add a field', 'खेत जोड़ें')}</TextLink>
        </Note>
      ) : (
        <Panel>
          <StaffForm
            submit={t('Send request', 'अनुरोध भेजें')}
            busy={busy}
            onSubmit={async ({ field, machine, wanted_date, note }) => {
              const saved = await send<{ id: number }>('/me/rentals/requests', { field_id: Number(field), machine, wanted_date, ...(note && { note }) })
              if (saved) setSent(saved.id)
            }}
          >
            <Input name="machine" defaultValue={suggestion} label={t('What do you need?', 'क्या चाहिए?')} options={machines.map((value) => ({ value, label: label(value) }))} />
            <Input name="field" defaultValue={selected?.id} label={t('For which field?', 'किस खेत के लिए?')} options={farmer.fields.map((field) => ({ value: String(field.id), label: `${fieldText(field, label)}, ${field.input_area} ${label(field.unit)}` }))} />
            <Input name="wanted_date" type="date" label={t('When?', 'कब?')} defaultValue={selected ? '' : addDays(todayInIndia(), 1)} min={todayInIndia()} />
            <Input name="note" defaultValue={pump ? label('water_pump') : undefined} label={t('Anything else? (optional)', 'और कुछ बताना है? (ज़रूरी नहीं)')} maxLength={500} optional />
          </StaffForm>
          <div className="mt-4">
            <Problem error={failure} />
          </div>
        </Panel>
      )}
    </>
  )
}
