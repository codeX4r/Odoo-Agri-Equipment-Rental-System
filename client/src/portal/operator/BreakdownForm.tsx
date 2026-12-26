import { useState } from 'react'
import { useSend } from '../live'
import { Problem } from '../liveUi'
import { useStaff } from '../staff'
import { Button, Input, Note, Panel, PanelTitle, StaffForm } from '../ui'

type Report = { ticket_id: number; equipment: string; waiting_bookings: number }

/** Tells the workshop at once. The machine cannot be booked again until it is fixed. */
export function BreakdownForm({ bookingId, machine }: { bookingId: number; machine: string }) {
  const { t } = useStaff()
  const { send, busy, failure } = useSend()
  const [open, setOpen] = useState(false)
  const [report, setReport] = useState<Report | null>(null)
  if (report) {
    return (
      <Note>
        {t(`The mechanic can see that ${report.equipment} broke down. Stay with the machine and wait for a call.`, `मैकेनिक को ${report.equipment} की ख़राबी दिख रही है। मशीन के पास रहें और फ़ोन का इंतज़ार करें।`)}
      </Note>
    )
  }

  return (
    <Panel index={3}>
      <PanelTitle>{t('Is the machine broken?', 'मशीन ख़राब हो गई?')}</PanelTitle>
      {open ? (
        <StaffForm
          look="danger"
          submit={t('Tell the mechanic now', 'मैकेनिक को अभी बताएँ')}
          busy={busy}
          onCancel={() => setOpen(false)}
          onSubmit={async ({ issue, location }) => {
            const saved = await send<Report>('/breakdowns', { booking_id: bookingId, issue, ...(location && { location }) })
            if (saved) setReport(saved)
          }}
        >
          <Input name="issue" label={t(`What happened to ${machine}?`, `${machine} को क्या हुआ?`)} hint={t('For example, the belt snapped.', 'जैसे, बेल्ट टूट गई।')} maxLength={500} />
          <Input name="location" label={t('Where are you? (optional)', 'आप कहाँ हैं? (ज़रूरी नहीं)')} hint={t("The farmer's village is sent anyway.", 'किसान का गाँव अपने आप जाता है।')} maxLength={120} optional />
        </StaffForm>
      ) : (
        <Button look="danger" onClick={() => setOpen(true)}>
          {t('Report a breakdown', 'ख़राबी की सूचना दें')}
        </Button>
      )}
      <div className="mt-3">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}
