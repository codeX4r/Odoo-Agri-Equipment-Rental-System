import { useEffect, useState } from 'react'
import { api } from '../api'
import { cropImpact, inGrowingSeason, serviceFor, type Stage, type Service } from './farmer/weather'
import { todayInIndia, useLoad } from './live'
import { Link } from 'react-router'
import { useStaff } from './staff'
import type { Page } from './operator/work'

type Season = {
  season: 'Rabi' | 'Kharif' | 'Zaid'
  windows: { task: 'sow' | 'harvest'; from: string; to: string }[]
}
type SavedField = {
  id: number; name: string | null; crop: string; farmer_id: number; village: string; district: string
  location: string | null; calendar: Season | null
  open: number; queued: number; scheduled: number; running: number; past: number
}
type Weather = { city: string; forecast: null | { time: string; fetched: string; pop: number; temp: number; note: string } }

const expiresAt = (forecast: NonNullable<Weather['forecast']>) =>
  Math.min(Date.parse(forecast.time), Date.parse(forecast.fetched) + 1800000)

type Crops = Map<Stage, SavedField[]>

function Outlook({ city, forecast, crops, services, close }: Weather & { crops: Crops; services: Service[]; close: () => void }) {
  const { t, language, label } = useStaff()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const time = (iso: string) => new Date(iso).toLocaleString(language + '-IN', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
  })
  const expired = forecast && now >= expiresAt(forecast)
  if (!forecast || expired) return null
  return (
    <aside aria-label={t('Crop weather', 'फसल का मौसम')} className="mt-4 border-t border-ink/20 pt-3 lg:mt-auto">
      <div className="space-y-2 rounded-lg border border-ink/25 bg-cream p-3 text-sm leading-snug wrap-anywhere">
        <div className="flex items-center justify-between gap-1 font-semibold">
          <span>{city}</span>
          <span>{forecast.temp} °C</span>
        </div>
        <div className="flex items-center justify-between gap-1 rounded-md bg-sky px-2 py-1.5 text-xs">
          <span>{t('Peak rain chance · 24h', 'बारिश की संभावना · 24 घंटे')}</span>
          <strong className="text-sm">{forecast.pop}%</strong>
        </div>
        {Array.from(crops, ([task, fields]) => {
          const service = serviceFor(task, forecast.pop, services)
          const names = new Set(fields.map(f => label(f.crop)))
          return (
            <div key={task} className="space-y-1">
              <h3 className="font-semibold text-accent">{[...names].join(', ')}</h3>
              <p>{t(...cropImpact(task, forecast.pop))}</p>
              {service && (
                <>
                  <p className="text-xs text-ink/80">
                    {task === 'sow' ? t('If sowing is still due', 'अगर बुवाई बाकी है')
                      : task === 'harvest' ? t('If the crop is ready and dry', 'अगर फसल पक गई है और सूखी है')
                      : t('If the soil needs water', 'अगर मिट्टी में नमी कम है')}
                  </p>
                  {fields.map(field => (
                    <Link key={field.id} onClick={close}
                      to={`/portal/farmer/request?field=${field.id}&machine=${service}`}
                      className="block rounded-md border border-ink/25 px-2 py-2 text-xs font-semibold text-accent underline underline-offset-2 hover:bg-sky">
                      {t('Ask for', 'मँगाएँ')} {label(service)}
                      {fields.length > 1 && ' · ' + (field.name || t('Field', 'खेत') + ' #' + field.id)}
                    </Link>
                  ))}
                </>
              )}
            </div>
          )
        })}
        <div className="space-y-0.5 border-t border-ink/15 pt-2 text-xs text-ink/75">
          <p>{t('Forecast', 'अनुमान')} · {time(forecast.time)}</p>
          <p>{t('Updated', 'अपडेट')} · {time(forecast.fetched)}</p>
          <p><a className="underline" href="https://openweathermap.org/">OpenWeather</a> · IST</p>
        </div>
      </div>
    </aside>
  )
}

type Alerts = Page<SavedField> & { weather: Weather[]; services?: Service[] }

export function FarmerWeather({ close }: { close: () => void }) {
  const { language } = useStaff()
  const path = '/alerts?lang=' + language
  const { data, reload } = useLoad(path, async () => {
    const month = todayInIndia().slice(0, 7)
    const crops: Crops = new Map()
    let cursor: number | null = null
    // All of a farmer's fields share their profile district.
    let weather: Weather | undefined
    let services: Service[] = []
    do {
      const page: Alerts = await api('GET', path + (cursor ? '&cursor=' + cursor : ''))
      services = page.services ?? []
      weather ??= page.weather.find(w => w.forecast)
      if (!weather) return null
      for (const field of page.items) {
        const windows = field.calendar?.windows
        if (field.location !== weather.city || !windows || !inGrowingSeason(windows, month)) continue
        const active = windows.filter(w => w.from <= month && month <= w.to)
        const task = active.find(w => w.task === 'harvest')?.task ?? active[0]?.task ?? 'grow'
        const fields = crops.get(task) ?? []
        fields.push(field)
        crops.set(task, fields)
      }
      cursor = page.next_cursor
    } while (cursor)
    return crops.size ? { ...weather, crops, services } : null
  })
  const forecast = data?.forecast
  useEffect(() => {
    if (!forecast) return
    const expires = expiresAt(forecast)
    const timer = setTimeout(reload, Math.max(1000, expires - Date.now()))
    return () => clearTimeout(timer)
  }, [forecast, reload])
  return data && <Outlook {...data} close={close} />
}
