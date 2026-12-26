import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api'
import type { FarmerSummary } from './farmer/farmer'
import type { Page } from './operator/work'
import { managerPath, useStaff } from './staff'

type Answer = { search: string; matches: FarmerSummary[] | null }

/** Finds real farmers from any office page. */
export function FarmerSearch() {
  const { t } = useStaff()
  const [query, setQuery] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const search = query.trim()
  const label = t('Search farmer, phone or village', 'किसान, फ़ोन या गाँव खोजें')

  useEffect(() => {
    if (search.length < 2) return
    let current = true // an answer for older text is ignored
    const timer = setTimeout(() => {
      api<Page<FarmerSummary>>('GET', `/farmers?${new URLSearchParams({ search, limit: '8' })}`).then(
        ({ items }) => current && setAnswer({ search, matches: items }),
        () => current && setAnswer({ search, matches: null }),
      )
    }, 300)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [search])

  const found = answer?.search === search ? answer : null
  const matches = found?.matches ?? []
  const message = !found
    ? t('Searching…', 'खोज रहे हैं…')
    : !found.matches
      ? t('Search is not working. Try again.', 'खोज नहीं हो पाई। फिर कोशिश करें।')
      : matches.length || t('No farmer found.', 'कोई किसान नहीं मिला।')

  return (
    <search className="group relative">
      <Search aria-hidden className="pointer-events-none absolute top-1/2 start-4 size-4 text-muted -translate-y-1/2" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={query}
        maxLength={100}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && setQuery('')}
        className="min-h-11 w-full rounded-full border border-ink/60 bg-white pe-4 ps-10 text-base transition-colors hover:border-ink placeholder:text-muted"
      />
      {search.length >= 2 && (
        <div className="card absolute inset-x-0 top-full z-30 mt-2 hidden max-h-72 overflow-y-auto bg-white p-2 text-sm group-focus-within:block">
          <p role="status" className={matches.length ? 'sr-only' : 'px-3 py-2'}>
            {message}
          </p>
          <ul>
            {matches.map((farmer) => (
              <li key={farmer.id}>
                <Link
                  to={managerPath(`farmers/${farmer.id}`)}
                  onClick={() => setQuery('')}
                  className="flex flex-wrap justify-between gap-x-4 rounded-lg px-3 py-2 hover:bg-cream"
                >
                  <span className="font-semibold">
                    {farmer.name}, {farmer.village}
                  </span>
                  <span className="tabular-nums">{farmer.phone}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </search>
  )
}
