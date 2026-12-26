import { useNavigate } from 'react-router'
import { formatRupees } from '../../rates'
import { remindAll } from '../actions'
import { today, toTime, type Invoice } from '../data'
import { dueOf, farmerOf, invoiceStatus, owing, rateOf, sum, totalOf } from '../rules'
import { managerPath, plural, useStaff } from '../staff'
import { Button, DataTable, Figures, PageHead, Panel, TextLink } from '../ui'

export function InvoicesPage() {
  const { data, save, t, label, day } = useStaff()
  const navigate = useNavigate()
  const { invoices, payments } = data
  const billedToday = invoices.filter((invoice) => invoice.date === today)
  // The demo week starts on Monday 14 June.
  const billedThisWeek = invoices.filter((invoice) => toTime(invoice.date) >= toTime('14 Jun'))
  const unpaid = owing(data)

  function quantityOf({ quantity, service }: Invoice) {
    const { basis } = rateOf(data, service)
    return t(plural(quantity, basis), `${quantity} ${label(basis)}`)
  }

  function remind() {
    save(remindAll(data), ['Prepared reminders', 'याद दिलाने के संदेश बनाए'], t(plural(unpaid.length, 'bill'), `${unpaid.length} बिल`))
    navigate(managerPath('messages'))
  }

  return (
    <>
      <PageHead title={t('Invoices', 'बिल')} body={t('Farm machine hire is GST-exempt', 'खेती की मशीन के किराए पर GST नहीं लगता')}>
        <Button onClick={remind} disabled={unpaid.length === 0}>
          {t(`Prepare ${unpaid.length} reminders`, `${unpaid.length} याद दिलाएँ`)}
        </Button>
      </PageHead>
      <Figures
        items={[
          { label: t('Billed today', 'आज के बिल'), value: formatRupees(sum(billedToday, totalOf)), note: t(plural(billedToday.length, 'bill'), `${billedToday.length} बिल`) },
          { label: t('Received today', 'आज मिले'), value: formatRupees(sum(payments.filter((payment) => payment.date === today), (payment) => payment.amount)), note: t('cash and UPI', 'नकद और UPI') },
          { label: t('Billed this week', 'इस हफ़्ते के बिल'), value: formatRupees(sum(billedThisWeek, totalOf)), note: t(`since ${day('14 Jun')}`, `${day('14 Jun')} से`) },
          { label: t('Total owed', 'कुल बाकी'), value: formatRupees(sum(unpaid, dueOf)), note: t(`${unpaid.length} open bills`, `${unpaid.length} खुले बिल`), color: 'bg-peach' },
        ]}
      />
      <Panel index={2}>
        <DataTable
          rows={invoices.toReversed()}
          rowKey={(invoice) => invoice.id}
          search={t('Search bill or farmer', 'बिल या किसान खोजें')}
          filters={[t('Status', 'स्थिति'), t('Village', 'गाँव')]}
          exportName="invoices"
          columns={[
            { label: t('Bill', 'बिल'), value: (invoice) => `INV-${invoice.id}` },
            { label: t('Farmer', 'किसान'), value: (invoice) => farmerOf(data, invoice.farmer_id).name },
            { label: t('Village', 'गाँव'), value: (invoice) => farmerOf(data, invoice.farmer_id).village },
            { label: t('Date', 'तारीख़'), value: (invoice) => day(invoice.date) },
            { label: t('Work', 'काम'), value: (invoice) => `${label(invoice.service)}, ${quantityOf(invoice)}` },
            { label: t('Total', 'कुल'), value: totalOf, look: 'money' },
            { label: t('Owes', 'बाकी'), value: dueOf, look: 'money' },
            { label: t('Status', 'स्थिति'), value: invoiceStatus, look: 'status' },
            { label: t('Promise', 'वादा'), value: (invoice) => invoice.promise },
          ]}
          actions={(invoice) => <TextLink to={managerPath(`invoices/${invoice.id}`)}>{t('View', 'देखें')}</TextLink>}
        />
      </Panel>
    </>
  )
}
