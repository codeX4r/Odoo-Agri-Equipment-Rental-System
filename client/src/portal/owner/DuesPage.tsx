import { localesOf } from '../../languages'
import { formatMoney } from '../../rates'
import { dayInIndia, named, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import { LateTools } from '../manager/LateTools'
import { workOn, type Invoice, type Summary } from '../manager/office'
import { sum } from '../rules'
import { managerPath, plural, useStaff } from '../staff'
import { Bars, DataTable, PageHead, Panel, PanelTitle, TextLink } from '../ui'
import { loadOpenBills } from './openBills'

const owed = (bills: Invoice[]) => sum(bills, ({ balance }) => Number(balance))

export function DuesPage() {
  const { t, label, language } = useStaff()
  const { date } = useDates()
  const { data: bills, error, reload } = useLoad('open bills', loadOpenBills)
  const summary = useLoad<Summary>('/invoices/summary')
  if (!bills) return <Waiting error={error} reload={reload} />

  const total = owed(bills)
  const group = (key: (bill: Invoice) => string) =>
    [...new Set(bills.map(key))].map((name) => {
      const items = bills.filter((bill) => key(bill) === name)
      return { name, count: items.length, owed: owed(items) }
    })
  const months = group(({ created_at }) => dayInIndia(created_at).slice(0, 7)).sort((a, b) => a.name.localeCompare(b.name))
  const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString(localesOf(language), { month: 'long', year: 'numeric', timeZone: 'UTC' })

  return (
    <>
      <PageHead title={t('Dues by village', 'गाँव का बकाया')} body={t(`${formatMoney(String(total))} owed on ${plural(bills.length, 'bill')}`, `${bills.length} बिलों पर ${formatMoney(String(total))} बाकी`)} />
      {summary.data && summary.data.late_tools > 0 && (
        <Panel>
          <PanelTitle>{t('Tools not returned', 'औज़ार जो नहीं लौटे')}</PanelTitle>
          <LateTools dues={summary.data} />
        </Panel>
      )}
      {bills.length === 0 ? (
        <Panel>{t('Nobody owes anything.', 'किसी का कुछ बाकी नहीं है।')}</Panel>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel index={1}>
              <PanelTitle>{t('Owed by village', 'गाँव के हिसाब से')}</PanelTitle>
              <Bars items={group(({ farmer }) => farmer.village).sort((a, b) => b.owed - a.owed).map((village) => ({ label: village.name, value: village.owed }))} />
            </Panel>
            <Panel index={2}>
              <PanelTitle>{t('How old are the dues?', 'बकाया कितना पुराना है?')}</PanelTitle>
              <DataTable
                rows={months}
                rowKey={(month) => month.name}
                columns={[
                  { label: t('Billed in', 'बिल का महीना'), value: (month) => monthName(month.name) },
                  { label: t('Bills', 'बिल'), value: (month) => month.count, right: true },
                  { label: t('Owed', 'बाकी'), value: (month) => month.owed, look: 'money' },
                  { label: t('Share', 'हिस्सा'), value: (month) => `${Math.round((100 * month.owed) / total)}%`, right: true },
                ]}
              />
              <p className="mt-3 text-sm text-muted">{t('Many farmers pay after they sell the crop at the mandi.', 'कई किसान मंडी में फ़सल बेचने के बाद पैसा देते हैं।')}</p>
            </Panel>
          </div>
          <Panel index={3}>
            <DataTable
              rows={bills}
              rowKey={(bill) => bill.id}
              filters={[t('Village', 'गाँव')]}
              exportName="dues-by-village"
              columns={[
                { label: t('Farmer', 'किसान'), value: (bill) => bill.farmer.name },
                { label: t('Village', 'गाँव'), value: (bill) => bill.farmer.village },
                { label: t('Work', 'काम'), value: (bill) => workOn(bill, label), wrap: true },
                { label: t('Bill date', 'बिल की तारीख़'), value: (bill) => date(bill.created_at) },
                { label: t('Total', 'कुल'), value: (bill) => formatMoney(bill.total), right: true },
                { label: t('Owes', 'बाकी'), value: (bill) => formatMoney(bill.balance), right: true },
                { label: t('Status', 'स्थिति'), value: (bill) => named(bill.status), look: 'status' },
                { label: t('Promise', 'वादा'), value: (bill) => (bill.promised_on ? date(bill.promised_on) : '-') },
              ]}
              actions={(bill) => <TextLink to={managerPath(`invoices/${bill.id}`)}>INV-{bill.id}</TextLink>}
            />
          </Panel>
        </>
      )}
    </>
  )
}
