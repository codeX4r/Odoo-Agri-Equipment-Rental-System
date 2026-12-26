import { formatMoney } from '../../rates'
import { useSend } from '../live'
import { Problem } from '../liveUi'
import { PaymentFields } from '../PaymentFields'
import { useStaff } from '../staff'
import { Facts, Note, Panel, PanelTitle, StaffForm } from '../ui'
import type { Bill, Job } from './work'

/** Money taken in the field. The bill for this job is made by the server when there is none yet. */
export function CollectMoney({ job, bill, onSaved }: { job: Job; bill: Bill | null; onSaved: () => void }) {
  const { t } = useStaff()
  const { send, busy, failure } = useSend()
  const balance = bill?.balance ?? job.billing!.amount

  return (
    <Panel index={2}>
      <PanelTitle>{t('Money from the farmer', 'किसान से मिला पैसा')}</PanelTitle>
      {bill && (
        <Facts
          items={[
            [t('Bill', 'बिल'), `INV-${bill.id}`],
            [t('Total', 'कुल'), formatMoney(bill.total)],
            [t('Paid', 'मिले'), formatMoney(bill.paid)],
            [t('Left to pay', 'बाकी'), <strong key="balance">{formatMoney(bill.balance)}</strong>],
          ]}
        />
      )}
      {Number(balance) > 0 ? (
        <div className="mt-4">
          <StaffForm
            key={balance}
            submit={t('Save payment', 'भुगतान सहेजें')}
            busy={busy}
            onSubmit={async (payment) => {
              await send(`/jobs/${job.id}/collect`, payment)
              onSaved()
            }}
          >
            <PaymentFields label={t('Amount received (₹)', 'मिली रकम (₹)')} owed={balance} hint={t('Leave this if the farmer pays later.', 'किसान बाद में देंगे तो इसे छोड़ दें।')} />
          </StaffForm>
          <div className="mt-4">
            <Problem error={failure} />
          </div>
        </div>
      ) : (
        <Note>{t('This work is fully paid.', 'इस काम का पूरा पैसा मिल गया।')}</Note>
      )}
    </Panel>
  )
}
