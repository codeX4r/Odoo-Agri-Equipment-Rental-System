import { PillLink } from '../../components/PillLink'
import { useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import type { Booking, Page } from '../operator/work'
import { managerPath, useStaff } from '../staff'
import { Button, DataTable, Note, PageHead, Panel, PanelTitle, TextLink } from '../ui'
import { placeIn } from './office'

export function QueuePage() {
  const { t, label } = useStaff()
  const { when, date } = useDates()
  const { data, error, reload } = useLoad<Page<Booking>>('/bookings?status=queued&limit=100')
  if (!data) return <Waiting error={error} reload={reload} />
  const queue = data.items

  return (
    <>
      <PageHead title={t('Queue', 'कतार')} body={t('Served by the time each request came in', 'जिसका अनुरोध पहले आया, उसका काम पहले')}>
        {queue[0] && <PillLink href={managerPath(`schedule/assign/${queue[0].id}`)}>{t('Assign next', 'अगले को मशीन दें')}</PillLink>}
        <Button look="plain" onClick={() => window.print()}>
          {t('Print', 'प्रिंट')}
        </Button>
      </PageHead>
      <Panel index={1}>
        {queue.length === 0 ? (
          <p className="text-sm">{t('Nobody is waiting.', 'कोई इंतज़ार में नहीं है।')}</p>
        ) : (
          <DataTable
            rows={queue}
            rowKey={(booking) => booking.id}
            highlight={(booking) => !!booking.wait_reason}
            filters={[t('Work', 'काम'), t('Village', 'गाँव')]}
            columns={[
              { label: t('Place', 'नंबर'), value: (booking) => placeIn(queue, booking) },
              { label: t('Work', 'काम'), value: (booking) => label(booking.service) },
              { label: t('Farmer', 'किसान'), value: (booking) => booking.farmer.name },
              { label: t('Village', 'गाँव'), value: (booking) => booking.farmer.village },
              { label: t('Received', 'कब आया'), value: (booking) => when(booking.received_at) },
              { label: t('Acres', 'एकड़'), value: (booking) => booking.field.area_acres, right: true },
              { label: t('Wants', 'कब चाहिए'), value: (booking) => date(booking.requested_date) },
              { label: t('Why waiting', 'क्यों रुका'), value: (booking) => booking.wait_reason ?? t('Not assigned yet', 'मशीन तय नहीं'), wrap: true },
            ]}
            actions={(booking) => (
              <>
                <TextLink to={managerPath(`schedule/assign/${booking.id}`)}>{t('Assign', 'मशीन दें')}</TextLink>
                <TextLink to={managerPath(`bookings/${booking.id}`)}>{t('View', 'देखें')}</TextLink>
              </>
            )}
          />
        )}
        {data.next_cursor && <Note>{t('Only the first 100 are shown. Serve these first.', 'सिर्फ़ पहले 100 दिख रहे हैं। पहले इन्हें मशीन दें।')}</Note>}
      </Panel>
      <Panel index={2} className="bg-sand p-4 sm:p-5">
        <PanelTitle>{t('How the order works', 'क्रम कैसे चलता है')}</PanelTitle>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">
          <li>{t('Each kind of work has its own order. The earliest request goes first.', 'हर काम का अपना क्रम है। सबसे पुराना अनुरोध पहले।')}</li>
          <li>{t('A booking moved by rain or a breakdown keeps its original time. These rows are amber.', 'बारिश या ख़राबी से रुकी बुकिंग का समय वही रहता है। ये पंक्तियाँ पीली हैं।')}</li>
          <li>{t('Group members share the time of the group request.', 'समूह के सभी सदस्यों का समय एक ही होता है।')}</li>
          <li>{t('Serving someone early needs a written reason.', 'किसी को पहले मशीन देने के लिए कारण लिखना ज़रूरी है।')}</li>
        </ol>
      </Panel>
    </>
  )
}
