import { useSend } from '../live'
import { Problem } from '../liveUi'
import { AmountInput } from '../PaymentFields'
import { useStaff } from '../staff'
import { StaffForm } from '../ui'

/** Cash the farmer hands over in the field. It stays on the operator's name until the office counts it. */
export function CollectCash({ jobId, balance, onSaved }: { jobId: number; balance: string; onSaved: () => void }) {
  const { t } = useStaff()
  const { send, busy, failure } = useSend()

  return (
    <div className="mt-4">
      <StaffForm
        key={balance}
        submit={t('Save cash received', 'मिला नकद सहेजें')}
        busy={busy}
        onSubmit={async ({ amount }) => {
          await send(`/jobs/${jobId}/collect`, { amount, method: 'cash' })
          onSaved()
        }}
      >
        <AmountInput
          label={t('Cash received from the farmer (₹)', 'किसान से मिला नकद (₹)')}
          owed={balance}
          hint={t('Only for cash in your hand. Leave this if the farmer pays online, at the office or later.', 'सिर्फ़ हाथ में मिले नकद के लिए। किसान ऑनलाइन, दफ़्तर में या बाद में दें तो इसे छोड़ दें।')}
        />
      </StaffForm>
      <Problem error={failure} />
    </div>
  )
}
