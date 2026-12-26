import type { Words } from '../data.ts'

export type Period = 'today' | 'week' | 'season'

/** The farming season of a day. Kharif runs from June to October, Rabi from November to May. */
export function seasonOf(day: string): { from: string; name: Words } {
  const [year, month] = day.split('-').map(Number)
  if (month >= 6 && month <= 10) return { from: `${year}-06-01`, name: [`Kharif ${year}`, `ख़रीफ़ ${year}`] }
  const start = month > 10 ? year : year - 1
  const years = `${start}-${String(start + 1).slice(2)}`
  return { from: `${start}-11-01`, name: [`Rabi ${years}`, `रबी ${years}`] }
}

/** The first day of the period that holds `today`. Weeks start on Monday. */
export function startOf(period: Period, today: string) {
  if (period === 'today') return today
  if (period === 'season') return seasonOf(today).from
  const day = new Date(`${today}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
  return day.toISOString().slice(0, 10)
}
