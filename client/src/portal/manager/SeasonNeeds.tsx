import { Sprout } from 'lucide-react'
import { useLoad } from '../live'
import { managerPath, useStaff } from '../staff'
import { Panel, PanelTitle, TextLink } from '../ui'

const needs = {
  sow: ['Sowing · Tractor, rotavator and seed drill', 'बुवाई · ट्रैक्टर, रोटावेटर और सीड ड्रिल'],
  grow: ['Irrigation · Water pump', 'सिंचाई · पानी का पंप'],
  harvest: ['Harvest · Harvester', 'कटाई · हार्वेस्टर'],
} satisfies Record<string, [string, string]>

/** What the crops of the farmers will need this month or next, so machines are serviced in time. */
export function SeasonNeeds() {
  const { t } = useStaff()
  const { data } = useLoad<{ items: { season: 'Rabi' | 'Kharif'; task: keyof typeof needs }[] }>('/alerts/readiness')
  if (!data?.items.length) return null

  return (
    <Panel index={3}>
      <PanelTitle action={<TextLink to={managerPath('workshop')}>{t('Check workshop', 'वर्कशॉप देखें')}</TextLink>}>{t('Farmers may need', 'किसानों को ज़रूरत पड़ सकती है')}</PanelTitle>
      {data.items.map(({ season, task }) => (
        <p key={season} className="flex items-center gap-2 py-1 text-sm font-medium">
          <Sprout aria-hidden className="size-4.5 shrink-0 text-leaf" />
          <span>
            {season === 'Rabi' ? t('Rabi (winter crops)', 'रबी (सर्दी की फ़सलें)') : t('Kharif (rainy season crops)', 'ख़रीफ़ (बारिश की फ़सलें)')} · {t(...needs[task])}
          </span>
        </p>
      ))}
      <p className="mt-1 text-xs text-muted">{t('Check availability and schedule any service due before fieldwork.', 'उपलब्धता जाँचें और खेत के काम से पहले ज़रूरी सर्विस कराएँ।')}</p>
    </Panel>
  )
}
