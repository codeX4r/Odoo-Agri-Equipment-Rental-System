import { useState } from 'react'
import { useParams } from 'react-router'
import { formatMoney } from '../../rates'
import { billMessage, reminderMessage } from '../farmerMessages'
import { PayOnline } from '../farmer/PayOnline'
import { InvoiceSheet } from '../InvoiceSheet'
import { todayInIndia, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { PaymentFields } from '../PaymentFields'
import { useStaff } from '../staff'
import { Button, Facts, FarmerMessage, Input, Note, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'
import type { Invoice } from './office'

export function InvoicePage() {
  const { id } = useParams()
  const { t, label } = useStaff()
  const { date } = useDates()
  const { data: invoice, error, reload } = useLoad<Invoice>(`/invoices/${id}`)
  const { send, busy, failure } = useSend()
  const [cancelling, setCancelling] = useState<'bill' | number | null>(null) // the bill, or the ID of a payment
  if (!invoice) return <Waiting error={error} reload={reload} />

  const { farmer } = invoice

  async function change(path: string, body: unknown, how?: string) {
    if (await send(`/invoices/${id}${path}`, body, { method: how })) setCancelling(null)
    reload()
  }

  return (
    <>
      <div className="print:hidden">
        <PageHead title={`INV-${invoice.id} · ${farmer.name}`} body={`${farmer.village} · ${date(invoice.created_at)}`}>
          <Button look="plain" onClick={() => window.print()}>
            {t('Print or save PDF', 'प्रिंट या PDF')}
          </Button>
          {invoice.status === 'unpaid' && (
            <Button look="danger" onClick={() => setCancelling('bill')}>
              {t('Cancel bill', 'बिल रद्द करें')}
            </Button>
          )}
        </PageHead>
      </div>
      <Problem error={failure} />
      {invoice.status === 'cancelled' && <Note>{t(`This bill is cancelled: ${invoice.cancel_reason}. Jobs on it can be corrected and billed again.`, `यह बिल रद्द है: ${invoice.cancel_reason}। इसके काम सुधारकर फिर बिल बना सकते हैं।`)}</Note>}
      {cancelling !== null && (
        <Panel key={cancelling}>
          <PanelTitle>{cancelling === 'bill' ? t('Why is this bill wrong?', 'यह बिल क्यों ग़लत है?') : t('Why is this payment wrong?', 'यह भुगतान क्यों ग़लत है?')}</PanelTitle>
          <StaffForm
            look="danger"
            submit={cancelling === 'bill' ? t('Cancel bill', 'बिल रद्द करें') : t('Cancel payment', 'भुगतान रद्द करें')}
            busy={busy}
            onCancel={() => setCancelling(null)}
            onSubmit={({ reason }) => change(cancelling === 'bill' ? '/cancel' : `/payments/${cancelling}/cancel`, { reason })}
          >
            <Input name="reason" label={t('Reason', 'कारण')} hint={t('It stays in the records with your name.', 'यह आपके नाम के साथ रिकॉर्ड में रहेगा।')} maxLength={500} />
          </StaffForm>
        </Panel>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[1.3fr_1fr] print:block">
        <InvoiceSheet invoice={invoice} forStaff />

        <div className="grid min-w-0 gap-4 print:hidden">
          {invoice.payments.length > 0 && (
            <Panel index={2}>
              <PanelTitle>{t('Payment typed in wrong?', 'भुगतान ग़लत दर्ज हुआ?')}</PanelTitle>
              <Facts
                items={invoice.payments.map((payment) => [
                  `${date(payment.received_at)}, ${formatMoney(payment.amount)} ${label(payment.method)}`,
                  <TextButton key={payment.id} onClick={() => setCancelling(payment.id)}>
                    {t('Cancel it', 'रद्द करें')}
                  </TextButton>,
                ])}
              />
            </Panel>
          )}
          {(invoice.status === 'unpaid' || invoice.status === 'partial') && (
            <>
              <Panel index={2} key={invoice.balance}>
                <PanelTitle>{t('Record payment', 'भुगतान दर्ज करें')}</PanelTitle>
                <StaffForm submit={t('Save payment', 'भुगतान सहेजें')} busy={busy} onSubmit={(payment) => change('/payments', payment)}>
                  <PaymentFields label={t('Amount (₹)', 'रकम (₹)')} owed={invoice.balance} />
                </StaffForm>
              </Panel>
              {invoice.online_payment && <PayOnline key={`online ${invoice.balance}`} bill={invoice} isOpen path="/online-payments" onPaid={reload} />}
              <Panel index={3}>
                <PanelTitle>{t('Pay later', 'बाद में देंगे')}</PanelTitle>
                {invoice.promised_on && (
                  <p className="mb-4 text-sm text-muted">
                    {t('Promised for', 'वादा')}: {date(invoice.promised_on)}
                  </p>
                )}
                <StaffForm submit={t('Save promise', 'वादा सहेजें')} look="plain" busy={busy} onSubmit={({ promised_on }) => change('', { promised_on }, 'PATCH')}>
                  <Input name="promised_on" type="date" label={t('Promised date', 'वादे की तारीख़')} min={todayInIndia()} />
                </StaffForm>
              </Panel>
              <Panel index={4}>
                <PanelTitle>{t('Reminder', 'याद दिलाएँ')}</PanelTitle>
                <FarmerMessage key={invoice.balance} phone={farmer.phone} text={reminderMessage(invoice)} />
                <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                  <Button look="plain" disabled={busy} onClick={() => change('', { reminded: true }, 'PATCH')}>
                    {t('I sent it', 'मैंने भेज दिया')}
                  </Button>
                  {invoice.reminded_at && `${t('Last sent', 'पिछली बार')}: ${date(invoice.reminded_at)}`}
                </div>
              </Panel>
            </>
          )}
          {invoice.status !== 'cancelled' && <Panel index={5}>
            <PanelTitle>{t('Bill in Hindi for the farmer', 'किसान के लिए बिल का संदेश')}</PanelTitle>
            <FarmerMessage key={invoice.balance} phone={farmer.phone} text={billMessage(invoice)} />
          </Panel>}
        </div>
      </div>
    </>
  )
}
