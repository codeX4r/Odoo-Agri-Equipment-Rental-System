import { useState } from 'react'
import type { District } from '../farmer/farmer'
import { useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Button, DataTable, Input, Panel, PanelTitle, StaffForm, TextButton } from '../ui'

/** Real bigha sizes. A new size is used for fields saved after the change. */
export function DistrictsPanel() {
  const { t, label } = useStaff()
  const { data, error, reload } = useLoad<{ items: District[] }>('/districts')
  const { send, busy, failure } = useSend()
  const [open, setOpen] = useState<District | 'new' | null>(null)
  if (!data) return <Waiting error={error} reload={reload} />

  const place = open === 'new' ? null : open

  async function save({ state, name, acres_per_bigha }: Record<string, string>) {
    const saved = place ? await send(`/districts/${place.id}`, { acres_per_bigha }, { method: 'PATCH' }) : await send('/districts', { state, name, acres_per_bigha })
    if (!saved) return
    setOpen(null)
    reload()
  }

  return (
    <Panel index={2}>
      <PanelTitle
        action={
          <Button look="plain" onClick={() => setOpen('new')}>
            {t('Add district', 'ज़िला जोड़ें')}
          </Button>
        }
      >
        {t('Bigha to acres', 'बीघा से एकड़')}
      </PanelTitle>
      {open && (
        <div className="my-4 rounded-card border border-ink/25 bg-cream/60 p-4">
          <StaffForm key={place?.id ?? 'new'} submit={t('Save', 'सहेजें')} busy={busy} onSubmit={save} onCancel={() => setOpen(null)}>
            {!place && (
              <>
                <Input name="state" label={t('State', 'राज्य')} defaultValue="Madhya Pradesh" maxLength={100} />
                <Input name="name" label={t('District', 'ज़िला')} maxLength={100} />
              </>
            )}
            <Input
              name="acres_per_bigha"
              type="number"
              label={place ? t(`Acres in 1 bigha, ${place.name}`, `1 बीघा में एकड़, ${place.name}`) : t('Acres in 1 bigha', '1 बीघा में एकड़')}
              hint={t('Use the size confirmed locally.', 'वही नाप लिखें जो वहाँ पक्का किया गया हो।')}
              defaultValue={place?.acres_per_bigha ?? undefined}
              min={0.000001}
              max={99}
              step={0.000001}
            />
          </StaffForm>
        </div>
      )}
      <Problem error={failure} />
      <DataTable
        rows={data.items}
        rowKey={(item) => item.id}
        columns={[
          { label: t('District', 'ज़िला'), value: (item) => item.name },
          { label: t('State', 'राज्य'), value: (item) => item.state },
          { label: t('1 bigha is', '1 बीघा'), value: (item) => (item.acres_per_bigha ? `${Number(item.acres_per_bigha)} ${label('acre')}` : '-'), right: true },
          { label: t('12 bigha becomes', '12 बीघा'), value: (item) => (item.acres_per_bigha ? `${(12 * Number(item.acres_per_bigha)).toFixed(2)} ${label('acre')}` : '-'), right: true },
          // A researched size still needs a local check. A typed one was confirmed by the owner.
          { label: t('Status', 'स्थिति'), value: (item) => (item.bigha_size_id || !item.acres_per_bigha ? 'To confirm' : 'OK'), look: 'status' },
        ]}
        actions={(item) => <TextButton onClick={() => setOpen(item)}>{t('Change', 'बदलें')}</TextButton>}
      />
    </Panel>
  )
}
