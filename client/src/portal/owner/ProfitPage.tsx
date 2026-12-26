import { formatRupees } from '../../rates'
import { busyShare, leftOver, runningCost, sum } from '../rules'
import { useStaff } from '../staff'
import { DataTable, Figures, Note, PageHead, Panel } from '../ui'

export function ProfitPage() {
  const { data, t, label } = useStaff()
  const machines = data.machines.toSorted((a, b) => leftOver(b) - leftOver(a))
  const lowest = machines.at(-1)!
  const mostRepaired = machines.toSorted((a, b) => b.season.repairs - a.season.repairs)[0]

  return (
    <>
      <PageHead title={t('Machine profit', 'मशीन से कमाई')} body={t('Rabi 2026-27. Left over is income less diesel, repairs and wages, before loan payments.', 'रबी 2026-27। बचत = कमाई - डीज़ल, मरम्मत और वेतन। क़र्ज़ की किस्त अलग है।')} />
      <Figures
        items={[
          { label: t('Income', 'कमाई'), value: formatRupees(sum(machines, (machine) => machine.season.income)) },
          { label: t('Running cost', 'चलाने का ख़र्च'), value: formatRupees(sum(machines, runningCost)) },
          { label: t('Left over', 'बचत'), value: formatRupees(sum(machines, leftOver)) },
        ]}
      />
      <Note>
        {t(
          `${lowest.code} left the least over. It was busy ${busyShare(lowest)}% of its available hours. ${mostRepaired.code} had the highest repair bill, ${formatRupees(mostRepaired.season.repairs)}.`,
          `${lowest.code} से सबसे कम बचत हुई। यह उपलब्ध घंटों में से ${busyShare(lowest)}% व्यस्त रही। मरम्मत पर सबसे ज़्यादा ख़र्च ${mostRepaired.code} का था, ${formatRupees(mostRepaired.season.repairs)}।`,
        )}
      </Note>
      <Panel index={1}>
        <DataTable
          rows={machines}
          rowKey={(machine) => machine.code}
          highlight={(machine) => machine === lowest}
          filters={[t('Type', 'प्रकार')]}
          exportName="machine-profit"
          columns={[
            { label: t('Machine', 'मशीन'), value: (machine) => machine.code },
            { label: t('Type', 'प्रकार'), value: (machine) => label(machine.kind) },
            { label: t('Jobs', 'काम'), value: (machine) => machine.season.jobs, right: true },
            { label: t('Hours', 'घंटे'), value: (machine) => machine.season.worked, right: true },
            { label: t('Busy', 'व्यस्त'), value: (machine) => `${busyShare(machine)}%`, right: true },
            { label: t('Income', 'कमाई'), value: (machine) => machine.season.income, look: 'money' },
            { label: t('Diesel', 'डीज़ल'), value: (machine) => machine.season.diesel, look: 'money' },
            { label: t('Repairs', 'मरम्मत'), value: (machine) => machine.season.repairs, look: 'money' },
            { label: t('Wages', 'वेतन'), value: (machine) => machine.season.wages, look: 'money' },
            { label: t('Left over', 'बचत'), value: leftOver, look: 'money' },
          ]}
        />
      </Panel>
    </>
  )
}
