import { useState } from 'react'
import { PillLink } from '../../components/PillLink'
import { formatRupees } from '../../rates'
import { farmerOf, lateDays, sum, toolKind, toolsInStore, toolStatus } from '../rules'
import { managerPath, plural, useStaff } from '../staff'
import { DataTable, Figures, PageHead, Panel, Tabs, TextButton, TextLink } from '../ui'

export function ToolsPage() {
  const { data, save, t, label, day } = useStaff()
  const [tab, setTab] = useState<'out' | 'store' | 'returned'>('out')
  const out = data.toolLoans.filter((loan) => !loan.returned).sort((a, b) => lateDays(b) - lateDays(a))
  const returned = data.toolLoans.filter((loan) => loan.returned)
  const store = toolsInStore(data)
  const late = out.filter((loan) => lateDays(loan) > 0)
  const dueToday = out.filter((loan) => toolStatus(loan) === 'Due today')

  return (
    <>
      <PageHead title={t('Tool rentals', 'औज़ार किराया')} body={t('₹300 a day, ₹1,000 refundable deposit', '₹300 प्रति दिन, ₹1,000 वापसी वाली जमा रकम')}>
        <PillLink href={managerPath('tools/give')}>{t('Give out tool', 'औज़ार दें')}</PillLink>
      </PageHead>
      <Figures
        items={[
          { label: t('With farmers', 'किसानों के पास'), value: out.length, note: t(`of ${out.length + store.length} tools`, `कुल ${out.length + store.length} में से`) },
          { label: t('Due today', 'आज लौटाने हैं'), value: dueToday.length, note: dueToday.map((loan) => loan.tool).join(', '), color: 'bg-amber' },
          { label: t('Late', 'देर'), value: late.length, note: late.map((loan) => loan.tool).join(', '), color: 'bg-peach' },
          { label: t('Deposits held', 'जमा रकम'), value: formatRupees(sum(out, (loan) => loan.deposit)), note: t(plural(out.length, 'tool'), `${out.length} औज़ार`) },
        ]}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'out', label: t('With farmers', 'किसानों के पास'), count: out.length },
          { value: 'store', label: t('In store', 'स्टोर में'), count: store.length },
          { value: 'returned', label: t('Returned', 'लौटाए'), count: returned.length },
        ]}
      />
      <Panel key={tab} index={1}>
        {tab === 'out' && (
          <DataTable
            rows={out}
            rowKey={(loan) => loan.id}
            highlight={(loan) => lateDays(loan) > 0}
            columns={[
              { label: t('Tool', 'औज़ार'), value: (loan) => loan.tool },
              { label: t('Type', 'प्रकार'), value: (loan) => label(toolKind(loan.tool)) },
              { label: t('Farmer', 'किसान'), value: (loan) => farmerOf(data, loan.farmer_id).name },
              { label: t('Phone', 'फ़ोन'), value: (loan) => farmerOf(data, loan.farmer_id).phone },
              { label: t('Out', 'दिया'), value: (loan) => day(loan.out) },
              { label: t('Due', 'लौटाना'), value: (loan) => day(loan.due) },
              { label: t('Days late', 'देर के दिन'), value: lateDays, right: true },
              { label: t('Status', 'स्थिति'), value: toolStatus, look: 'status' },
            ]}
            actions={(loan) => <TextLink to={managerPath(`tools/return/${loan.id}`)}>{t('Take back', 'वापस लें')}</TextLink>}
          />
        )}
        {tab === 'store' && (
          <DataTable
            rows={store}
            rowKey={(tool) => tool}
            columns={[
              { label: t('Tool', 'औज़ार'), value: (tool) => tool },
              { label: t('Type', 'प्रकार'), value: (tool) => label(toolKind(tool)) },
              { label: t('Status', 'स्थिति'), value: (tool) => (data.toolsInRepair.includes(tool) ? 'In repair' : 'In store'), look: 'status' },
            ]}
            actions={(tool) =>
              data.toolsInRepair.includes(tool) ? (
                <TextButton onClick={() => save({ ...data, toolsInRepair: data.toolsInRepair.filter((item) => item !== tool) }, ['Repaired tool', 'औज़ार ठीक हुआ'], tool)}>
                  {t('Mark repaired', 'ठीक हो गया')}
                </TextButton>
              ) : (
                <TextLink to={managerPath(`tools/give?tool=${tool}`)}>{t('Give out', 'दें')}</TextLink>
              )
            }
          />
        )}
        {tab === 'returned' && (
          <DataTable
            rows={returned}
            rowKey={(loan) => loan.id}
            columns={[
              { label: t('Tool', 'औज़ार'), value: (loan) => loan.tool },
              { label: t('Farmer', 'किसान'), value: (loan) => farmerOf(data, loan.farmer_id).name },
              { label: t('Returned', 'लौटाया'), value: (loan) => day(loan.returned!) },
              { label: t('Days late', 'देर के दिन'), value: lateDays, right: true },
              { label: t('Condition', 'हालत'), value: (loan) => loan.condition_in || t('Good', 'ठीक'), wrap: true },
              { label: t('Damage', 'नुक़सान'), value: (loan) => loan.damage ?? 0, look: 'money' },
              { label: t('Refunded', 'लौटाई रकम'), value: (loan) => loan.refund ?? loan.deposit, look: 'money' },
            ]}
          />
        )}
      </Panel>
    </>
  )
}
