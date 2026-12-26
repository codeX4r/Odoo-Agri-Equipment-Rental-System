import { useState } from 'react'
import { formatRupees } from '../../rates'
import { today, toTime } from '../data'
import { busyShare, dueOf, duesByVillage, leftOver, owing, runningCost, sum, totalOf } from '../rules'
import { ownerPath, plural, useStaff } from '../staff'
import { Bars, Button, Facts, Figures, PageHead, Panel, PanelTitle, Tabs, TextLink } from '../ui'

export function OwnerDashboardPage() {
  const { data, t, day } = useStaff()
  const [period, setPeriod] = useState<'season' | 'week' | 'today'>('season')
  const { machines, loans, subsidy } = data
  const seasonTotal = (value: (machine: (typeof machines)[number]) => number) => sum(machines, value)
  const owed = {
    label: t('Money owed now', 'अभी बाकी रकम'),
    value: formatRupees(sum(owing(data), dueOf)),
    note: t(`${owing(data).length} open bills`, `${owing(data).length} खुले बिल`),
    to: ownerPath('dues'),
    color: 'bg-peach',
  }

  const since = period === 'today' ? today : '14 Jun'
  const isRecent = ({ date }: { date: string }) => toTime(date) >= toTime(since)
  const bills = data.invoices.filter(isRecent)
  const earlierPaid = (invoice: (typeof bills)[number]) => invoice.paid - sum(data.payments.filter((payment) => payment.invoice_id === invoice.id), (payment) => payment.amount)
  const received = sum(data.payments.filter(isRecent), (payment) => payment.amount) + sum(bills, earlierPaid)
  const fuel = data.fuel.filter(isRecent)

  const figures =
    period === 'season'
      ? [
          { label: t('Income', 'कमाई'), value: formatRupees(seasonTotal((machine) => machine.season.income)), note: t(plural(seasonTotal((machine) => machine.season.jobs), 'job'), `${seasonTotal((machine) => machine.season.jobs)} काम`), to: ownerPath('profit') },
          { label: t('Running cost', 'चलाने का ख़र्च'), value: formatRupees(seasonTotal(runningCost)), note: t('diesel, repairs, wages', 'डीज़ल, मरम्मत, वेतन'), to: ownerPath('expenses') },
          { label: t('Left over', 'बचत'), value: formatRupees(seasonTotal(leftOver)), note: t('before loan payments', 'क़र्ज़ की किस्त से पहले'), to: ownerPath('profit') },
          { label: t('Machines busy', 'मशीनें व्यस्त'), value: `${Math.round((100 * seasonTotal((machine) => machine.season.worked)) / seasonTotal((machine) => machine.season.available))}%`, note: t('of available hours', 'उपलब्ध घंटों में से') },
          owed,
        ]
      : [
          { label: t('Billed', 'बिल बने'), value: formatRupees(sum(bills, totalOf)), note: t(plural(bills.length, 'bill'), `${bills.length} बिल`) },
          { label: t('Received', 'मिले'), value: formatRupees(received), note: t('cash and UPI', 'नकद और UPI') },
          { label: t('Diesel bought', 'डीज़ल ख़रीदा'), value: formatRupees(sum(fuel, (entry) => entry.cost)), note: `${sum(fuel, (entry) => entry.litres)} ${t('litres', 'लीटर')}`, to: ownerPath('expenses') },
          owed,
        ]

  return (
    <>
      <PageHead title={t('Dashboard', 'डैशबोर्ड')} body={t('Which machines made money, which sat idle and who still owes us', 'किस मशीन ने कमाया, कौन खाली रही और किस पर बकाया है')}>
        <Button look="plain" onClick={() => window.print()}>
          {t('Print or save PDF', 'प्रिंट या PDF')}
        </Button>
      </PageHead>
      <Tabs
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'season', label: t('Season (Rabi 2026-27)', 'सीज़न (रबी 2026-27)') },
          { value: 'week', label: t('This week', 'इस हफ़्ते') },
          { value: 'today', label: t('Today', 'आज') },
        ]}
      />
      <Figures key={period} items={figures} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel index={3}>
          <PanelTitle action={<TextLink to={ownerPath('profit')}>{t('Details', 'पूरा देखें')}</TextLink>}>{t('Left over by machine, season', 'मशीन के हिसाब से बचत, सीज़न')}</PanelTitle>
          <Bars items={machines.map((machine) => ({ label: machine.code, value: leftOver(machine) })).sort((a, b) => b.value - a.value)} />
        </Panel>
        <div className="grid min-w-0 gap-4">
          <Panel index={4}>
            <PanelTitle action={<TextLink to={ownerPath('dues')}>{t('Details', 'पूरा देखें')}</TextLink>}>{t('Money owed by village', 'गाँव के हिसाब से बकाया')}</PanelTitle>
            <Bars items={duesByVillage(data)} />
          </Panel>
          <Panel index={5}>
            <PanelTitle>{t('Sat idle most', 'सबसे ज़्यादा खाली')}</PanelTitle>
            <Facts
              items={machines
                .toSorted((a, b) => busyShare(a) - busyShare(b))
                .slice(0, 4)
                .map((machine) => [machine.code, t(`${busyShare(machine)}% busy`, `${busyShare(machine)}% व्यस्त`)])}
            />
          </Panel>
          <Panel index={6}>
            <PanelTitle action={<TextLink to={ownerPath('loans')}>{t('Loans', 'क़र्ज़')}</TextLink>}>{t('Coming up', 'आगे क्या है')}</PanelTitle>
            <Facts
              items={[
                ...loans.filter((loan) => !loan.status.startsWith('Paid')).map((loan) => [`EMI ${loan.machine}, ${day(loan.due)}`, formatRupees(loan.emi)] as [string, string]),
                ...machines.filter((machine) => machine.meter > machine.next_service).map((machine) => [t(`${machine.code} service`, `${machine.code} सर्विस`), t(`${machine.meter - machine.next_service} h late`, `${machine.meter - machine.next_service} घंटे देर`)] as [string, string]),
                [t(`Subsidy for ${subsidy.machine}`, `${subsidy.machine} की सब्सिडी`), formatRupees(subsidy.claim)],
              ]}
            />
          </Panel>
        </div>
      </div>
    </>
  )
}
