import { useState } from 'react'
import { strawMessage } from '../farmerMessages'
import { dayInIndia, named, todayInIndia, useDates, useLoad, useRefresh, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { managerPath, useStaff } from '../staff'
import { Button, ButtonLink, DataTable, FarmerMessage, Figures, PageHead, Panel, PanelTitle, TextButton, TextLink } from '../ui'
import type { Rate } from './office'

type FollowUp = {
  id: number
  status: 'open' | 'callback' | 'booked' | 'declined'
  harvested_at: string
  acres: string
  farmer: { id: number; name: string; phone: string; village: string }
  field_id: number
  booking: { id: number; status: string; start_at: string | null; by_farmer: boolean } | null
}
const isWaiting = ({ status }: FollowUp) => status === 'open' || status === 'callback'

export function HarvestPage() {
  const { t } = useStaff()
  const { date, when } = useDates()
  const list = useLoad<{ items: FollowUp[]; waiting: number }>('/follow-ups')
  useRefresh(list.reload) // farmers book from their own page
  const rates = useLoad<{ items: Rate[] }>('/rates')
  const { send, busy, failure } = useSend()
  const [chosen, setChosen] = useState<number | null>(null)
  if (!list.data || !rates.data) return <Waiting error={list.error ?? rates.error} reload={() => [list, rates].forEach(({ reload }) => reload())} />

  const { items, waiting } = list.data
  const selected = items.find((item) => item.id === chosen && isWaiting(item)) ?? items.findLast(isWaiting)
  const count = (status: string) => items.filter((item) => item.status === status).length
  const byFarmer = items.filter(({ booking }) => booking?.by_farmer).length
  const daysSince = (time: string) => Math.round((Date.parse(todayInIndia()) - Date.parse(dayInIndia(time))) / 86_400_000)

  async function answer(status: string) {
    await send(`/follow-ups/${selected!.id}/status`, { status })
    list.reload()
  }

  return (
    <>
      <PageHead title={t('Harvest follow-up', 'कटाई के बाद संपर्क')} body={t('Every finished harvest appears here by itself, and the farmer is asked to book a straw reaper. Call those who have not booked yet, before the stubble is burnt.', 'हर पूरी कटाई यहाँ अपने आप आती है और किसान को स्ट्रॉ रीपर बुक करने का सुझाव मिलता है। जिन्होंने अभी बुक नहीं किया, उन्हें पराली जलने से पहले फ़ोन करें।')} />
      <Figures
        items={[
          { label: t('Still to call', 'कॉल बाकी'), value: waiting, note: t('stubble at risk', 'पराली जलने का ख़तरा'), color: waiting ? 'bg-peach' : undefined },
          { label: t('Straw reaper booked', 'स्ट्रॉ रीपर बुक'), value: count('booked'), note: t(`${byFarmer} by farmers themselves`, `${byFarmer} किसानों ने ख़ुद किए`) },
          { label: t('Declined', 'मना किया'), value: count('declined') },
        ]}
      />
      <Problem error={failure} />
      {items.length === 0 ? (
        <Panel index={2}>{t('No harvest is finished yet.', 'अभी कोई कटाई पूरी नहीं हुई है।')}</Panel>
      ) : (
        <Panel index={2}>
          <DataTable
            rows={items}
            rowKey={(item) => item.id}
            highlight={(item) => item === selected}
            columns={[
              { label: t('Farmer', 'किसान'), value: (item) => item.farmer.name },
              { label: t('Village', 'गाँव'), value: (item) => item.farmer.village },
              { label: t('Harvested', 'कटाई'), value: (item) => date(item.harvested_at) },
              { label: t('Days since', 'कितने दिन'), value: (item) => daysSince(item.harvested_at), right: true },
              { label: t('Acres', 'एकड़'), value: (item) => item.acres, right: true },
              { label: t('Straw reaper', 'स्ट्रॉ रीपर'), value: (item) => named(item.status), look: 'status' },
              { label: t('Straw reaper comes', 'स्ट्रॉ रीपर कब'), value: ({ booking }) => (!booking ? '-' : booking.status === 'completed' ? t('Work done', 'काम पूरा') : booking.start_at ? when(booking.start_at) : t('In the queue', 'कतार में')) },
              { label: t('Booked by', 'किसने बुक किया'), value: ({ booking }) => (!booking ? '-' : booking.by_farmer ? t('Farmer', 'किसान') : t('Office', 'कार्यालय')) },
            ]}
            actions={(item) => (item.booking ? <TextLink to={managerPath(`bookings/${item.booking.id}`)}>BK-{item.booking.id}</TextLink> : isWaiting(item) && <TextButton onClick={() => setChosen(item.id)}>{t('Contact', 'संपर्क')}</TextButton>)}
          />
        </Panel>
      )}
      {selected && (
        <Panel key={selected.id} index={3}>
          <PanelTitle action={<a href={`tel:+91${selected.farmer.phone}`} className="font-semibold text-accent underline underline-offset-4">{selected.farmer.phone}</a>}>{t(`Contact ${selected.farmer.name}`, `${selected.farmer.name} से संपर्क`)}</PanelTitle>
          <FarmerMessage phone={selected.farmer.phone} text={strawMessage(selected.farmer, rates.data.items.find(({ service }) => service === 'straw_reaper')!.rate)} />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <ButtonLink to={managerPath(`bookings/new?farmer=${selected.farmer.id}&field=${selected.field_id}&service=straw_reaper&follow_up=${selected.id}`)}>{t('Book straw reaper', 'स्ट्रॉ रीपर बुक करें')}</ButtonLink>
            <Button look="plain" disabled={busy} onClick={() => answer('callback')}>
              {t('Call later', 'बाद में कॉल')}
            </Button>
            <Button look="plain" disabled={busy} onClick={() => answer('declined')}>
              {t('Declined', 'मना किया')}
            </Button>
          </div>
        </Panel>
      )}
    </>
  )
}
