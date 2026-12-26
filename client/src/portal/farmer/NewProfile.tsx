import { parsePhone } from '../../requestForm'
import { useSession } from '../../session'
import { useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Input, Panel, PanelTitle, StaffForm } from '../ui'
import { districtOptions, type District, type FarmerProfile } from './farmer'

/** The first thing a new farmer fills in. The name comes from the account. */
export function NewProfile({ onSaved }: { onSaved: () => void }) {
  const { t } = useStaff()
  const { user } = useSession()
  const { data, error, reload } = useLoad<{ items: District[] }>('/districts')
  const { send, busy, failure } = useSend()
  if (!data) return <Waiting error={error} reload={reload} />

  return (
    <Panel>
      <PanelTitle>{t('First, tell us where you are', 'पहले बताएँ आप कहाँ से हैं')}</PanelTitle>
      <StaffForm
        submit={t('Save my details', 'जानकारी सहेजें')}
        busy={busy}
        onSubmit={async ({ phone, village, district }) => {
          const saved = await send<FarmerProfile>('/me/farmer', { phone: parsePhone(phone) ?? phone, village, district_id: Number(district) })
          if (saved) onSaved()
        }}
      >
        <Input name="phone" type="tel" label={t('Mobile number', 'मोबाइल नंबर')} hint={t('Our staff know you by this number.', 'स्टाफ़ आपको इसी नंबर से पहचानेगा।')} defaultValue={user?.phone ?? ''} autoComplete="tel" />
        <Input name="village" label={t('Village', 'गाँव')} maxLength={100} />
        <Input name="district" label={t('District', 'ज़िला')} options={[{ value: '', label: t('Choose your district', 'अपना ज़िला चुनें') }, ...districtOptions(data.items)]} />
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}
