import { useState } from 'react'
import { useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Button, Facts, Input, Panel, PanelTitle, StaffForm } from '../ui'
import type { MachineBuffer } from './money'

/** The days after a hire by the week or month when a machine comes back and is checked, for each kind. */
export function MachineBuffers() {
  const { t, label } = useStaff()
  const { data, error, reload } = useLoad<{ items: MachineBuffer[] }>('/settings/buffers')
  const { send, busy, failure } = useSend()
  const [kind, setKind] = useState('')
  if (!data) return <Waiting error={error} reload={reload} />

  const editing = data.items.find((b) => b.kind === kind)
  const days = (count: number) => t(`${count} ${count === 1 ? 'day' : 'days'}`, `${count} दिन`)
  return (
    <Panel index={3}>
      <PanelTitle>{t('Days after a hire', 'किराए के बाद के दिन')}</PanelTitle>
      <p className="mb-4 text-sm">{t('After a hire by the week or month, a machine cannot be booked on these days. A change counts for new hires.', 'हफ़्ते या महीने के किराए के बाद इन दिनों में मशीन बुक नहीं हो सकती। बदलाव नए किराए पर लागू होगा।')}</p>
      {editing ? (
        <StaffForm
          key={kind}
          submit={t('Save', 'सहेजें')}
          busy={busy}
          onCancel={() => setKind('')}
          onSubmit={async (values) => {
            const body = { return_days: Number(values.return_days), maintenance_days: Number(values.maintenance_days) }
            if (await send(`/settings/buffers/${kind}`, body, { method: 'PATCH' })) setKind('')
            reload()
          }}
        >
          <Input name="return_days" type="number" label={`${label(kind)}: ${t('days to come back', 'वापस आने के दिन')}`} defaultValue={editing.return_days} min={0} max={30} step={1} />
          <Input name="maintenance_days" type="number" label={`${label(kind)}: ${t('days for maintenance', 'रखरखाव के दिन')}`} defaultValue={editing.maintenance_days} min={0} max={30} step={1} />
        </StaffForm>
      ) : (
        <Facts
          items={data.items.map((b) => [
            label(b.kind),
            <span key={b.kind} className="flex flex-wrap items-center justify-between gap-3">
              {t(`${days(b.return_days)} to come back, ${days(b.maintenance_days)} for maintenance`, `वापसी ${days(b.return_days)}, रखरखाव ${days(b.maintenance_days)}`)}
              <Button look="plain" onClick={() => setKind(b.kind)}>
                {t('Change', 'बदलें')}
              </Button>
            </span>,
          ])}
        />
      )}
      <Problem error={failure} />
    </Panel>
  )
}
