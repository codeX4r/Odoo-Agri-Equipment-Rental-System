import { formatRupees } from '../../rates'
import { dueOf, duesByVillage, farmerOf, owing, sum, totalOf } from '../rules'
import { managerPath, useStaff } from '../staff'
import { Bars, DataTable, PageHead, Panel, PanelTitle, TextLink } from '../ui'

const monthNames: Record<string, [string, string]> = { Mar: ['March', 'मार्च'], Apr: ['April', 'अप्रैल'], Jun: ['June', 'जून'] }

export function DuesPage() {
  const { data, t, label, day } = useStaff()
  const unpaid = owing(data).toSorted((a, b) => dueOf(b) - dueOf(a))
  const total = sum(unpaid, dueOf)
  const months = Object.entries(monthNames).map(([month, name]) => {
    const bills = unpaid.filter((invoice) => invoice.date.endsWith(month))
    return { name: t(...name), count: bills.length, owed: sum(bills, dueOf) }
  })

  return (
    <>
      <PageHead title={t('Dues by village', 'गाँव का बकाया')} body={t(`${formatRupees(total)} owed on ${unpaid.length} bills`, `${unpaid.length} बिलों पर ${formatRupees(total)} बाकी`)} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel index={1}>
          <PanelTitle>{t('Owed by village', 'गाँव के हिसाब से')}</PanelTitle>
          <Bars items={duesByVillage(data)} />
        </Panel>
        <Panel index={2}>
          <PanelTitle>{t('How old are the dues?', 'बकाया कितना पुराना है?')}</PanelTitle>
          <DataTable
            rows={months}
            rowKey={(month) => month.name}
            columns={[
              { label: t('Billed in', 'बिल का महीना'), value: (month) => month.name },
              { label: t('Bills', 'बिल'), value: (month) => month.count, right: true },
              { label: t('Owed', 'बाकी'), value: (month) => month.owed, look: 'money' },
              { label: t('Share', 'हिस्सा'), value: (month) => `${total ? Math.round((100 * month.owed) / total) : 0}%`, right: true },
            ]}
          />
          <p className="mt-3 text-sm text-muted">{t('Many farmers pay for the wheat harvest after they sell at the mandi.', 'कई किसान गेहूँ की कटाई का पैसा मंडी में बेचने के बाद देते हैं।')}</p>
        </Panel>
      </div>
      <Panel index={3}>
        <DataTable
          rows={unpaid}
          rowKey={(invoice) => invoice.id}
          filters={[t('Village', 'गाँव')]}
          exportName="dues-by-village"
          columns={[
            { label: t('Farmer', 'किसान'), value: (invoice) => farmerOf(data, invoice.farmer_id).name },
            { label: t('Village', 'गाँव'), value: (invoice) => farmerOf(data, invoice.farmer_id).village },
            { label: t('Work', 'काम'), value: (invoice) => label(invoice.service) },
            { label: t('Bill date', 'बिल की तारीख़'), value: (invoice) => day(invoice.date) },
            { label: t('Total', 'कुल'), value: totalOf, look: 'money' },
            { label: t('Paid', 'मिले'), value: (invoice) => invoice.paid, look: 'money' },
            { label: t('Owes', 'बाकी'), value: dueOf, look: 'money' },
            { label: t('Promise', 'वादा'), value: (invoice) => invoice.promise },
          ]}
          actions={(invoice) => <TextLink to={managerPath(`invoices/${invoice.id}`)}>INV-{invoice.id}</TextLink>}
        />
      </Panel>
    </>
  )
}
