import { useState } from 'react'
import { formatMoney } from '../../rates'
import { useDates } from '../live'
import { Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { DataTable, Figures, Note, PageHead, Panel } from '../ui'
import { useMoney, type MachineMoney } from './money'
import type { Period } from './period'
import { PeriodTabs } from './PeriodTabs'

export function ProfitPage() {
  const { t, label } = useStaff()
  const { date } = useDates()
  const [period, setPeriod] = useState<Period>('season')
  const { data, error, reload } = useMoney(period)
  const amount = (name: string, key: 'income' | 'diesel' | 'repairs' | 'wages' | 'left') => ({ label: name, value: (machine: MachineMoney) => Number(machine[key]), show: (machine: MachineMoney) => formatMoney(machine[key]), right: true })
  const machines = data?.machines.toSorted((a, b) => Number(b.left) - Number(a.left)) ?? []
  const idle = machines.filter(({ jobs }) => jobs === 0).map(({ code }) => code)

  return (
    <>
      <PageHead title={t('Machine profit', 'मशीन से कमाई')} body={data ? `${date(data.from)} - ${date(data.to)}` : ''} />
      <PeriodTabs value={period} onChange={setPeriod} />
      {!data ? (
        <Waiting error={error} reload={reload} />
      ) : (
        <>
          <Figures
            items={[
              { label: t('Income', 'कमाई'), value: formatMoney(data.income) },
              { label: t('Running cost', 'चलाने का ख़र्च'), value: formatMoney(data.cost) },
              { label: t('Left over', 'बचत'), value: formatMoney(data.left) },
            ]}
          />
          {idle.length > 0 && <Note>{t(`No work in this period: ${idle.join(', ')}.`, `इस समय में कोई काम नहीं: ${idle.join(', ')}।`)}</Note>}
          <Panel key={period} index={1}>
            <DataTable
              rows={machines}
              rowKey={(machine) => machine.code}
              highlight={(machine) => machine.jobs === 0}
              filters={[t('Type', 'प्रकार')]}
              exportName={`machine-profit-${data.from}`}
              columns={[
                { label: t('Machine', 'मशीन'), value: (machine) => machine.code },
                { label: t('Type', 'प्रकार'), value: (machine) => label(machine.kind) },
                { label: t('Jobs', 'काम'), value: (machine) => machine.jobs, right: true },
                { label: t('Hours', 'घंटे'), value: (machine) => machine.hours, right: true },
                { label: t('Busy', 'व्यस्त'), value: (machine) => `${machine.busy_percent}%`, right: true },
                amount(t('Income', 'कमाई'), 'income'),
                amount(t('Diesel', 'डीज़ल'), 'diesel'),
                amount(t('Repairs', 'मरम्मत'), 'repairs'),
                amount(t('Wages', 'वेतन'), 'wages'),
                amount(t('Left over', 'बचत'), 'left'),
              ]}
            />
          </Panel>
          <Note>
            {t(
              `Income is work the farmer approved, billed or not. Repairs are parts used. Busy compares the hours worked with ${data.available_hours} hours per machine. Loan payments are not included.`,
              `कमाई में किसान का मंज़ूर किया काम है, बिल बना हो या नहीं। मरम्मत में लगे पुर्ज़े हैं। व्यस्त का हिसाब हर मशीन के ${data.available_hours} घंटों से है। क़र्ज़ की किस्त शामिल नहीं है।`,
            )}
          </Note>
        </>
      )}
    </>
  )
}
