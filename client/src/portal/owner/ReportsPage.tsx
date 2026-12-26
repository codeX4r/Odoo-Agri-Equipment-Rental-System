import { useState } from 'react'
import { formatRupees } from '../../rates'
import { jobsToday } from '../dashboard'
import { today } from '../data'
import { busyShare, dueOf, farmerOf, lateDays, leftOver, owing, queueOf, runningCost, sum, toolStatus, totalOf } from '../rules'
import { useStaff } from '../staff'
import { Button, DataTable, PageHead, Panel, PanelTitle, Tabs } from '../ui'

type Report = { name: string; about: string; headings: string[]; rows: (string | number)[][] }

function useReports(): Record<'daily' | 'profit' | 'dues' | 'pay' | 'diesel' | 'tools', Report> {
  const { data, t, label, day } = useStaff()
  const jobs = jobsToday(data)
  const isToday = ({ date }: { date: string }) => date === today
  const count = (status: string) => jobs.filter((job) => job.status === status).length

  return {
    daily: {
      name: t('Daily summary', 'दिन का सारांश'),
      about: day(today),
      headings: [t('Measure', 'क्या'), t('Value', 'कितना')],
      rows: [
        [t('Jobs planned', 'तय काम'), jobs.length],
        [t('Jobs completed', 'पूरे काम'), count('Completed')],
        [t('Jobs running', 'चल रहे काम'), data.jobs.filter((job) => job.status === 'Running').length],
        [t('Waiting for approval', 'मंज़ूरी बाकी'), data.jobs.filter((job) => job.status === 'Awaiting approval').length],
        [t('Billed', 'बिल बने'), formatRupees(sum(data.invoices.filter(isToday), totalOf))],
        [t('Received', 'मिले'), formatRupees(sum(data.payments.filter(isToday), (payment) => payment.amount))],
        [t('Diesel bought', 'डीज़ल ख़रीदा'), formatRupees(sum(data.fuel.filter(isToday), (entry) => entry.cost))],
        [t('Machines broken down', 'ख़राब मशीनें'), data.machines.filter((machine) => machine.status === 'Breakdown').length],
        [t('Bookings waiting in queue', 'कतार में बुकिंग'), queueOf(data).length],
      ],
    },
    profit: {
      name: t('Machine profit', 'मशीन से कमाई'),
      about: t('Rabi 2026-27', 'रबी 2026-27'),
      headings: [t('Machine', 'मशीन'), t('Income', 'कमाई'), t('Running cost', 'ख़र्च'), t('Left over', 'बचत'), t('Busy', 'व्यस्त')],
      rows: data.machines.map((machine) => [machine.code, formatRupees(machine.season.income), formatRupees(runningCost(machine)), formatRupees(leftOver(machine)), `${busyShare(machine)}%`]),
    },
    dues: {
      name: t('Dues by village', 'गाँव का बकाया'),
      about: t('All open bills', 'सभी खुले बिल'),
      headings: [t('Village', 'गाँव'), t('Farmer', 'किसान'), t('Bill', 'बिल'), t('Bill date', 'बिल की तारीख़'), t('Owes', 'बाकी')],
      rows: owing(data).map((invoice) => [farmerOf(data, invoice.farmer_id).village, farmerOf(data, invoice.farmer_id).name, `INV-${invoice.id}`, day(invoice.date), formatRupees(dueOf(invoice))]),
    },
    pay: {
      name: t('Operator pay', 'ऑपरेटर का वेतन'),
      about: t('1 to 15 June', '1 से 15 जून'),
      headings: [t('Operator', 'ऑपरेटर'), t('Hours', 'घंटे'), t('Pay', 'वेतन')],
      rows: data.operators.map((operator) => [operator.name, operator.hours_june, formatRupees(operator.hours_june * data.wage)]),
    },
    diesel: {
      name: t('Diesel use', 'डीज़ल का उपयोग'),
      about: t('This week', 'इस हफ़्ते'),
      headings: [t('Machine', 'मशीन'), t('Date', 'तारीख़'), t('Job', 'काम'), t('Litres', 'लीटर'), t('Cost', 'क़ीमत')],
      rows: data.fuel.map((entry) => [entry.machine, day(entry.date), entry.job ?? '-', entry.litres, formatRupees(entry.cost)]),
    },
    tools: {
      name: t('Tool rentals', 'औज़ार किराया'),
      about: t('This month', 'इस महीने'),
      headings: [t('Tool', 'औज़ार'), t('Farmer', 'किसान'), t('Due', 'लौटाना'), t('Days late', 'देर के दिन'), t('Status', 'स्थिति')],
      rows: data.toolLoans.map((loan) => [loan.tool, farmerOf(data, loan.farmer_id).name, day(loan.due), lateDays(loan), label(toolStatus(loan))]),
    },
  }
}

export function ReportsPage() {
  const { t } = useStaff()
  const reports = useReports()
  const [name, setName] = useState<keyof typeof reports>('daily')
  const report = reports[name]

  return (
    <>
      <PageHead title={t('Reports', 'रिपोर्ट')} body={t('Choose, check, then export. Farmer phone numbers are left out.', 'चुनें, देखें, फिर निकालें। किसानों के फ़ोन नंबर शामिल नहीं हैं।')}>
        <Button look="plain" onClick={() => window.print()}>
          {t('Print or save PDF', 'प्रिंट या PDF')}
        </Button>
      </PageHead>
      <Tabs value={name} onChange={setName} options={(Object.keys(reports) as (keyof typeof reports)[]).map((value) => ({ value, label: reports[value].name }))} />
      <Panel key={name} index={1}>
        <PanelTitle>
          {report.name} · {report.about}
        </PanelTitle>
        <DataTable
          rows={report.rows}
          rowKey={(row) => report.rows.indexOf(row)}
          exportName={`report-${name}`}
          columns={report.headings.map((label, index) => ({ label, value: (row: Report['rows'][number]) => row[index] }))}
        />
      </Panel>
    </>
  )
}
