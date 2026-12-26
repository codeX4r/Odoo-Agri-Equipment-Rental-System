import { useState } from 'react'
import { formatMoney } from '../../rates'
import { useDates, useLoad, useSend } from '../live'
import { Problem } from '../liveUi'
import { useStaff } from '../staff'
import { Button, DataTable, Panel, PanelTitle, TextButton } from '../ui'

export type Cash = {
  items: { id: number; name: string; amount: string; payments: { id: number; invoice_id: number; farmer: string; amount: string; received_at: string }[] }[]
  handovers: { id: number; operator: string; amount: string; received_by: string; received_at: string }[]
}

/** Cash operators collected in the field and have not given to the office yet. Hidden while there is none. */
export function CashPanel() {
  const { t } = useStaff()
  const { date } = useDates()
  const { data, reload } = useLoad<Cash>('/cash')
  const { send, busy, failure } = useSend()
  const [counting, setCounting] = useState<number | null>(null)
  if (!data || data.items.length + data.handovers.length === 0) return null

  const operator = data.items.find(({ id }) => id === counting)
  async function take() {
    await send('/cash', { operator_id: operator!.id, amount: operator!.amount })
    setCounting(null)
    reload()
  }

  return (
    <Panel index={2}>
      <PanelTitle>{t('Cash with operators', 'ऑपरेटरों के पास नकद')}</PanelTitle>
      <Problem error={failure} />
      {data.items.length === 0 ? (
        <p className="text-sm">{t('All cash has reached the office.', 'सारा नकद दफ़्तर पहुँच गया है।')}</p>
      ) : (
        <DataTable
          rows={data.items}
          rowKey={(item) => item.id}
          columns={[
            { label: t('Operator', 'ऑपरेटर'), value: (item) => item.name },
            { label: t('Carries', 'पास में'), value: (item) => formatMoney(item.amount), right: true },
            { label: t('From', 'किससे'), value: (item) => item.payments.map((payment) => `${payment.farmer} ${formatMoney(payment.amount)}`).join(', '), wrap: true },
          ]}
          actions={(item) => <TextButton onClick={() => setCounting(item.id)}>{t('Take cash', 'नकद लें')}</TextButton>}
        />
      )}
      {operator && (
        <div className="my-4 rounded-card border border-ink/25 bg-cream/60 p-4">
          <p className="mb-3 font-semibold">{t(`Did you count ${formatMoney(operator.amount)} from ${operator.name}?`, `क्या आपने ${operator.name} से ${formatMoney(operator.amount)} गिनकर लिए?`)}</p>
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy} onClick={take}>
              {t('Yes, I have it', 'हाँ, मिल गए')}
            </Button>
            <Button look="plain" onClick={() => setCounting(null)}>
              {t('Cancel', 'रहने दें')}
            </Button>
          </div>
        </div>
      )}
      {data.handovers[0] && (
        <p className="mt-3 text-sm text-muted">
          {t('Last received', 'पिछली बार मिला')}: {formatMoney(data.handovers[0].amount)}, {data.handovers[0].operator}, {date(data.handovers[0].received_at)} ({data.handovers[0].received_by})
        </p>
      )}
    </Panel>
  )
}
