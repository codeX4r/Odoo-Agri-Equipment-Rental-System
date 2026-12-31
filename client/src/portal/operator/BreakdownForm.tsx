import { useSession } from '../../session'
import { useFieldSend } from '../../offline/useField'
import { Problem } from '../liveUi'
import { useStaff } from '../staff'
import { Input, StaffForm } from '../ui'

type Props = { bookingId: number; machine: string; onCancel: () => void; onSaved: () => void }

/** Tells the manager at once, who chooses a mechanic. The machine cannot be booked again until it is fixed. */
export function BreakdownForm({ bookingId, machine, onCancel, onSaved }: Props) {
  const { t } = useStaff()
  const { user } = useSession()
  const { send, busy, failure } = useFieldSend()

  return (
    <>
      <StaffForm
        look="danger"
        submit={t('Tell the manager now', 'मैनेजर को अभी बताएँ')}
        busy={busy}
        onCancel={onCancel}
        onSubmit={async ({ issue, location, phone }) => {
          if (await send('/breakdowns', { booking_id: bookingId, issue, phone, ...(location && { location }) })) onSaved()
        }}
      >
        <Input name="issue" label={t(`What happened to ${machine}?`, `${machine} को क्या हुआ?`)} hint={t('For example, the belt snapped.', 'जैसे, बेल्ट टूट गई।')} maxLength={500} />
        <Input name="phone" type="tel" label={t('Your mobile number', 'आपका मोबाइल नंबर')} hint={t('The mechanic calls you on it.', 'मैकेनिक इसी पर फ़ोन करेंगे।')} defaultValue={user?.phone ?? ''} />
        <Input name="location" label={t('Where are you? (optional)', 'आप कहाँ हैं? (ज़रूरी नहीं)')} hint={t("The farmer's village is sent anyway.", 'किसान का गाँव अपने आप जाता है।')} maxLength={120} optional />
      </StaffForm>
      <div className="mt-3 empty:hidden">
        <Problem error={failure} />
      </div>
    </>
  )
}
