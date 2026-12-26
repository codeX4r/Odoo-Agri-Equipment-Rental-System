import { useState } from 'react'
import { flushSync } from 'react-dom'
import { formatMoney } from '../../rates'
import { InvoiceSheet } from '../InvoiceSheet'
import { isCode } from '../live'
import { Waiting } from '../liveUi'
import { sum } from '../rules'
import { useStaff } from '../staff'
import { Button, Note, PageHead, Panel } from '../ui'
import { NewProfile } from './NewProfile'
import { PayOnline } from './PayOnline'
import { useRentals } from './rentals'

export function FarmerBillsPage() {
  const { t } = useStaff()
  const { data, error, reload } = useRentals()
  const [printed, setPrinted] = useState<'all' | 'paid' | number>('all')
  if (isCode(error, 'PROFILE_MISSING')) return <NewProfile onSaved={reload} />
  if (!data) return <Waiting error={error} reload={reload} />

  /** Only the chosen bills go on paper. Afterwards the browser's own print command prints all again. */
  function print(bills: typeof printed) {
    flushSync(() => setPrinted(bills))
    window.addEventListener('afterprint', () => setPrinted('all'), { once: true })
    window.print()
  }
  const owed = sum(data.invoices, ({ balance }) => Number(balance))

  return (
    <>
      <div className="print:hidden">
        <PageHead title={t('My bills', 'मेरे बिल')} body={owed ? t(`${formatMoney(String(owed))} left to pay`, `${formatMoney(String(owed))} देना बाकी है`) : t('Nothing is left to pay.', 'कुछ देना बाकी नहीं है।')}>
          {data.invoices.some(({ status }) => status === 'paid') && (
            <Button look="plain" onClick={() => print('paid')}>
              {t('Print paid bills', 'चुकाए हुए बिल प्रिंट करें')}
            </Button>
          )}
          {data.invoices.length > 0 && (
            <Button look="plain" onClick={() => print('all')}>
              {t('Print all bills', 'सभी बिल प्रिंट करें')}
            </Button>
          )}
        </PageHead>
      </div>
      {data.invoices.length === 0 && <Panel>{t('You have no bills yet.', 'अभी आपका कोई बिल नहीं है।')}</Panel>}
      {data.invoices.map((invoice, index) => (
        <div key={invoice.id} className={`space-y-5 ${printed === 'all' || printed === invoice.id || printed === invoice.status ? '' : 'print:hidden'}`}>
          <InvoiceSheet invoice={invoice} index={index} />
          {data.online_payment && <PayOnline invoice={invoice} onPaid={reload} />}
          <div className="flex justify-end print:hidden">
            <Button look="plain" onClick={() => print(invoice.id)}>
              {t('Print or save PDF', 'प्रिंट या PDF')}: INV-{invoice.id}
            </Button>
          </div>
        </div>
      ))}
      <div className="print:hidden">
        <Note>{t('You can also pay the operator in cash or by UPI, or pay at our office. The payment then shows here.', 'आप ऑपरेटर को नकद या UPI से, या हमारे दफ़्तर में भी दे सकते हैं। भुगतान यहाँ दिखेगा।')}</Note>
      </div>
    </>
  )
}
