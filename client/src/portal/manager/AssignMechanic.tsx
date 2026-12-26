import { useState } from 'react'
import { useSend } from '../live'
import { Problem } from '../liveUi'
import { useStaff } from '../staff'
import { Input, StaffForm, TextButton } from '../ui'

export type Mechanic = { id: number; name: string }
type Props = { ticketId: number; mechanic: Mechanic | null; mechanics: (Mechanic & { open: number })[]; onSaved: () => void }

/** Only the chosen mechanic sees the repair. It can move to another one until the machine is fixed. */
export function AssignMechanic({ ticketId, mechanic, mechanics, onSaved }: Props) {
  const { t } = useStaff()
  const { send, busy, failure } = useSend()
  const [changing, setChanging] = useState(false)
  const others = mechanics.filter(({ id }) => id !== mechanic?.id)
  if (mechanic && !changing) return others.length > 0 && <TextButton onClick={() => setChanging(true)}>{t('Change the mechanic', 'मैकेनिक बदलें')}</TextButton>
  if (others.length === 0) return <p className="text-sm font-semibold">{t('No mechanic has an account. The owner can add one.', 'किसी मैकेनिक का खाता नहीं है। मालिक जोड़ सकते हैं।')}</p>

  return (
    <>
      <StaffForm
        submit={t('Give to this mechanic', 'इस मैकेनिक को दें')}
        busy={busy}
        onCancel={mechanic ? () => setChanging(false) : undefined}
        onSubmit={async ({ mechanic_id }) => {
          if (!(await send(`/repairs/${ticketId}/assign`, { mechanic_id: Number(mechanic_id) }))) return
          setChanging(false)
          onSaved()
        }}
      >
        <Input name="mechanic_id" label={t('Who should repair it?', 'मरम्मत कौन करे?')} options={others.map(({ id, name, open }) => ({ value: String(id), label: `${name} (${t(`${open} open`, `${open} बाकी`)})` }))} />
      </StaffForm>
      <div className="mt-3 empty:hidden">
        <Problem error={failure} />
      </div>
    </>
  )
}
