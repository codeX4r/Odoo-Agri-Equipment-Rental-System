import { formatMoney } from '../../rates'
import { BillLines } from '../BillLines'
import { isCode, named, useDates } from '../live'
import { Waiting } from '../liveUi'
import { sum } from '../rules'
import { useStaff } from '../staff'
import { Button, Facts, Note, PageHead, Panel, PanelTitle, Status } from '../ui'
import { NewProfile } from './NewProfile'
import { useRentals } from './rentals'

export function FarmerBillsPage() {
  const { t, label } = useStaff()
  const { date } = useDates()
  const { data, error, reload } = useRentals()
  if (isCode(error, 'PROFILE_MISSING')) return <NewProfile onSaved={reload} />
  if (!data) return <Waiting error={error} reload={reload} />

  const owed = sum(data.invoices, ({ balance }) => Number(balance))

  return (
    <>
      <PageHead title={t('My bills', 'मेरे बिल')} body={owed ? t(`${formatMoney(String(owed))} left to pay`, `${formatMoney(String(owed))} देना बाकी है`) : t('Nothing is left to pay.', 'कुछ देना बाकी नहीं है।')}>
        {data.invoices.length > 0 && (
          <Button look="plain" onClick={() => window.print()}>
            {t('Print or save PDF', 'प्रिंट या PDF')}
          </Button>
        )}
      </PageHead>
      {data.invoices.length === 0 && <Panel>{t('You have no bills yet.', 'अभी आपका कोई बिल नहीं है।')}</Panel>}
      {data.invoices.map((invoice, index) => (
        <Panel key={invoice.id} index={index} className="bg-white p-4 sm:p-5">
          <PanelTitle action={<Status value={named(invoice.status)} />}>
            INV-{invoice.id} · {date(invoice.created_at)}
          </PanelTitle>
          {invoice.old_due && <p className="mb-3 text-sm">{t('Balance from the old khata', 'पुराने खाते का बकाया')}</p>}
          <BillLines invoice={invoice} />
          <Facts
            items={[
              ['GST', t('Exempt', 'छूट')],
              [t('Total', 'कुल'), formatMoney(invoice.total)],
              ...invoice.payments.map((payment, place): [string, string] => [`${place + 1}. ${date(payment.received_at)}, ${label(payment.method)}`, `- ${formatMoney(payment.amount)}`]),
              [t('Left to pay', 'देना बाकी'), <strong key="balance" className="text-xl">{formatMoney(invoice.balance)}</strong>],
              ...(invoice.promised_on && invoice.status !== 'paid' ? [[t('You promised to pay on', 'आपने देने का वादा किया'), date(invoice.promised_on)] as [string, string]] : []),
            ]}
          />
        </Panel>
      ))}
      <Note>{t('Pay the operator in cash or by UPI, or pay at our office. The payment then shows here.', 'ऑपरेटर को नकद या UPI से दें, या हमारे दफ़्तर में दें। भुगतान यहाँ दिखेगा।')}</Note>
    </>
  )
}
