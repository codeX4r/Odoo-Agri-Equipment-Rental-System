import { useState } from 'react'
import { formatMoney } from '../../rates'
import { useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Price, Rate } from '../manager/office'
import { useStaff } from '../staff'
import { DataTable, Input, Panel, PanelTitle, StaffForm, TextButton } from '../ui'

/** Real prices, for each way to book. The first one of a service is what the office uses. A new price is used for bookings made after the change. */
export function StandardRates() {
  const { t, label } = useStaff()
  const { data, error, reload } = useLoad<{ items: Rate[] }>('/rates')
  const { send, busy, failure } = useSend()
  const [open, setOpen] = useState<Price | null>(null)
  if (!data) return <Waiting error={error} reload={reload} />

  return (
    <Panel index={1}>
      <PanelTitle>{t('Standard rates', 'सामान्य दरें')}</PanelTitle>
      {open && (
        <div className="my-4 rounded-card border border-ink/25 bg-cream/60 p-4">
          <StaffForm
            key={`${open.service} ${open.basis}`}
            submit={t('Save rate', 'दर सहेजें')}
            busy={busy}
            onCancel={() => setOpen(null)}
            onSubmit={async ({ rate }) => {
              if (await send(`/rates/${open.service}`, { rate, basis: open.basis }, { method: 'PATCH' })) setOpen(null)
              reload()
            }}
          >
            <Input name="rate" type="number" label={`${label(open.service)}, ₹ / ${label(open.basis)}`} defaultValue={Number(open.rate)} min={1} max={9999999} step={0.01} />
          </StaffForm>
        </div>
      )}
      <Problem error={failure} />
      <DataTable
        rows={data.items.flatMap((rate): Price[] => [rate, ...rate.others])}
        rowKey={(rate) => `${rate.service} ${rate.basis}`}
        columns={[
          { label: t('Work', 'काम'), value: (rate) => label(rate.service) },
          { label: t('Rate', 'दर'), value: (rate) => formatMoney(rate.rate), right: true },
          { label: t('Per', 'प्रति'), value: (rate) => label(rate.basis) },
          { label: t('Status', 'स्थिति'), value: (rate) => (rate.confirmed ? 'OK' : 'To confirm'), look: 'status' },
        ]}
        actions={(rate) => <TextButton onClick={() => setOpen(rate)}>{t('Change', 'बदलें')}</TextButton>}
      />
    </Panel>
  )
}
