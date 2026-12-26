import { useState } from 'react'
import { formatMoney } from '../../rates'
import { useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Button, Facts, Input, Panel, PanelTitle, StaffForm } from '../ui'
import type { Settings } from './money'

/** Tool prices, the wage, the working day, normal diesel use and the acre discount. A tool that is already out keeps the prices it went out with. */
export function OtherCharges() {
  const { t, label } = useStaff()
  const { data, error, reload } = useLoad<Settings>('/settings')
  const { send, busy, failure } = useSend()
  const [editing, setEditing] = useState(false)
  if (!data) return <Waiting error={error} reload={reload} />

  const money = [
    ['tool_day_rate', t('Small tool, each day', 'छोटा औज़ार, हर दिन')],
    ['tool_late_rate', t('Small tool, each late day', 'छोटा औज़ार, देर का हर दिन')],
    ['tool_deposit', t('Deposit for a tool', 'औज़ार की जमा रकम')],
    ['operator_wage', t('Operator pay, each hour', 'ऑपरेटर का वेतन, हर घंटा')],
  ] as const
  const litres = [
    ['tractor_litres', t('Tractor, normal diesel for an hour', 'ट्रैक्टर, एक घंटे का सामान्य डीज़ल')],
    ['harvester_litres', t('Harvester, normal diesel for an hour', 'हार्वेस्टर, एक घंटे का सामान्य डीज़ल')],
    ['straw_reaper_litres', t('Straw reaper, normal diesel for an hour', 'स्ट्रॉ रीपर, एक घंटे का सामान्य डीज़ल')],
  ] as const
  const counts = [
    ['acre_discount_percent', t('Discount for many acres (%)', 'ज़्यादा एकड़ पर छूट (%)'), 90],
  ] as const
  const fromAcres = t('Acres in one booking for the discount', 'छूट के लिए एक बुकिंग में एकड़')
  const dayName = t('Hours a machine can work in a day', 'मशीन दिन में कितने घंटे चल सकती है')

  return (
    <Panel index={3}>
      <PanelTitle
        action={
          !editing && (
            <Button look="plain" onClick={() => setEditing(true)}>
              {t('Change', 'बदलें')}
            </Button>
          )
        }
      >
        {t('Other charges', 'दूसरे शुल्क')}
      </PanelTitle>
      {editing ? (
        <StaffForm
          submit={t('Save', 'सहेजें')}
          busy={busy}
          onCancel={() => setEditing(false)}
          onSubmit={async ({ work_day_hours, ...prices }) => {
            const whole = Object.fromEntries(counts.map(([name]) => [name, Number(prices[name])]))
            if (await send('/settings', { ...prices, ...whole, work_day_hours: Number(work_day_hours) }, { method: 'PATCH' })) setEditing(false)
            reload()
          }}
        >
          {money.map(([name, text]) => (
            <Input key={name} name={name} type="number" label={`${text} (₹)`} defaultValue={Number(data[name])} min={0.01} max={999999} step={0.01} />
          ))}
          {litres.map(([name, text]) => (
            <Input key={name} name={name} type="number" label={`${text} (L)`} defaultValue={Number(data[name])} min={0.01} max={999} step={0.01} />
          ))}
          <Input name="acre_discount_from" type="number" label={fromAcres} defaultValue={Number(data.acre_discount_from)} min={0.01} max={9999} step={0.01} />
          {counts.map(([name, text, max]) => (
            <Input key={name} name={name} type="number" label={text} defaultValue={data[name]} min={0} max={max} step={1} />
          ))}
          <Input name="work_day_hours" type="number" label={dayName} defaultValue={data.work_day_hours} min={1} max={24} step={1} hint={t('Used to work out how busy each machine is.', 'इससे पता चलता है कि मशीन कितनी व्यस्त रही।')} />
        </StaffForm>
      ) : (
        <Facts items={[...money.map(([name, text]) => [text, formatMoney(data[name])] as [string, string]), [dayName, `${data.work_day_hours} ${label('hours')}`], ...litres.map(([name, text]) => [text, `${Number(data[name])} L`] as [string, string]), [fromAcres, Number(data.acre_discount_from)], ...counts.map(([name, text]) => [text, data[name]] as [string, number])]} />
      )}
      <Problem error={failure} />
    </Panel>
  )
}
