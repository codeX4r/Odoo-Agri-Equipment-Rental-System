import { useState } from 'react'
import { formatMoney } from '../../rates'
import { chartColors } from '../chartColors'
import { PairBars, PieChart } from '../Charts'
import { SideLink, SideList } from '../dashboard'
import { addDays, todayInIndia, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import { MachineName } from '../MachinePhoto'
import { LateTools } from '../manager/LateTools'
import type { Machine, Summary } from '../manager/office'
import { ownerPath, plural, useStaff } from '../staff'
import { Bars, Button, DataTable, Facts, Figures, PageHead, Panel, PanelTitle, Status, TextLink } from '../ui'
import type { Loan } from './loans'
import { useMoney, type Money } from './money'
import type { Period } from './period'
import { PeriodTabs } from './PeriodTabs'

export function OwnerDashboardPage() {
  const { t } = useStaff()
  const [period, setPeriod] = useState<Period>('season')
  const money = useMoney(period)
  const dues = useLoad<Summary>('/invoices/summary')
  const equipment = useLoad<{ items: Machine[] }>('/equipment')
  const loans = useLoad<{ items: Loan[] }>('/loans')

  return (
    <>
      <PageHead title={t('Dashboard', 'डैशबोर्ड')} body={t('Which machines made money, which sat idle and who still owes us', 'किस मशीन ने कमाया, कौन खाली रही और किस पर बकाया है')}>
        <Button look="plain" onClick={() => window.print()}>
          {t('Print or save PDF', 'प्रिंट या PDF')}
        </Button>
      </PageHead>
      <PeriodTabs value={period} onChange={setPeriod} />
      {!money.data || !dues.data || !equipment.data || !loans.data ? (
        <Waiting error={money.error ?? dues.error ?? equipment.error ?? loans.error} reload={() => [money, dues, equipment, loans].forEach(({ reload }) => reload())} />
      ) : (
        <Results key={period} money={money.data} dues={dues.data} machines={equipment.data.items} loans={loans.data.items} />
      )}
    </>
  )
}

function Results({ money, dues, machines, loans }: { money: Money; dues: Summary; machines: Machine[]; loans: Loan[] }) {
  const { t, label } = useStaff()
  const received = Number(money.received_cash) + Number(money.received_upi) + Number(money.received_online)
  const { date } = useDates()
  const due = loans.filter(({ next_due }) => next_due && next_due <= addDays(todayInIndia(), 30))
  const byIncome = money.machines.toSorted((a, b) => Number(b.income) - Number(a.income))
  const earning = byIncome.filter(({ income, cost }) => Number(income) > 0 || Number(cost) > 0).slice(0, 8)
  const broken = machines.filter(({ status }) => status === 'breakdown' || status === 'in_repair')
  const late = machines.filter((machine) => !broken.includes(machine) && machine.meter_hours && machine.next_service_hours && Number(machine.meter_hours) > Number(machine.next_service_hours))

  return (
    <>
      <Figures
        items={[
          { label: t('Income', 'कमाई'), value: formatMoney(money.income), note: t(plural(money.jobs, 'approved job'), `${money.jobs} मंज़ूर काम`), to: ownerPath('profit') },
          { label: t('Running cost', 'चलाने का ख़र्च'), value: formatMoney(money.cost), note: t('diesel, repairs, wages', 'डीज़ल, मरम्मत, वेतन'), to: ownerPath('expenses') },
          { label: t('Left over', 'बचत'), value: formatMoney(money.left), note: t('before loan payments', 'क़र्ज़ की किस्त से पहले'), to: ownerPath('profit') },
          {
            label: t('Machines busy', 'मशीनें व्यस्त'),
            value: `${money.busy_percent}%`,
            note: t(`of ${money.available_hours} hours each`, `हर मशीन के ${money.available_hours} घंटों में से`),
            to: ownerPath('profit'),
          },
          {
            label: t('Money owed now', 'अभी बाकी रकम'),
            value: formatMoney(dues.owed),
            note: t(plural(dues.open_bills, 'open bill'), `${dues.open_bills} खुले बिल`),
            to: ownerPath('dues'),
            color: 'bg-peach',
          },
        ]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-3">
        <div className="grid min-w-0 gap-5 xl:col-span-2">
          <Panel index={3}>
            <PanelTitle action={<TextLink to={ownerPath('profit')}>{t('Details', 'पूरा देखें')}</TextLink>}>{t('Which machines made money?', 'किस मशीन ने कमाया?')}</PanelTitle>
            {earning.length > 0 && (
              <div className="mb-5">
                <PairBars
                  names={[t('Income', 'कमाई'), t('Running cost', 'चलाने का ख़र्च')]}
                  colors={[chartColors.blue, chartColors.orange]}
                  items={earning.map(({ code, income, cost }) => ({ label: code, values: [Number(income), Number(cost)] }))}
                />
              </div>
            )}
            <DataTable
              rows={byIncome}
              rowKey={(machine) => machine.code}
              columns={[
                {
                  label: t('Machine', 'मशीन'),
                  value: (machine) => machine.code,
                  show: (machine) => <MachineName code={machine.code} kind={machine.kind} note={label(machine.kind)} />,
                },
                { label: t('Income', 'कमाई'), value: (machine) => formatMoney(machine.income), right: true },
                { label: t('Cost', 'ख़र्च'), value: (machine) => formatMoney(machine.cost), right: true },
                { label: t('Left over', 'बचत'), value: (machine) => formatMoney(machine.left), right: true },
                { label: t('Busy', 'व्यस्त'), value: (machine) => (machine.jobs ? `${machine.busy_percent}%` : t('Sat idle', 'खाली रही')), right: true },
              ]}
            />
          </Panel>
          <Panel index={5}>
            <PanelTitle>{t('Money in', 'मिली रकम')}</PanelTitle>
            {received > 0 && (
              <div className="mb-4">
                <PieChart
                  total={t('Total received', 'कुल मिले')}
                  items={[
                    { label: t('Cash', 'नकद'), value: Number(money.received_cash), color: chartColors.blue },
                    { label: 'UPI', value: Number(money.received_upi), color: chartColors.orange },
                    { label: t('Online', 'ऑनलाइन'), value: Number(money.received_online), color: chartColors.sky },
                  ]}
                />
              </div>
            )}
            <Facts
              items={[
                [t('Billed', 'बिल बने'), `${formatMoney(money.billed)} (${money.bills})`],
                [t('Tools returned, on those bills', 'लौटे औज़ार, इन्हीं बिलों में'), formatMoney(money.tool_income)],
                [t('Total received', 'कुल मिले'), <strong key="total">{formatMoney(String(received))}</strong>],
                [t('Loan EMIs paid', 'चुकाई गई किस्तें'), `- ${formatMoney(money.loan_payments)}`],
              ]}
            />
          </Panel>
        </div>
        <div className="grid min-w-0 gap-5">
          {Number(money.cost) > 0 && (
            <Panel index={4}>
              <PanelTitle action={<TextLink to={ownerPath('expenses')}>{t('Details', 'पूरा देखें')}</TextLink>}>{t('Where the money goes', 'ख़र्च कहाँ होता है')}</PanelTitle>
              <PieChart
                total={t('Running cost', 'चलाने का ख़र्च')}
                items={[
                  { label: t('Diesel', 'डीज़ल'), value: Number(money.diesel), color: chartColors.blue },
                  { label: t('Repairs', 'मरम्मत'), value: Number(money.repairs), color: chartColors.orange },
                  { label: t('Wages', 'वेतन'), value: Number(money.wages), color: chartColors.sky },
                ]}
              />
            </Panel>
          )}
          <Panel index={4}>
            <PanelTitle action={<TextLink to={ownerPath('dues')}>{t('Details', 'पूरा देखें')}</TextLink>}>{t('Who still owes us?', 'किस पर बकाया है?')}</PanelTitle>
            {dues.owed_by_village.length ? (
              <Bars items={dues.owed_by_village.slice(0, 8).map(({ village, owed }) => ({ label: village, value: Number(owed) }))} />
            ) : (
              <p className="text-sm text-muted">{t('Nobody owes anything.', 'किसी का कुछ बाकी नहीं है।')}</p>
            )}
            <LateTools dues={dues} />
          </Panel>
          {(late.length > 0 || broken.length > 0) && (
            <Panel index={5}>
              <PanelTitle>{t('Machines that need care', 'इन मशीनों पर ध्यान दें')}</PanelTitle>
              <SideList>
                {broken.map(({ code, issue, status }) => (
                  <SideLink key={code} to={ownerPath('equipment')}>
                    <span className="flex items-center justify-between gap-3">
                      <strong className="font-semibold">{code}</strong>
                      <Status value={status === 'breakdown' ? 'Breakdown' : 'In repair'} />
                    </span>
                    <span className="text-muted">{issue}</span>
                  </SideLink>
                ))}
                {late.map(({ code, meter_hours, next_service_hours }) => {
                  const hours = Math.round(Number(meter_hours) - Number(next_service_hours))
                  return (
                    <SideLink key={code} to={ownerPath('equipment')}>
                      <strong className="font-semibold">{code}</strong> {t(`service ${hours} h late`, `सर्विस ${hours} घंटे देर`)}
                    </SideLink>
                  )
                })}
              </SideList>
            </Panel>
          )}
          {due.length > 0 && (
            <Panel index={6}>
              <PanelTitle action={<TextLink to={ownerPath('loans')}>{t('Loans', 'क़र्ज़')}</TextLink>}>{t('EMIs in the next 30 days', 'अगले 30 दिन की किस्तें')}</PanelTitle>
              <Facts items={due.map((loan) => [`${loan.equipment.code}, ${date(loan.next_due!)}`, formatMoney(loan.emi)])} />
            </Panel>
          )}
        </div>
      </div>
    </>
  )
}
