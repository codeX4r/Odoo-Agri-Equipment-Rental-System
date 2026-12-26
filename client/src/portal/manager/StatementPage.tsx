import { useState } from 'react'
import { useParams } from 'react-router'
import { formatMoney } from '../../rates'
import { api } from '../../api'
import { BillLines } from '../BillLines'
import { statementMessage } from '../farmerMessages'
import type { FarmerProfile } from '../farmer/farmer'
import { todayInIndia, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Page } from '../operator/work'
import { sum } from '../rules'
import { managerPath, useStaff } from '../staff'
import { Button, Facts, FarmerMessage, Input, Note, PageHead, Panel, PanelTitle, StaffForm, TextLink } from '../ui'
import type { Invoice } from './office'

async function loadOwed(id: string) {
  const bills: Invoice[] = []
  const farmer = await api<FarmerProfile>('GET', `/farmers/${id}`)
  let next: number | null = null
  do {
    const answer: Page<Invoice> = await api('GET', `/invoices?farmer_id=${id}&status=open&limit=100${next ? `&cursor=${next}` : ''}`)
    bills.push(...answer.items)
    next = answer.next_cursor
  } while (next)
  return { farmer, bills: bills.reverse() }
}

/** Everything a farmer still owes on one page: every job, acre, hour and tool, and one payment for all of it. */
export function StatementPage() {
  const { id } = useParams()
  const { t, label } = useStaff()
  const { date } = useDates()
  const { data, error, reload } = useLoad(`statement ${id}`, () => loadOwed(id!))
  const { send, busy, failure } = useSend()
  const [method, setMethod] = useState('cash')
  if (!data) return <Waiting error={error} reload={reload} />

  const { farmer, bills } = data
  const owed = sum(bills, ({ balance }) => Number(balance)).toFixed(2)

  return (
    <>
      <TextLink to={managerPath(`farmers/${farmer.id}`)}>{farmer.name}</TextLink>
      <PageHead title={t('One bill for everything', 'सबका एक बिल')} body={`${farmer.name}, ${farmer.village} · ${farmer.phone}`}>
        <Button look="plain" onClick={() => window.print()}>
          {t('Print or save PDF', 'प्रिंट या PDF')}
        </Button>
      </PageHead>
      {bills.length === 0 ? (
        <Note>{t('This farmer owes nothing.', 'इस किसान पर कुछ बाकी नहीं है।')}</Note>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[1.3fr_1fr] print:block">
          <Panel index={1} className="bg-white p-5 sm:p-7">
            <PanelTitle>Dharti Agri Rentals</PanelTitle>
            <p className="mb-5 text-sm text-muted">
              {farmer.name}, {farmer.village} · {farmer.phone} · {date(todayInIndia())}
            </p>
            {bills.map((bill) => (
              <section key={bill.id} className="mb-6">
                <h3 className="text-sm font-semibold">
                  INV-{bill.id} · {date(bill.created_at)}
                </h3>
                {bill.old_due && <p className="text-sm">{t('Balance from the old khata', 'पुराने खाते का बकाया')}</p>}
                <BillLines invoice={bill} />
                <Facts
                  items={[
                    [t('Total', 'कुल'), formatMoney(bill.total)],
                    ...(Number(bill.paid) ? [[t('Paid', 'मिले'), `- ${formatMoney(bill.paid)}`] as [string, string]] : []),
                    [t('Balance', 'बाकी'), <strong key="balance">{formatMoney(bill.balance)}</strong>],
                  ]}
                />
              </section>
            ))}
            <p className="flex justify-between border-t-2 border-ink pt-3 text-xl font-semibold">
              <span>{t('To pay in all', 'कुल देना है')}</span>
              <span>{formatMoney(owed)}</span>
            </p>
            <p className="mt-2 text-sm text-muted">{t('There is no GST on machine hire for farming.', 'खेती के लिए मशीन किराए पर GST नहीं लगता।')}</p>
          </Panel>
          <div className="grid min-w-0 gap-4 print:hidden">
            <Panel index={2} key={owed}>
              <PanelTitle>{t('Record payment', 'भुगतान दर्ज करें')}</PanelTitle>
              <StaffForm
                submit={t('Save payment', 'भुगतान सहेजें')}
                busy={busy}
                onSubmit={async ({ amount, reference }) => {
                  await send(`/invoices/farmer/${farmer.id}/payments`, { amount, method, ...(method === 'upi' && { reference }) })
                  reload()
                }}
              >
                <Input name="amount" type="number" label={t('Amount (₹)', 'रकम (₹)')} defaultValue={Number(owed)} min={0.01} max={Number(owed)} step={0.01} hint={t('The oldest bill is paid first.', 'सबसे पुराना बिल पहले चुकता होगा।')} />
                <Input name="method" label={t('Method', 'तरीका')} value={method} onChange={setMethod} options={['cash', 'upi'].map((value) => ({ value, label: label(value) }))} />
                {method === 'upi' && <Input name="reference" label={t('UPI reference', 'UPI नंबर')} maxLength={90} />}
              </StaffForm>
            </Panel>
            <Panel index={3}>
              <PanelTitle>{t('In Hindi for the farmer', 'किसान के लिए संदेश')}</PanelTitle>
              <FarmerMessage key={owed} phone={farmer.phone} text={statementMessage(farmer.name, bills, owed)} />
            </Panel>
          </div>
        </div>
      )}
      <Problem error={failure} />
    </>
  )
}
