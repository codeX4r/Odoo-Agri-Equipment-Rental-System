import { useState } from 'react'
import { api } from '../../api'
import { formatMoney } from '../../rates'
import { todayInIndia, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import type { Loan } from '../manager/tools'
import type { Booking, Page } from '../operator/work'
import { useStaff } from '../staff'
import { Button, DataTable, PageHead, Panel, PanelTitle, Tabs } from '../ui'
import type { Money } from './money'
import { loadOpenBills } from './openBills'
import type { Pay } from './PayPage'
import { startOf, type Period } from './period'
import { PeriodTabs } from './PeriodTabs'

const names = ['summary', 'profit', 'dues', 'pay', 'tools'] as const
type Name = (typeof names)[number]

async function loadReport(name: Name, period: Period) {
  const money = () => api<Money>('GET', `/reports/money?from=${startOf(period, todayInIndia())}`)
  if (name === 'summary') return { name, money: await money(), queue: await api<Page<Booking>>('GET', '/bookings?status=queued&limit=100') } as const
  if (name === 'profit') return { name, money: await money() } as const
  if (name === 'dues') return { name, bills: await loadOpenBills() } as const
  if (name === 'pay') return { name, pay: await api<Pay>('GET', '/pay') } as const
  return { name, loans: (await api<{ items: { loan: Loan | null }[] }>('GET', '/tools')).items.flatMap(({ loan }) => loan ?? []) } as const
}

/** Numbers to share. Farmer phone numbers are left out. */
export function ReportsPage() {
  const { t, label } = useStaff()
  const { date } = useDates()
  const [name, setName] = useState<Name>('summary')
  const [period, setPeriod] = useState<Period>('today')
  const { data, error, reload } = useLoad(`report ${name} ${period}`, () => loadReport(name, period))
  const titles: Record<Name, string> = {
    summary: t('Summary', 'सारांश'),
    profit: t('Machine profit', 'मशीन से कमाई'),
    dues: t('Dues by village', 'गाँव का बकाया'),
    pay: t('Operator pay', 'ऑपरेटर का वेतन'),
    tools: t('Tools with farmers', 'किसानों के पास औज़ार'),
  }
  const hasPeriod = name === 'summary' || name === 'profit'

  function table(): { headings: string[]; rows: (string | number)[][] } {
    if (data?.name === 'summary') {
      const { money, queue } = data
      return {
        headings: [t('Measure', 'क्या'), t('Value', 'कितना')],
        rows: [
          [t('Jobs approved', 'मंज़ूर काम'), money.jobs],
          [t('Income', 'कमाई'), formatMoney(money.income)],
          [t('Diesel', 'डीज़ल'), `${formatMoney(money.diesel)} (${Number(money.litres)} L)`],
          [t('Repairs', 'मरम्मत'), formatMoney(money.repairs)],
          [t('Operator wages', 'ऑपरेटर का वेतन'), formatMoney(money.wages)],
          [t('Left over', 'बचत'), formatMoney(money.left)],
          [t('Billed', 'बिल बने'), formatMoney(money.billed)],
          [t('Received in cash', 'नकद मिले'), formatMoney(money.received_cash)],
          [t('Received by UPI', 'UPI से मिले'), formatMoney(money.received_upi)],
          [t('Received online', 'ऑनलाइन मिले'), formatMoney(money.received_online)],
          [t('Tools returned, on bills', 'लौटे औज़ार, बिल में'), formatMoney(money.tool_income)],
          [t('Machines busy', 'मशीनें व्यस्त'), `${money.busy_percent}%`],
          [t('Waiting in the queue now', 'अभी कतार में'), queue.next_cursor ? '100+' : queue.items.length],
        ],
      }
    }
    if (data?.name === 'profit') {
      return {
        headings: [t('Machine', 'मशीन'), t('Jobs', 'काम'), t('Hours', 'घंटे'), t('Income', 'कमाई'), t('Running cost', 'ख़र्च'), t('Left over', 'बचत'), t('Busy', 'व्यस्त')],
        rows: data.money.machines.map((m) => [m.code, m.jobs, m.hours, formatMoney(m.income), formatMoney(m.cost), formatMoney(m.left), `${m.busy_percent}%`]),
      }
    }
    if (data?.name === 'dues') {
      return {
        headings: [t('Village', 'गाँव'), t('Farmer', 'किसान'), t('Bill', 'बिल'), t('Bill date', 'बिल की तारीख़'), t('Owes', 'बाकी')],
        rows: data.bills.toSorted((a, b) => a.farmer.village.localeCompare(b.farmer.village)).map((bill) => [bill.farmer.village, bill.farmer.name, `INV-${bill.id}`, date(bill.created_at), formatMoney(bill.balance)]),
      }
    }
    if (data?.name === 'pay') {
      return { headings: [t('Operator', 'ऑपरेटर'), t('Jobs', 'काम'), t('Hours', 'घंटे'), t('To pay', 'देना है')], rows: data.pay.items.map((o) => [o.name, o.jobs, o.hours, formatMoney(o.amount)]) }
    }
    return {
      headings: [t('Tool', 'औज़ार'), t('Farmer', 'किसान'), t('Village', 'गाँव'), t('Due', 'लौटाना'), t('Days late', 'देर के दिन')],
      rows: data?.name === 'tools' ? data.loans.map((loan) => [`${loan.tool.code} ${label(loan.tool.kind)}`, loan.farmer.name, loan.farmer.village, date(loan.due_on), loan.late_days]) : [],
    }
  }
  const { headings, rows } = table()

  return (
    <>
      <PageHead title={t('Reports', 'रिपोर्ट')} body={t('Choose, check, then export. Farmer phone numbers are left out.', 'चुनें, देखें, फिर निकालें। किसानों के फ़ोन नंबर शामिल नहीं हैं।')}>
        <Button look="plain" onClick={() => window.print()}>
          {t('Print or save PDF', 'प्रिंट या PDF')}
        </Button>
      </PageHead>
      <Tabs value={name} onChange={setName} options={names.map((value) => ({ value, label: titles[value] }))} />
      {hasPeriod && <PeriodTabs value={period} onChange={setPeriod} />}
      {!data ? (
        <Waiting error={error} reload={reload} />
      ) : (
        <Panel key={`${name} ${period}`} index={1}>
          <PanelTitle>
            {titles[name]} · {data.name === 'summary' || data.name === 'profit' ? `${date(data.money.from)} - ${date(data.money.to)}` : date(todayInIndia())}
          </PanelTitle>
          {rows.length === 0 ? (
            <p className="text-sm">{t('Nothing to show.', 'दिखाने को कुछ नहीं है।')}</p>
          ) : (
            <DataTable rows={rows} rowKey={(row) => rows.indexOf(row)} exportName={`report-${name}`} columns={headings.map((heading, index) => ({ label: heading, value: (row: (string | number)[]) => row[index] }))} />
          )}
        </Panel>
      )}
    </>
  )
}
