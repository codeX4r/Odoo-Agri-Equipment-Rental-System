import { useState } from 'react'
import { named, todayInIndia, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { DataTable, Input, Note, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'
import { canTakeBack, type Leave } from './leave'
import type { Page } from './work'

export function LeavePage() {
  const { t } = useStaff()
  const { date } = useDates()
  const { data, error, reload } = useLoad<Page<Leave>>('/leave?limit=50')
  const { send, busy, failure } = useSend()
  const [sent, setSent] = useState(0)
  if (!data) return <Waiting error={error} reload={reload} />

  return (
    <>
      <PageHead title={t('Leave', 'छुट्टी')} body={t('Your manager answers each request.', 'हर अनुरोध का जवाब मैनेजर देते हैं।')} />
      <Panel>
        <PanelTitle>{t('Ask for leave', 'छुट्टी माँगें')}</PanelTitle>
        <StaffForm
          key={sent} // empties the form after sending
          submit={t('Send request', 'अनुरोध भेजें')}
          busy={busy}
          onSubmit={async ({ from_date, to_date, reason }) => {
            const leave = await send<Leave>('/leave', { from_date, to_date, reason })
            if (!leave) return
            setSent(leave.id)
            reload()
          }}
        >
          <Input name="from_date" type="date" label={t('First day off', 'छुट्टी का पहला दिन')} min={todayInIndia()} />
          <Input name="to_date" type="date" label={t('Last day off', 'छुट्टी का आख़िरी दिन')} min={todayInIndia()} />
          <Input name="reason" label={t('Reason', 'कारण')} maxLength={500} />
        </StaffForm>
        <div className="my-3" role="status">
          {sent > 0 && <Note>{t('Request sent.', 'अनुरोध भेज दिया।')}</Note>}
        </div>
        <Problem error={failure} />
      </Panel>
      <Panel index={1}>
        <PanelTitle>{t('My requests', 'मेरे अनुरोध')}</PanelTitle>
        <DataTable
          rows={data.items}
          rowKey={(leave) => leave.id}
          columns={[
            { label: t('Days', 'दिन'), value: (leave) => `${date(leave.from_date)} - ${date(leave.to_date)}` },
            { label: t('Reason', 'कारण'), value: (leave) => leave.reason, wrap: true },
            { label: t('Status', 'स्थिति'), value: (leave) => named(leave.status), look: 'status' },
          ]}
          actions={(leave) =>
            canTakeBack(leave) && (
              <TextButton
                onClick={async () => {
                  await send(`/leave/${leave.id}/cancel`, {})
                  reload()
                }}
              >
                {leave.from_date < todayInIndia() ? t('I am back', 'काम पर वापस') : t('Take back', 'वापस लें')}
              </TextButton>
            )
          }
        />
      </Panel>
    </>
  )
}
