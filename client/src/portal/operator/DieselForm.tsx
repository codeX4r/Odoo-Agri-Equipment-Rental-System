import { useState } from 'react'
import { useSend } from '../live'
import { Problem } from '../liveUi'
import { useStaff } from '../staff'
import { Input, Note, Panel, PanelTitle, StaffForm } from '../ui'

export type Fill = { id: number; equipment_id: number; equipment: string; job_id: number | null; litres: string; cost: string; filled_at: string }
type Props = { title: string; target?: { job_id: number }; machines?: { value: string; label: string }[]; onSaved?: () => void }

/** Diesel for one job, or for a machine chosen from the list. */
export function DieselForm({ title, target, machines, onSaved }: Props) {
  const { t } = useStaff()
  const { send, busy, failure } = useSend()
  const [saved, setSaved] = useState<Fill | null>(null)

  return (
    <Panel index={3}>
      <PanelTitle>{title}</PanelTitle>
      <StaffForm
        key={saved?.id} // empties the form after saving
        submit={t('Save diesel', 'डीज़ल सहेजें')}
        busy={busy}
        onSubmit={async ({ litres, cost, equipment }) => {
          const fill = await send<Fill>('/fuel', { ...(target ?? { equipment_id: Number(equipment) }), litres, cost })
          if (!fill) return
          setSaved(fill)
          onSaved?.()
        }}
      >
        {machines && <Input name="equipment" label={t('Machine', 'मशीन')} options={machines} />}
        <Input name="litres" type="number" label={t('Litres', 'लीटर')} min={0.01} max={99999} step={0.01} />
        <Input name="cost" type="number" label={t('Cost in rupees', 'रुपये')} min={0.01} max={99999999} step={0.01} />
      </StaffForm>
      <div className="mt-4 space-y-3" role="status">
        {saved && (
          <Note>
            {t('Saved', 'सहेज लिया')}: {saved.equipment}, {saved.litres} {t('litres', 'लीटर')}
          </Note>
        )}
      </div>
      <Problem error={failure} />
    </Panel>
  )
}
