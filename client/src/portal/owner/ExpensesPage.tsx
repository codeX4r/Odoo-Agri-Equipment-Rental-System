import { useState } from 'react'
import { api } from '../../api'
import { formatRupees } from '../../rates'
import { useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Fill } from '../operator/DieselForm'
import type { JobList, Machine } from '../manager/office'
import type { Page } from '../operator/work'
import { sum } from '../rules'
import { useStaff } from '../staff'
import { Button, DataTable, Figures, Input, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'
import { DieselCheck } from './DieselCheck'
import { useMoney } from './money'

const WEEK = 7 * 24 * 60 * 60 * 1000

/** Newest first. Always reaches back a week, so the figures for the week are complete. */
async function loadFills(pages: number) {
  const items: Fill[] = []
  const weekAgo = Date.now() - WEEK
  let next: number | null = null
  let page = 0
  do {
    const answer: Page<Fill> = await api('GET', `/fuel?limit=100${next ? `&cursor=${next}` : ''}`)
    items.push(...answer.items)
    next = answer.next_cursor
    page++
  } while (next && (page < pages || Date.parse(items.at(-1)!.filled_at) >= weekAgo))
  return { items, next, week: items.filter((fill) => Date.parse(fill.filled_at) >= weekAgo) }
}

/** What diesel can be noted against: work in progress, and every machine with an engine. */
async function loadTargets() {
  const [running, equipment] = await Promise.all([api<JobList>('GET', '/jobs?status=running&limit=100'), api<{ items: Machine[] }>('GET', '/equipment')])
  return { jobs: running.items, machines: equipment.items.filter(({ meter_hours }) => meter_hours) }
}

function SeasonCost() {
  const { t } = useStaff()
  const { data, error, reload } = useMoney('season')
  if (!data) return <Waiting error={error} reload={reload} />
  const costs = [
    { name: t('Diesel', 'डीज़ल'), amount: Number(data.diesel) },
    { name: t('Repairs and parts', 'मरम्मत और पुर्ज़े'), amount: Number(data.repairs) },
    { name: t('Operator wages', 'ऑपरेटर का वेतन'), amount: Number(data.wages) },
  ]

  return (
    <Panel index={3}>
      <PanelTitle>{t('Season cost by type', 'सीज़न का ख़र्च')}</PanelTitle>
      <DataTable
        rows={costs}
        rowKey={(cost) => cost.name}
        columns={[
          { label: t('Type', 'प्रकार'), value: (cost) => cost.name },
          { label: t('Amount', 'रकम'), value: (cost) => cost.amount, look: 'money' },
          { label: t('Share', 'हिस्सा'), value: (cost) => `${Number(data.cost) ? Math.round((100 * cost.amount) / Number(data.cost)) : 0}%`, right: true },
        ]}
      />
    </Panel>
  )
}

/** Season totals are for the owner only, so the Manager portal leaves them out. */
export function ExpensesPage({ showSeason = false }: { showSeason?: boolean }) {
  const { t } = useStaff()
  const { when } = useDates()
  const [adding, setAdding] = useState(false)
  const [wrong, setWrong] = useState<Fill | null>(null)
  const [pages, setPages] = useState(1)
  const fills = useLoad(`fuel ${pages}`, () => loadFills(pages))
  const targets = useLoad('fuel targets', loadTargets)
  const { send, busy, failure } = useSend()
  if (!fills.data || !targets.data) return <Waiting error={fills.error ?? targets.error} reload={() => [fills, targets].forEach(({ reload }) => reload())} />

  const { items, week, next } = fills.data
  const withoutJob = week.filter((fill) => !fill.job_id)
  const litres = (list: Fill[]) => `${Number(sum(list, (fill) => Number(fill.litres)).toFixed(2))} L`
  const { jobs, machines } = targets.data
  const options = [
    ...jobs.map(({ id, booking }) => ({ value: `job_id ${id}`, label: `J-${id} · ${booking.meter?.equipment} · ${booking.farmer.name}` })),
    ...machines.map(({ id, code }) => ({ value: `equipment_id ${id}`, label: `${code} · ${t('No job', 'कोई काम नहीं')}` })),
  ]

  async function add({ target, litres, cost }: Record<string, string>) {
    const [kind, id] = target.split(' ')
    if (!(await send('/fuel', { [kind]: Number(id), litres, cost }))) return
    setAdding(false)
    fills.reload()
  }

  return (
    <>
      <PageHead title={showSeason ? t('Diesel & expenses', 'डीज़ल और ख़र्च') : t('Diesel', 'डीज़ल')} body={t('Every fill is noted against a machine and a job', 'हर बार का डीज़ल मशीन और काम के साथ दर्ज')}>
        {!adding && options.length > 0 && <Button onClick={() => setAdding(true)}>{t('Add diesel', 'डीज़ल जोड़ें')}</Button>}
      </PageHead>
      <Figures
        items={[
          { label: t('Diesel in the last 7 days', 'पिछले 7 दिन का डीज़ल'), value: litres(week), note: formatRupees(sum(week, (fill) => Number(fill.cost))) },
          { label: t('Fills with a job', 'काम के साथ दर्ज'), value: week.length - withoutJob.length, note: t(`of ${week.length}`, `कुल ${week.length} में से`) },
          { label: t('No job noted', 'काम दर्ज नहीं'), value: litres(withoutJob), note: [...new Set(withoutJob.map((fill) => fill.equipment))].join(', '), color: withoutJob.length ? 'bg-peach' : undefined },
        ]}
      />
      {adding && (
        <Panel>
          <PanelTitle>{t('Add diesel', 'डीज़ल जोड़ें')}</PanelTitle>
          <StaffForm submit={t('Save', 'सहेजें')} busy={busy} onSubmit={add} onCancel={() => setAdding(false)}>
            <Input name="target" label={t('Job or machine', 'काम या मशीन')} hint={t('Choose the job when there is one.', 'काम चल रहा हो तो काम चुनें।')} options={options} />
            <Input name="litres" type="number" label={t('Litres', 'लीटर')} min={0.01} max={99999} step={0.01} />
            <Input name="cost" type="number" label={t('Cost (₹)', 'क़ीमत (₹)')} min={0.01} max={99999999} step={0.01} />
          </StaffForm>
          <div className="mt-4">
            <Problem error={failure} />
          </div>
        </Panel>
      )}
      {wrong && (
        <Panel key={wrong.id}>
          <PanelTitle>{t(`Cancel ${Number(wrong.litres)} litres for ${wrong.equipment}?`, `${wrong.equipment} का ${Number(wrong.litres)} लीटर रद्द करें?`)}</PanelTitle>
          <StaffForm
            look="danger"
            submit={t('Cancel this entry', 'यह दर्ज रद्द करें')}
            busy={busy}
            onCancel={() => setWrong(null)}
            onSubmit={async ({ reason }) => {
              if (await send(`/fuel/${wrong.id}/cancel`, { reason })) setWrong(null)
              fills.reload()
            }}
          >
            <Input name="reason" label={t('Reason', 'कारण')} hint={t('Then add the right one.', 'फिर सही वाला जोड़ें।')} maxLength={500} />
          </StaffForm>
          <div className="mt-4">
            <Problem error={failure} />
          </div>
        </Panel>
      )}
      <Panel index={2}>
        {items.length === 0 && <p className="text-sm">{t('No diesel is noted yet.', 'अभी कोई डीज़ल दर्ज नहीं है।')}</p>}
        {items.length > 0 && (
          <DataTable
            rows={items}
            rowKey={(fill) => fill.id}
            highlight={(fill) => !fill.job_id}
            exportName="diesel"
            columns={[
              { label: t('Machine', 'मशीन'), value: (fill) => fill.equipment },
              { label: t('Time', 'समय'), value: (fill) => when(fill.filled_at) },
              { label: t('Job', 'काम'), value: (fill) => (fill.job_id ? `J-${fill.job_id}` : '-') },
              { label: t('Litres', 'लीटर'), value: (fill) => Number(fill.litres), right: true },
              { label: t('Cost', 'क़ीमत'), value: (fill) => Number(fill.cost), look: 'money' },
              { label: t('Check', 'जाँच'), value: (fill) => (fill.job_id ? 'OK' : 'No job'), look: 'status' },
            ]}
            actions={(fill) => <TextButton onClick={() => setWrong(fill)}>{t('Wrong entry', 'ग़लत है')}</TextButton>}
          />
        )}
        {next && (
          <Button look="plain" onClick={() => setPages(pages + 1)}>
            {t('Show more', 'और दिखाएँ')}
          </Button>
        )}
      </Panel>
      <DieselCheck key={fills.data.items[0]?.id} />
      {showSeason && <SeasonCost />}
    </>
  )
}
