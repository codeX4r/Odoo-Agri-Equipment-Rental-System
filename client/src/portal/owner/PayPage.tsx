import { useState } from 'react'
import { formatMoney } from '../../rates'
import { useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { sum } from '../rules'
import { ownerPath, plural, useStaff } from '../staff'
import { Button, DataTable, Figures, Note, PageHead, Panel, PanelTitle, TextButton, TextLink } from '../ui'

export type Pay = {
  wage: string
  items: { id: number; name: string; phone: string | null; jobs: number; hours: string; amount: string }[]
  payouts: { id: number; operator: string; hours: string; wage: string; amount: string; paid_at: string }[]
}

export function PayPage() {
  const { t } = useStaff()
  const { date } = useDates()
  const { data, error, reload } = useLoad<Pay>('/pay')
  const { send, busy, failure } = useSend()
  const [paying, setPaying] = useState<number | null>(null)
  if (!data) return <Waiting error={error} reload={reload} />

  const chosen = data.items.find(({ id }) => id === paying)
  async function pay() {
    await send('/pay', { operator_id: chosen!.id, amount: chosen!.amount })
    setPaying(null)
    reload()
  }

  return (
    <>
      <PageHead title={t('Operator pay', 'ऑपरेटर का वेतन')} body={t(`${formatMoney(data.wage)} for each hour on the meter`, `मीटर के हर घंटे के ${formatMoney(data.wage)}`)} />
      <Figures
        items={[
          { label: t('Operators', 'ऑपरेटर'), value: data.items.length },
          { label: t('Hours not paid yet', 'जिन घंटों का वेतन बाकी है'), value: sum(data.items, ({ hours }) => Number(hours)).toFixed(2), note: t('from approved jobs', 'मंज़ूर काम से') },
          { label: t('To pay', 'देना है'), value: formatMoney(String(sum(data.items, ({ amount }) => Number(amount)))), color: 'bg-amber' },
        ]}
      />
      <Problem error={failure} />
      {chosen && (
        <Panel key={chosen.id}>
          <PanelTitle>{t(`Pay ${chosen.name} ${formatMoney(chosen.amount)}?`, `${chosen.name} को ${formatMoney(chosen.amount)} दें?`)}</PanelTitle>
          <p className="mb-4 text-sm">{t(`For ${chosen.hours} hours in ${plural(chosen.jobs, 'job')}. Give the money first, then record it here.`, `${chosen.jobs} काम के ${chosen.hours} घंटे। पहले पैसे दें, फिर यहाँ दर्ज करें।`)}</p>
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy} onClick={pay}>
              {t('Yes, it is paid', 'हाँ, दे दिया')}
            </Button>
            <Button look="plain" onClick={() => setPaying(null)}>
              {t('Cancel', 'रहने दें')}
            </Button>
          </div>
        </Panel>
      )}
      <Panel index={2}>
        <DataTable
          rows={data.items}
          rowKey={(operator) => operator.id}
          exportName="operator-pay"
          columns={[
            { label: t('Operator', 'ऑपरेटर'), value: (operator) => operator.name },
            { label: t('Phone', 'फ़ोन'), value: (operator) => operator.phone ?? '-' },
            { label: t('Jobs', 'काम'), value: (operator) => operator.jobs, right: true },
            { label: t('Hours', 'घंटे'), value: (operator) => operator.hours, right: true },
            { label: t('To pay', 'देना है'), value: (operator) => formatMoney(operator.amount), right: true },
          ]}
          actions={(operator) => operator.jobs > 0 && <TextButton onClick={() => setPaying(operator.id)}>{t('Pay', 'वेतन दें')}</TextButton>}
        />
      </Panel>
      {data.payouts.length > 0 && (
        <Panel index={3}>
          <PanelTitle>{t('Paid before', 'पहले दिया गया')}</PanelTitle>
          <DataTable
            rows={data.payouts}
            rowKey={(payout) => payout.id}
            columns={[
              { label: t('Operator', 'ऑपरेटर'), value: (payout) => payout.operator },
              { label: t('Day', 'दिन'), value: (payout) => date(payout.paid_at) },
              { label: t('Hours', 'घंटे'), value: (payout) => payout.hours, right: true },
              { label: t('Per hour', 'प्रति घंटा'), value: (payout) => formatMoney(payout.wage), right: true },
              { label: t('Paid', 'दिया'), value: (payout) => formatMoney(payout.amount), right: true },
            ]}
          />
        </Panel>
      )}
      <Note>
        {t('Hours when the machine was stuck are paid too, because the operator was there. Driving to the field is not counted.', 'मशीन फँसी रही, उन घंटों का भी वेतन है, क्योंकि ऑपरेटर वहीं था। खेत तक जाने का समय शामिल नहीं है।')} <TextLink to={ownerPath('rates')}>{t('Change the wage', 'वेतन दर बदलें')}</TextLink>
      </Note>
    </>
  )
}
