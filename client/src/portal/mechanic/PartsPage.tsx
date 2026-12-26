import { useState } from 'react'
import { formatRupees } from '../../rates'
import { useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Button, DataTable, Input, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'
import { stockNames, type List, type Part } from './workshop'

export function PartsPage() {
  const { t } = useStaff()
  const { data, error, reload } = useLoad<List<Part>>('/mechanic/parts')
  const { send, busy, failure } = useSend()
  const [form, setForm] = useState<Part | 'new' | null>(null)
  if (!data) return <Waiting error={error} reload={reload} />

  const toBuy = data.items.filter((part) => part.to_buy > 0)
  const price = <Input name="unit_price" type="number" label={t('Price each, rupees', 'एक की कीमत, रुपये')} defaultValue={form && form !== 'new' ? form.unit_price : undefined} min={0} step={0.01} />

  async function save(path: string, body: unknown) {
    if (!(await send(path, body))) return
    setForm(null)
    reload()
  }

  return (
    <>
      <PageHead title={t('Spare parts', 'पुर्ज़े')} body={t('Stock up before the season', 'मौसम से पहले स्टॉक भर लें')}>
        <Button onClick={() => setForm('new')}>{t('Add a new part', 'नया पुर्ज़ा जोड़ें')}</Button>
      </PageHead>
      <Problem error={failure} />
      {form === 'new' && (
        <Panel>
          <PanelTitle>{t('New part', 'नया पुर्ज़ा')}</PanelTitle>
          <StaffForm submit={t('Save part', 'पुर्ज़ा सहेजें')} busy={busy} onCancel={() => setForm(null)} onSubmit={({ stock, minimum, ...part }) => save('/mechanic/parts', { ...part, stock: Number(stock), minimum: Number(minimum) })}>
            <Input name="name" label={t('Part', 'पुर्ज़ा')} maxLength={120} />
            <Input name="fits" label={t('Fits which machines', 'किन मशीनों में लगता है')} maxLength={120} />
            <Input name="stock" type="number" label={t('In stock now', 'अभी स्टॉक में')} min={0} max={1000000} step={1} />
            <Input name="minimum" type="number" label={t('Always keep at least', 'कम से कम इतने रखें')} min={0} max={1000000} step={1} />
            {price}
          </StaffForm>
        </Panel>
      )}
      {form && form !== 'new' && (
        <Panel key={form.id}>
          <PanelTitle>
            {t('Add stock', 'स्टॉक जोड़ें')}: {form.name}
          </PanelTitle>
          <StaffForm submit={t('Add stock', 'स्टॉक जोड़ें')} busy={busy} onCancel={() => setForm(null)} onSubmit={({ quantity, unit_price }) => save(`/mechanic/parts/${form.id}/receive`, { quantity: Number(quantity), unit_price })}>
            <Input name="quantity" type="number" label={t('How many arrived', 'कितने आए')} defaultValue={form.to_buy || 1} min={1} max={1000000} step={1} />
            {price}
          </StaffForm>
        </Panel>
      )}
      <Panel index={1}>
        <DataTable
          rows={data.items}
          rowKey={(part) => part.id}
          search={t('Search part', 'पुर्ज़ा खोजें')}
          columns={[
            { label: t('Part', 'पुर्ज़ा'), value: (part) => part.name },
            { label: t('Fits', 'किसमें लगता है'), value: (part) => part.fits },
            { label: t('In stock', 'स्टॉक में'), value: (part) => part.stock, right: true },
            { label: t('Minimum', 'कम से कम'), value: (part) => part.minimum, right: true },
            { label: t('Price each', 'एक की कीमत'), value: (part) => Number(part.unit_price), look: 'money' },
            { label: t('Status', 'स्थिति'), value: (part) => stockNames[part.status], look: 'status' },
          ]}
          actions={(part) => <TextButton onClick={() => setForm(part)}>{t('Add stock', 'स्टॉक जोड़ें')}</TextButton>}
        />
      </Panel>
      {toBuy.length > 0 && (
        <Panel index={2}>
          <PanelTitle>
            {t('Buying list', 'ख़रीद सूची')}: {formatRupees(toBuy.reduce((sum, part) => sum + Number(part.purchase_cost), 0))}
          </PanelTitle>
          <DataTable
            rows={toBuy}
            rowKey={(part) => part.id}
            exportName="buying-list"
            columns={[
              { label: t('Part', 'पुर्ज़ा'), value: (part) => part.name },
              { label: t('Buy', 'ख़रीदें'), value: (part) => part.to_buy, right: true },
              { label: t('Cost', 'ख़र्च'), value: (part) => Number(part.purchase_cost), look: 'money' },
            ]}
          />
        </Panel>
      )}
    </>
  )
}
