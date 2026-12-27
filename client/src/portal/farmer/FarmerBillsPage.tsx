import { useState } from 'react'
import { flushSync } from 'react-dom'
import { useSearchParams } from 'react-router'
import { formatMoney } from '../../rates'
import { InvoiceSheet } from '../InvoiceSheet'
import { isCode, useDates } from '../live'
import { Waiting } from '../liveUi'
import type { Invoice } from '../manager/office'
import { PaymentReceipt } from '../PaymentReceipt'
import { sum } from '../rules'
import { useStaff } from '../staff'
import { Button, Note, PageHead, Panel, PanelTitle, TextButton } from '../ui'
import { NewProfile } from './NewProfile'
import { PayOnline } from './PayOnline'
import { useRentals } from './rentals'

type PrintTarget = 'all' | 'paid' | number | { receipt: number }

export function FarmerBillsPage() {
  const { t, label } = useStaff()
  const { date } = useDates()
  const [params, setParams] = useSearchParams()
  const payId = Number(params.get('pay')) || null
  const { data, error, reload } = useRentals()
  const [printed, setPrinted] = useState<PrintTarget>('all')
  const [receipt, setReceipt] = useState<{ invoice: Invoice; paymentId: number } | null>(null)
  if (isCode(error, 'PROFILE_MISSING')) return <NewProfile onSaved={reload} />
  if (!data) return <Waiting error={error} reload={reload} />

  /** Only the chosen bills or receipt go on paper. Afterwards the browser's own print command prints all again. */
  function print(target: PrintTarget) {
    flushSync(() => setPrinted(target))
    window.addEventListener('afterprint', () => setPrinted('all'), { once: true })
    window.print()
  }
  const owed = sum(data.invoices, ({ balance }) => Number(balance))
  const printingReceipt = typeof printed === 'object' ? printed.receipt : null
  const justApproved = payId ? data.invoices.find(({ id, status, payments }) => id === payId && status === 'unpaid' && payments.length === 0) : null
  const approvedBill = `INV-${justApproved?.id}`
  const shownReceipt = receipt && {
    invoice: data.invoices.find(({ id }) => id === receipt.invoice.id) ?? receipt.invoice,
    paymentId: receipt.paymentId,
  }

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
      {justApproved && (
        <div className="print:hidden">
          <Note>
            {data.online_payment
              ? t(`Work approved and marked finished. Enter the amount you want to pay for ${approvedBill} below.`, `काम मंज़ूर और पूरा हो गया है। नीचे ${approvedBill} के लिए जितनी रकम देनी हो, उतनी लिखें।`)
              : t(`Work approved and marked finished. Bill ${approvedBill} is ready.`, `काम मंज़ूर और पूरा हो गया है। बिल ${approvedBill} तैयार है।`)}
          </Note>
        </div>
      )}
      {shownReceipt && (
        <div className={printingReceipt === shownReceipt.paymentId ? '' : 'print:hidden'}>
          <PaymentReceipt
            invoice={shownReceipt.invoice}
            paymentId={shownReceipt.paymentId}
            onPrint={() => print({ receipt: shownReceipt.paymentId })}
            onClose={() => setReceipt(null)}
          />
        </div>
      )}
      {data.invoices.length === 0 && <Panel>{t('You have no bills yet.', 'अभी आपका कोई बिल नहीं है।')}</Panel>}
      {data.invoices.map((invoice, index) => (
        <div key={invoice.id} className={`space-y-5 ${printingReceipt === null && (printed === 'all' || printed === invoice.id || printed === invoice.status) ? '' : 'print:hidden'}`}>
          <InvoiceSheet invoice={invoice} index={index} />
          {data.online_payment && (
            <PayOnline
              bill={invoice}
              isOpen={invoice.status === 'unpaid' || invoice.status === 'partial'}
              defaultOpen={payId === invoice.id}
              onPaid={(updated) => {
                const added = updated.payments.find(({ id }) => !invoice.payments.some((before) => before.id === id)) ?? updated.payments.at(-1)
                if (added) setReceipt({ invoice: updated, paymentId: added.id })
                if (payId) setParams({}, { replace: true })
                reload()
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
          )}
          {invoice.payments.length > 0 && (
            <Panel className="bg-white p-4 sm:p-5 print:hidden">
              <PanelTitle>{t('Payment receipts', 'भुगतान रसीदें')}</PanelTitle>
              <ul className="divide-y divide-ink/15 text-sm">
                {invoice.payments.map((payment) => (
                  <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <span>
                      <strong>RCP-{payment.id}</strong> · {formatMoney(payment.amount)} · {date(payment.received_at)} · {label(payment.method)}
                    </span>
                    <TextButton
                      onClick={() => {
                        setReceipt({ invoice, paymentId: payment.id })
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                    >
                      {t('View receipt', 'रसीद देखें')}
                    </TextButton>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <div className="flex justify-end print:hidden">
            <Button look="plain" onClick={() => print(invoice.id)}>
              {t('Print or save PDF', 'प्रिंट या PDF')}: INV-{invoice.id}
            </Button>
          </div>
        </div>
      ))}
      <div className="print:hidden">
        <Note>{t('Enter the amount you want to pay above. Your receipt is saved here, and any remaining balance shows for both you and the office.', 'ऊपर जितनी रकम देनी हो, उतनी लिखें। आपकी रसीद यहाँ सुरक्षित रहती है और बाकी रकम आपको और दफ़्तर दोनों को दिखती है।')}</Note>
      </div>
    </>
  )
}
