import { useState } from 'react'
import { formatMoney, formatRupees } from '../../rates'
import { useSession } from '../../session'
import { KhataArt, SackArt, VioletTractorArt } from '../art'
import { Board, BoardSection, Hero, SideLink, SideList } from '../dashboard'
import { addDays, todayInIndia, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import { MachineName } from '../MachinePhoto'
import { LateTools } from '../manager/LateTools'
import type { Machine, Summary } from '../manager/office'
import { ownerPath, plural, useStaff } from '../staff'
import { Bars, Button, ButtonLink, DataTable, Facts, Status, TextLink } from '../ui'
import type { Loan } from './loans'
import { useMoney, type Money } from './money'
import { seasonOf, type Period } from './period'
import { PeriodTabs } from './PeriodTabs'

const rounded = (amount: string) => formatRupees(Number(amount))

export function OwnerDashboardPage() {
  const { t } = useStaff()
  const { user } = useSession()
  const [period, setPeriod] = useState<Period>('season')
  const money = useMoney(period)
  const dues = useLoad<Summary>('/invoices/summary')
  const equipment = useLoad<{ items: Machine[] }>('/equipment')
  const loans = useLoad<{ items: Loan[] }>('/loans')

  const { data } = money
  const [season, seasonHindi] = seasonOf(todayInIndia()).name
  const during = { today: t('today', 'आज'), week: t('this week', 'इस हफ़्ते'), season: t(`in ${season}`, seasonHindi) }[period]
  const isShort = Number(data?.left) < 0
  const left = data && formatRupees(Math.abs(Number(data.left)))

  return (
    <>
      <Hero
        controls={<PeriodTabs value={period} onChange={setPeriod} />}
        greeting={t(`Hello, ${user?.name}`, `नमस्ते, ${user?.name} जी`)}
        lines={[left ? t(`${left} ${isShort ? 'short' : 'left over'}`, `${left} ${isShort ? 'का घाटा' : 'की बचत'}`) : t('Your business', 'आपका कारोबार'), during]}
        boxed={left}
        body={data ? t(`${rounded(data.cost)} went on diesel, repairs and wages. Loan payments are not taken off.`, `डीज़ल, मरम्मत और वेतन पर ${rounded(data.cost)} ख़र्च हुए। क़र्ज़ की किस्तें इसमें नहीं घटाई गई हैं।`) : t('Loading…', 'लोड हो रहा है…')}
        actions={
          <>
            <ButtonLink to={ownerPath('profit')}>{t('Machine profit', 'मशीन से कमाई')}</ButtonLink>
            <Button look="plain" onClick={() => window.print()}>
              {t('Print or save PDF', 'प्रिंट या PDF')}
            </Button>
          </>
        }
        cards={[
          { label: t('Income', 'कमाई'), value: data ? rounded(data.income) : '…', note: data && t(plural(data.jobs, 'approved job'), `${data.jobs} मंज़ूर काम`), to: ownerPath('profit'), color: 'cream', art: <SackArt /> },
          { label: t('Machines busy', 'मशीनें व्यस्त'), value: data ? `${data.busy_percent}%` : '…', note: data && t(`of ${data.available_hours} hours each`, `हर मशीन के ${data.available_hours} घंटों में से`), to: ownerPath('profit'), color: 'amber', art: <VioletTractorArt /> },
          { label: t('Money owed now', 'अभी बाकी रकम'), value: dues.data ? rounded(dues.data.owed) : '…', note: dues.data && t(plural(dues.data.open_bills, 'open bill'), `${dues.data.open_bills} खुले बिल`), to: ownerPath('dues'), color: 'violet', art: <KhataArt /> },
        ]}
      />
      {!data || !dues.data || !equipment.data || !loans.data ? (
        <Waiting error={money.error ?? dues.error ?? equipment.error ?? loans.error} reload={() => [money, dues, equipment, loans].forEach(({ reload }) => reload())} />
      ) : (
        <Results key={period} money={data} dues={dues.data} machines={equipment.data.items} loans={loans.data.items} />
      )}
    </>
  )
}

function Results({ money, dues, machines, loans }: { money: Money; dues: Summary; machines: Machine[]; loans: Loan[] }) {
  const { t, label } = useStaff()
  const received = Number(money.received_cash) + Number(money.received_upi)
  const { date } = useDates()
  const due = loans.filter(({ next_due }) => next_due && next_due <= addDays(todayInIndia(), 30))
  const byIncome = money.machines.toSorted((a, b) => Number(b.income) - Number(a.income))
  const broken = machines.filter(({ status }) => status === 'breakdown' || status === 'in_repair')
  const late = machines.filter((machine) => !broken.includes(machine) && machine.meter_hours && machine.next_service_hours && Number(machine.meter_hours) > Number(machine.next_service_hours))

  return (
    <Board
      side={
        <>
          <BoardSection index={4} title={t('Who still owes us?', 'किस पर बकाया है?')} action={<TextLink to={ownerPath('dues')}>{t('Details', 'पूरा देखें')}</TextLink>}>
            {dues.owed_by_village.length ? <Bars items={dues.owed_by_village.slice(0, 8).map(({ village, owed }) => ({ label: village, value: Number(owed) }))} /> : <p className="text-sm text-muted">{t('Nobody owes anything.', 'किसी का कुछ बाकी नहीं है।')}</p>}
            <LateTools dues={dues} />
          </BoardSection>
          {(late.length > 0 || broken.length > 0) && (
            <BoardSection index={5} title={t('Machines that need care', 'इन मशीनों पर ध्यान दें')}>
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
            </BoardSection>
          )}
          {due.length > 0 && (
            <BoardSection index={6} title={t('EMIs in the next 30 days', 'अगले 30 दिन की किस्तें')} action={<TextLink to={ownerPath('loans')}>{t('Loans', 'क़र्ज़')}</TextLink>}>
              <Facts items={due.map((loan) => [`${loan.equipment.code}, ${date(loan.next_due!)}`, formatMoney(loan.emi)])} />
            </BoardSection>
          )}
        </>
      }
    >
      <BoardSection index={3} title={t('Which machines made money?', 'किस मशीन ने कमाया?')} action={<TextLink to={ownerPath('profit')}>{t('Details', 'पूरा देखें')}</TextLink>}>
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
      </BoardSection>
      <BoardSection index={5} title={t('Money in', 'मिली रकम')}>
        <Facts
          items={[
            [t('Billed', 'बिल बने'), `${formatMoney(money.billed)} (${money.bills})`],
            [t('Tools returned, on those bills', 'लौटे औज़ार, इन्हीं बिलों में'), formatMoney(money.tool_income)],
            [t('Received in cash', 'नकद मिले'), formatMoney(money.received_cash)],
            [t('Received by UPI', 'UPI से मिले'), formatMoney(money.received_upi)],
            [t('Total received', 'कुल मिले'), <strong key="total">{formatMoney(String(received))}</strong>],
            [t('Loan EMIs paid', 'चुकाई गई किस्तें'), `- ${formatMoney(money.loan_payments)}`],
          ]}
        />
      </BoardSection>
    </Board>
  )
}
