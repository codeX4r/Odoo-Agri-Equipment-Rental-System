import { formatMoney } from '../../rates'
import { InvoiceSheet } from '../InvoiceSheet'
import { isCode } from '../live'
import { Waiting } from '../liveUi'
import { sum } from '../rules'
import { useStaff } from '../staff'
import { Button, Note, PageHead, Panel } from '../ui'
import { NewProfile } from './NewProfile'
import { useRentals } from './rentals'

export function FarmerBillsPage() {
  const { t } = useStaff()
  const { data, error, reload } = useRentals()
  if (isCode(error, 'PROFILE_MISSING')) return <NewProfile onSaved={reload} />
  if (!data) return <Waiting error={error} reload={reload} />

  const owed = sum(data.invoices, ({ balance }) => Number(balance))

  return (
    <>
      <div className="print:hidden">
        <PageHead title={t('My bills', 'मेरे बिल')} body={owed ? t(`${formatMoney(String(owed))} left to pay`, `${formatMoney(String(owed))} देना बाकी है`) : t('Nothing is left to pay.', 'कुछ देना बाकी नहीं है।')}>
          {data.invoices.length > 0 && (
            <Button look="plain" onClick={() => window.print()}>
              {t('Print or save PDF', 'प्रिंट या PDF')}
            </Button>
          )}
        </PageHead>
      </div>
      {data.invoices.length === 0 && <Panel>{t('You have no bills yet.', 'अभी आपका कोई बिल नहीं है।')}</Panel>}
      {data.invoices.map((invoice, index) => (
        <InvoiceSheet key={invoice.id} invoice={invoice} index={index} />
      ))}
      <Note>{t('Pay the operator in cash or by UPI, or pay at our office. The payment then shows here.', 'ऑपरेटर को नकद या UPI से दें, या हमारे दफ़्तर में दें। भुगतान यहाँ दिखेगा।')}</Note>
    </>
  )
}
