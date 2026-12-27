import { parsePhone } from '../../requestForm'
import { useSession } from '../../session'
import { useSend } from '../live'
import { Problem } from '../liveUi'
import { useStaff } from '../staff'
import { Input, Panel, PanelTitle, StaffForm } from '../ui'
import type { FarmerProfile } from './farmer'
import { PlaceInputs } from './PlaceInputs'

/** The first thing a new farmer fills in. The name comes from the account. */
export function NewProfile({ onSaved }: { onSaved: () => void }) {
  const { t } = useStaff()
  const { user } = useSession()
  const { send, busy, failure } = useSend()

  return (
    <Panel>
      <PanelTitle>{t('First, tell us where you are', 'पहले बताएँ आप कहाँ से हैं')}</PanelTitle>
      <StaffForm
        submit={t('Save my details', 'जानकारी सहेजें')}
        busy={busy}
        onSubmit={async ({ phone, village, district }) => {
          const saved = await send<FarmerProfile>('/me/farmer', { phone: parsePhone(phone) ?? phone, village, district_id: Number(district) })
          if (!saved) return
          window.dispatchEvent(new Event('farmer-saved')) // the menu shows more now
          onSaved()
        }}
      >
        <Input name="phone" type="tel" label={t('Mobile number', 'मोबाइल नंबर')} hint={t('Our staff know you by this number.', 'स्टाफ़ आपको इसी नंबर से पहचानेगा।')} defaultValue={user?.phone ?? ''} autoComplete="tel" />
        <Input name="village" label={t('Village', 'गाँव')} maxLength={100} />
        <PlaceInputs />
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}
