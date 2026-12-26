import { Link } from 'react-router'
import type { Role } from '../signInForm'
import { CropAdvice } from './CropAdvice'
import { useDates, useLoad, useRefresh } from './live'
import { managerPath, useStaff } from './staff'
import { Suggestion } from './Suggestion'
import { cityNames, sceneColors, skyName, staffTips, suggestionLink, WET, type WeekWeather } from './weatherNames'
import { SkyIcon, WeatherScene } from './WeatherScene'

const TEN_MINUTES = 600_000

/** The weather now, the next 7 days and what to do about it, small, below the menu. Nothing is shown when there is no forecast. */
export function Weather({ role, onLeave }: { role: Role; onLeave: () => void }) {
  const { t } = useStaff()
  const { weekday, dayNumber } = useDates()
  const { data, reload } = useLoad<{ weather: WeekWeather | null }>('/alerts/weather')
  useRefresh(reload, TEN_MINUTES)
  if (!data?.weather) return null

  const { city, now, days } = data.weather
  const wet = days.find(({ rain }) => rain >= WET)
  return (
    <aside aria-label={t('Weather', 'मौसम')} className="mt-3 overflow-hidden rounded-card border border-ink/25 bg-white max-lg:max-w-sm">
      <div className={`relative h-21 bg-linear-to-b ${sceneColors(now.sky, now.night)}`}>
        <WeatherScene sky={now.sky} night={now.night} />
        <div className="relative px-3 pt-1.5">
          <p className="text-[0.7rem] font-semibold">{t(...cityNames[city])}</p>
          <p className="text-3xl leading-none font-semibold tracking-tight tabular-nums">{now.temp}°</p>
          <p className="mt-0.5 text-xs font-semibold">{t(...skyName(now.sky, now.night))}</p>
        </div>
      </div>
      <ol className="grid grid-cols-7 px-1 pt-1 text-center text-[0.68rem] leading-tight">
        {days.map((day) => (
          <li key={day.date} title={t(`${day.high}° / ${day.low}°, rain ${day.rain}%`, `${day.high}° / ${day.low}°, बारिश ${day.rain}%`)} className={`relative flex min-w-0 flex-col items-center gap-0.5 rounded-lg py-1 ${day.rain >= WET ? 'bg-sky' : ''}`}>
            <span className="max-w-full truncate text-muted">{weekday(day.date)}</span>
            <span className="font-medium">{dayNumber(day.date)}</span>
            <SkyIcon sky={day.sky} className="my-0.5 size-4.5" />
            <span className="sr-only">{t(...skyName(day.sky, false))}</span>
            <span className="font-semibold tabular-nums">{day.high}°</span>
            <span className="text-muted tabular-nums">{day.low}°</span>
          </li>
        ))}
      </ol>
      <p className="flex flex-wrap items-baseline justify-between gap-x-2 px-3 pt-0.5 pb-1.5 text-xs">
        <span className="font-semibold">{wet ? t(`Rain likely: ${weekday(wet.date)} ${dayNumber(wet.date)}`, `बारिश हो सकती है: ${weekday(wet.date)} ${dayNumber(wet.date)}`) : t('Rain is not likely', 'बारिश की संभावना कम')}</span>
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="text-[0.65rem] text-muted underline underline-offset-2">
          Open-Meteo
        </a>
      </p>
      {role === 'farmer' ? (
        <CropAdvice rain={Math.max(days[0].rain, days[1].rain)} onLeave={onLeave} />
      ) : (
        <Suggestion title={t('Suggestion', 'सुझाव')} text={t(...staffTips[role][wet ? 0 : 1])}>
          {wet && (role === 'manager' || role === 'owner') && (
            <Link to={managerPath('schedule/rain')} onClick={onLeave} className={suggestionLink}>
              {t('Rain: move bookings', 'बारिश: बुकिंग आगे बढ़ाएँ')}
            </Link>
          )}
        </Suggestion>
      )}
    </aside>
  )
}
