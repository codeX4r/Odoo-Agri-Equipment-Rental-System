import { Link } from 'react-router'
import { api } from '../api'
import { cropImpact, inGrowingSeason, serviceFor, type Service, type Stage } from './farmer/weather'
import { todayInIndia, useLoad } from './live'
import type { Page } from './operator/work'
import { useStaff } from './staff'
import { Suggestion } from './Suggestion'
import { suggestionLink } from './weatherNames'

type SavedField = {
  id: number
  name: string | null
  crop: string
  location: string | null
  calendar: { windows: { task: 'sow' | 'harvest'; from: string; to: string }[] } | null
}
type Alerts = Page<SavedField> & { services?: Service[] }
type Crops = Map<Stage, SavedField[]>

const conditions = {
  sow: ['If sowing is still due', 'अगर बुवाई बाकी है'],
  harvest: ['If the crop is ready and dry', 'अगर फसल पक गई है और सूखी है'],
  grow: ['If the soil needs water', 'अगर मिट्टी में नमी कम है'],
} satisfies Record<Stage, [string, string]>

/** The farmer's fields that are in season, by the work that is due. */
async function loadCrops() {
  const month = todayInIndia().slice(0, 7)
  const crops: Crops = new Map()
  let cursor: number | null = null
  let services: Service[] = []
  do {
    const page: Alerts = await api('GET', `/alerts${cursor ? `?cursor=${cursor}` : ''}`)
    services = page.services ?? []
    for (const field of page.items) {
      const windows = field.calendar?.windows
      if (!windows || !inGrowingSeason(windows, month)) continue
      const active = windows.filter(({ from, to }) => from <= month && month <= to)
      const task = active.find((window) => window.task === 'harvest')?.task ?? active[0]?.task ?? 'grow'
      crops.set(task, [...(crops.get(task) ?? []), field])
    }
    cursor = page.next_cursor
  } while (cursor)
  return { crops, services }
}

/** What the weather means for the crops that are in season, with the machine that helps. `rain` is the chance today or tomorrow. */
export function CropAdvice({ rain, onLeave }: { rain: number; onLeave: () => void }) {
  const { t, label } = useStaff()
  const { data } = useLoad('crop advice', loadCrops)
  if (!data?.crops.size) return null
  const { crops, services } = data

  return Array.from(crops, ([task, fields]) => {
    const service = serviceFor(task, rain, services)
    return (
      <Suggestion key={task} title={[...new Set(fields.map(({ crop }) => label(crop)))].join(', ')} text={t(...cropImpact(task, rain))}>
        {service && (
          <>
            <span className="mt-1 block text-muted">{t(...conditions[task])}</span>
            {fields.map((field) => (
              <Link key={field.id} onClick={onLeave} to={`/portal/farmer/request?field=${field.id}&machine=${service}`} className={suggestionLink}>
                {t(`Ask for: ${label(service)}`, `मँगाएँ: ${label(service)}`)}
                {fields.length > 1 && ` · ${field.name || `${t('Field', 'खेत')} ${field.id}`}`}
              </Link>
            ))}
          </>
        )}
      </Suggestion>
    )
  })
}
