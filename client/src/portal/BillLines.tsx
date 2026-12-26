import { formatMoney } from '../rates'
import { useDates } from './live'
import type { Invoice } from './manager/office'
import { quantityText } from './operator/work'
import { useStaff } from './staff'
import { DataTable } from './ui'

/** Every job, acre, hour and tool day on a bill, for staff and for the farmer. */
export function BillLines({ invoice }: { invoice: Invoice }) {
  const { t, label } = useStaff()
  const { date } = useDates()
  const rows = [
    ...invoice.lines.map((line) => ({ key: `job ${line.job_id}`, work: label(line.service), done: line.done_at, quantity: quantityText(line.quantity, line.basis, label), rate: line.rate, amount: line.amount })),
    ...invoice.tools.flatMap((tool) => {
      const row = { work: `${label(tool.kind)} ${tool.code}`, done: tool.returned_at }
      const days = (count: number) => t(`${count} ${count === 1 ? 'day' : 'days'}`, `${count} दिन`)
      return [
        { ...row, key: `hire ${tool.loan_id}`, quantity: days(tool.days), rate: tool.day_rate, amount: tool.hire },
        ...(tool.late_days ? [{ ...row, key: `late ${tool.loan_id}`, work: `${row.work}, ${t('late', 'देर')}`, quantity: days(tool.late_days), rate: tool.late_rate, amount: tool.late_charge }] : []),
        ...(Number(tool.extra_damage) ? [{ ...row, key: `damage ${tool.loan_id}`, work: `${row.work}, ${t('damage above the deposit', 'जमा से ज़्यादा नुक़सान')}`, quantity: '-', rate: null, amount: tool.extra_damage }] : []),
      ]
    }),
  ]
  if (rows.length === 0) return null

  return (
    <DataTable
      rows={rows}
      rowKey={(row) => row.key}
      columns={[
        { label: t('Work', 'काम'), value: (row) => row.work, wrap: true },
        { label: t('Date', 'तारीख़'), value: (row) => (row.done ? date(row.done) : '-') },
        { label: t('Quantity', 'मात्रा'), value: (row) => row.quantity, right: true },
        { label: t('Rate', 'दर'), value: (row) => (row.rate ? formatMoney(row.rate) : '-'), right: true },
        { label: t('Amount', 'रकम'), value: (row) => formatMoney(row.amount), right: true },
      ]}
    />
  )
}
