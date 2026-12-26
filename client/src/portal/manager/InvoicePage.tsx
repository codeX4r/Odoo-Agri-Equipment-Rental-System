import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { formatRupees } from '../../rates'
import { payInvoice, setPromise } from '../actions'
import { fromInputDate, today, toInputDate } from '../data'
import { messageText } from '../messages'
import { dueOf, farmerOf, invoiceStatus, rateOf, totalOf } from '../rules'
import { managerPath, plural, useStaff } from '../staff'
import { Button, Facts, FarmerMessage, Input, PageHead, Panel, PanelTitle, StaffForm, Status } from '../ui'

export function InvoicePage() {
  const { data, save, t, label, day } = useStaff()
  const [method, setMethod] = useState('Cash')
  const { id } = useParams()
  const invoice = data.invoices.find((item) => item.id === Number(id))
  if (!invoice) return <Navigate to={managerPath('invoices')} replace />

  const ref = `INV-${invoice.id}`
  const farmer = farmerOf(data, invoice.farmer_id)
  const job = data.jobs.find((item) => item.id === invoice.job_id)
  const payments = data.payments.filter((payment) => payment.invoice_id === invoice.id)
  const earlier = invoice.paid - payments.reduce((total, payment) => total + payment.amount, 0)
  const due = dueOf(invoice)
  const { basis } = rateOf(data, invoice.service)

  return (
    <>
      <PageHead title={`${ref} · ${farmer.name}`} body={`${farmer.village} · ${day(invoice.date)}`}>
        <Button look="plain" onClick={() => window.print()}>
          {t('Print or save PDF', 'प्रिंट या PDF')}
        </Button>
      </PageHead>
      <div className="grid items-start gap-4 lg:grid-cols-[1.3fr_1fr] print:block">
        <div className="grid min-w-0 gap-4">
          <Panel index={1} className="bg-white p-5 sm:p-7">
            <PanelTitle action={<Status value={invoiceStatus(invoice)} />}>Dharti Agri Rentals</PanelTitle>
            <p className="mb-5 text-sm text-muted">
              {farmer.name}, {farmer.village} · {farmer.phone}
            </p>
            <Facts
              items={[
                [t('Work', 'काम'), label(invoice.service)],
                [t('Quantity', 'मात्रा'), t(plural(invoice.quantity, basis), `${invoice.quantity} ${label(basis)}`)],
                [t('Rate', 'दर'), formatRupees(invoice.rate)],
                ['GST', t('Exempt', 'छूट')],
                [t('Total', 'कुल'), formatRupees(totalOf(invoice))],
                ...(earlier > 0 ? [[t('Paid earlier', 'पहले मिले'), formatRupees(earlier)] as [string, string]] : []),
                ...payments.map((payment, index) => [`${index + 1}. ${day(payment.date)}, ${label(payment.method)} ${payment.reference}`, `- ${formatRupees(payment.amount)}`] as [string, string]),
              ]}
            />
            <p className="flex justify-between border-t-2 border-ink pt-3 text-xl font-semibold">
              <span>{t('Balance', 'बाकी')}</span>
              <span>{formatRupees(due)}</span>
            </p>
            {job?.meter_end && (
              <p className="mt-5 text-sm text-muted">
                {t('Based on job', 'इस काम पर आधारित')} J-{job.id} · {t('Meter', 'मीटर')} {job.meter_start.toFixed(1)}–{job.meter_end.toFixed(1)}
                {job.idle_hours ? ` · ${t('idle', 'रुका')} ${t(plural(job.idle_hours, 'hour'), `${job.idle_hours} घंटे`)}` : ''}
              </p>
            )}
          </Panel>
        </div>

        <div className="grid min-w-0 gap-4 print:hidden">
          {due > 0 && (
            <>
              <Panel index={2} key={due}>
                <PanelTitle>{t('Record payment', 'भुगतान दर्ज करें')}</PanelTitle>
                <StaffForm
                  submit={t('Save payment', 'भुगतान सहेजें')}
                  onSubmit={({ amount, reference = '' }) =>
                    save(payInvoice(data, invoice.id, Number(amount), method, reference), ['Recorded payment', 'भुगतान दर्ज किया'], ref, `${formatRupees(Number(amount))} by ${method} ${reference}`)
                  }
                >
                  <Input name="amount" type="number" label={t('Amount (₹)', 'रकम (₹)')} defaultValue={due} min={1} max={due} hint={t(`Not more than ${formatRupees(due)}`, `${formatRupees(due)} से ज़्यादा नहीं`)} />
                  <Input name="method" label={t('Method', 'तरीका')} value={method} onChange={setMethod} options={['Cash', 'UPI'].map((value) => ({ value, label: label(value) }))} />
                  {method === 'UPI' && <Input name="reference" label={t('UPI reference', 'UPI नंबर')} />}
                </StaffForm>
              </Panel>
              <Panel index={3}>
                <PanelTitle>{t('Pay later', 'बाद में देंगे')}</PanelTitle>
                <p className="mb-4 text-sm text-muted">
                  {t('Promise now', 'अभी का वादा')}: {invoice.promise}
                </p>
                <StaffForm
                  submit={t('Save promise', 'वादा सहेजें')}
                  look="plain"
                  onSubmit={({ promise }) => {
                    const date = fromInputDate(promise)
                    save(setPromise(data, invoice.id, date), ['Saved promise', 'वादा दर्ज किया'], ref, `Pays on ${date}`)
                  }}
                >
                  <Input name="promise" type="date" label={t('Promised date', 'वादे की तारीख़')} min={toInputDate(today)} max="2027-12-31" defaultValue="2027-06-30" />
                </StaffForm>
              </Panel>
            </>
          )}
          <Panel index={4}>
            <PanelTitle>{t('Hindi message for the farmer', 'किसान के लिए संदेश')}</PanelTitle>
            <FarmerMessage text={messageText(data, { farmer_id: farmer.id, kind: 'bill', ref })} />
          </Panel>
        </div>
      </div>
    </>
  )
}
