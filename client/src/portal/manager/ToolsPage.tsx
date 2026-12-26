import { useState } from 'react'
import { formatMoney } from '../../rates'
import { toolMessage } from '../farmerMessages'
import { named, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { MachineName } from '../MachinePhoto'
import type { Page } from '../operator/work'
import { sum } from '../rules'
import { managerPath, plural, useStaff } from '../staff'
import { Button, ButtonLink, DataTable, FarmerMessage, Figures, PageHead, Panel, PanelTitle, Tabs, TextButton, TextLink } from '../ui'
import type { Loan, Tool } from './tools'

function Returned() {
  const { t } = useStaff()
  const { date } = useDates()
  const { data, error, reload } = useLoad<Page<Loan>>('/tools/returned?limit=100')
  if (!data) return <Waiting error={error} reload={reload} />
  if (data.items.length === 0) return <p className="text-sm">{t('No tool has come back yet.', 'अभी कोई औज़ार नहीं लौटा।')}</p>

  return (
    <DataTable
      rows={data.items}
      rowKey={(loan) => loan.id}
      exportName="returned-tools"
      columns={[
        { label: t('Tool', 'औज़ार'), value: (loan) => loan.tool.code },
        { label: t('Farmer', 'किसान'), value: (loan) => loan.farmer.name },
        { label: t('Returned', 'लौटाया'), value: (loan) => date(loan.returned_on!) },
        { label: t('Days late', 'देर के दिन'), value: (loan) => loan.late_days, right: true },
        { label: t('Condition', 'हालत'), value: (loan) => loan.condition_in ?? '', wrap: true },
        { label: t('Collected', 'लिया'), value: (loan) => formatMoney(loan.collected), right: true },
        { label: t('Damage', 'नुक़सान'), value: (loan) => formatMoney(loan.damage), right: true },
        { label: t('Refunded', 'लौटाई रकम'), value: (loan) => formatMoney(loan.refund), right: true },
      ]}
      actions={(loan) => loan.invoice_id && <TextLink to={managerPath(`invoices/${loan.invoice_id}`)}>INV-{loan.invoice_id}</TextLink>}
    />
  )
}

export function ToolsPage() {
  const { t, label } = useStaff()
  const { date } = useDates()
  const { data, error, reload } = useLoad<{ items: Tool[] }>('/tools')
  const { send, busy, failure } = useSend()
  const [tab, setTab] = useState<'out' | 'store' | 'returned'>('out')
  const [telling, setTelling] = useState<Loan | null>(null)
  if (!data) return <Waiting error={error} reload={reload} />

  const loans = data.items.flatMap(({ loan }) => loan ?? []).sort((a, b) => a.due_on.localeCompare(b.due_on))
  const store = data.items.filter(({ loan }) => !loan)
  const late = loans.filter(({ status }) => status === 'overdue')
  const dueToday = loans.filter(({ status }) => status === 'due_today')
  const codes = (items: Loan[]) => items.map(({ tool }) => tool.code).join(', ')

  return (
    <>
      <PageHead title={t('Tool rentals', 'औज़ार किराया')} body={t('Which tool is with which farmer, and who is late', 'कौन सा औज़ार किस किसान के पास है और किसे देर हुई')}>
        <ButtonLink to={managerPath('tools/give')}>{t('Give out tool', 'औज़ार दें')}</ButtonLink>
      </PageHead>
      <Figures
        items={[
          { label: t('With farmers', 'किसानों के पास'), value: loans.length, note: t(`of ${data.items.length} tools`, `कुल ${data.items.length} में से`) },
          { label: t('Due today', 'आज लौटाने हैं'), value: dueToday.length, note: codes(dueToday), color: 'bg-amber' },
          { label: t('Late', 'देर'), value: late.length, note: codes(late), color: 'bg-peach' },
          { label: t('Deposits held', 'जमा रकम'), value: formatMoney(String(sum(loans, ({ deposit }) => Number(deposit)))), note: t(plural(loans.length, 'tool'), `${loans.length} औज़ार`) },
        ]}
      />
      <Problem error={failure} />
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'out', label: t('With farmers', 'किसानों के पास'), count: loans.length },
          { value: 'store', label: t('In store', 'स्टोर में'), count: store.length },
          { value: 'returned', label: t('Returned', 'लौटाए') },
        ]}
      />
      {telling && (
        <Panel key={telling.id}>
          <PanelTitle
            action={
              <TextButton onClick={() => setTelling(null)}>{t('Close', 'बंद करें')}</TextButton>
            }
          >
            {telling.farmer.name} · {telling.farmer.phone}
          </PanelTitle>
          <FarmerMessage phone={telling.farmer.phone} text={toolMessage(telling)} />
        </Panel>
      )}
      <Panel key={tab} index={1}>
        {tab === 'returned' ? (
          <Returned />
        ) : tab === 'out' ? (
          loans.length === 0 ? (
            <p className="text-sm">{t('Every tool is in the store.', 'सभी औज़ार स्टोर में हैं।')}</p>
          ) : (
            <DataTable
              rows={loans}
              rowKey={(loan) => loan.id}
              highlight={(loan) => loan.status === 'overdue'}
              columns={[
                { label: t('Tool', 'औज़ार'), value: (loan) => loan.tool.code, show: ({ tool }) => <MachineName code={tool.code} kind={tool.kind} /> },
                { label: t('Type', 'प्रकार'), value: (loan) => label(loan.tool.kind) },
                { label: t('Farmer', 'किसान'), value: (loan) => `${loan.farmer.name}, ${loan.farmer.village}` },
                { label: t('Phone', 'फ़ोन'), value: (loan) => loan.farmer.phone },
                { label: t('Out', 'दिया'), value: (loan) => date(loan.out_on) },
                { label: t('Due', 'लौटाना'), value: (loan) => date(loan.due_on) },
                { label: t('Days late', 'देर के दिन'), value: (loan) => loan.late_days, right: true },
                { label: t('Status', 'स्थिति'), value: (loan) => named(loan.status), look: 'status' },
              ]}
              actions={(loan) => (
                <>
                  <TextLink to={managerPath(`tools/return/${loan.tool.id}`)}>{t('Take back', 'वापस लें')}</TextLink>
                  <TextButton onClick={() => setTelling(loan)}>{t('Remind', 'याद दिलाएँ')}</TextButton>
                </>
              )}
            />
          )
        ) : (
          <DataTable
            rows={store}
            rowKey={(tool) => tool.id}
            columns={[
              { label: t('Tool', 'औज़ार'), value: (tool) => tool.code, show: ({ code, kind }) => <MachineName code={code} kind={kind} /> },
              { label: t('Type', 'प्रकार'), value: (tool) => label(tool.kind) },
              { label: t('Status', 'स्थिति'), value: (tool) => named(tool.status), look: 'status' },
            ]}
            actions={(tool) =>
              tool.status === 'in_repair' ? (
                <Button
                  look="plain"
                  disabled={busy}
                  onClick={async () => {
                    await send(`/tools/${tool.id}/repaired`, {})
                    reload()
                  }}
                >
                  {t('Mark repaired', 'ठीक हो गया')}
                </Button>
              ) : (
                <TextLink to={managerPath(`tools/give?tool=${tool.id}`)}>{t('Give out', 'दें')}</TextLink>
              )
            }
          />
        )}
      </Panel>
    </>
  )
}
