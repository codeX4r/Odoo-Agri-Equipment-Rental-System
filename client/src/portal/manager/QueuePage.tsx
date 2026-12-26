import { PillLink } from '../../components/PillLink'
import { farmerOf, fieldOf, queueOf } from '../rules'
import { acres, managerPath, useStaff } from '../staff'
import { Button, DataTable, PageHead, Panel, PanelTitle, TextLink } from '../ui'

export function QueuePage() {
  const { data, t, label, day } = useStaff()
  const queue = queueOf(data)

  return (
    <>
      <PageHead title={t('Queue', 'कतार')} body={t('Served by the time each request came in', 'जिसका अनुरोध पहले आया, उसका काम पहले')}>
        {queue[0] && <PillLink href={managerPath(`schedule/assign/${queue[0].id}`)}>{t('Assign next', 'अगले को मशीन दें')}</PillLink>}
        <Button look="plain" onClick={() => window.print()}>
          {t('Print', 'प्रिंट')}
        </Button>
      </PageHead>
      <Panel index={1}>
        <DataTable
          rows={queue}
          rowKey={(booking) => booking.id}
          highlight={(booking) => !!booking.requeued}
          search={t('Search farmer or village', 'किसान या गाँव खोजें')}
          filters={[t('Work', 'काम'), t('Village', 'गाँव')]}
          columns={[
            { label: t('Place', 'नंबर'), value: (booking) => queue.indexOf(booking) + 1 },
            { label: t('Booking', 'बुकिंग'), value: (booking) => `BK-${booking.id}` },
            { label: t('Received', 'कब आया'), value: (booking) => day(booking.received_at) },
            { label: t('Farmer', 'किसान'), value: (booking) => farmerOf(data, booking.farmer_id).name },
            { label: t('Village', 'गाँव'), value: (booking) => farmerOf(data, booking.farmer_id).village },
            { label: t('Work', 'काम'), value: (booking) => label(booking.service) },
            { label: t('Acres', 'एकड़'), value: (booking) => acres(fieldOf(data, booking.field_id).area_acres), right: true },
            { label: t('Wants', 'कब चाहिए'), value: (booking) => day(booking.date) },
            { label: t('Why waiting', 'क्यों रुका'), value: (booking) => booking.requeued ?? t('Not assigned yet', 'मशीन तय नहीं'), wrap: true },
          ]}
          actions={(booking) => (
            <>
              <TextLink to={managerPath(`schedule/assign/${booking.id}`)}>{t('Assign', 'मशीन दें')}</TextLink>
              <TextLink to={managerPath(`bookings/${booking.id}`)}>{t('View', 'देखें')}</TextLink>
            </>
          )}
        />
      </Panel>
      <Panel index={2} className="bg-sand p-4 sm:p-5">
        <PanelTitle>{t('How the order works', 'क्रम कैसे चलता है')}</PanelTitle>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">
          <li>{t('The earliest request goes first.', 'सबसे पुराना अनुरोध पहले।')}</li>
          <li>{t('A booking moved by rain or a breakdown keeps its original time. These rows are amber.', 'बारिश या ख़राबी से रुकी बुकिंग का समय वही रहता है। ये पंक्तियाँ पीली हैं।')}</li>
          <li>{t('Group members share the time of the group request.', 'समूह के सभी सदस्यों का समय एक ही होता है।')}</li>
          <li>{t('Serving someone early needs a written reason.', 'किसी को पहले मशीन देने के लिए कारण लिखना ज़रूरी है।')}</li>
        </ol>
      </Panel>
    </>
  )
}
