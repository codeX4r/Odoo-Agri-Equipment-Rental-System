import { useState } from 'react'
import { Link } from 'react-router'
import { searchFarmers } from './dashboard'
import { managerPath, useStaff } from './staff'

export function FarmerSearch() {
  const { data, t } = useStaff()
  const [query, setQuery] = useState('')
  const matches = searchFarmers(data, query)
  const label = t('Search farmer, phone or booking', 'किसान, फ़ोन या बुकिंग खोजें')

  return (
    <search className="group relative">
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && setQuery('')}
        className="min-h-11 w-full rounded-full border border-ink bg-white px-4 text-base placeholder:text-muted"
      />
      {query.trim().length >= 2 && (
        <div className="card absolute inset-x-0 top-full z-30 mt-2 hidden max-h-72 overflow-y-auto bg-white p-2 text-sm group-focus-within:block">
          <p role="status" className={matches.length ? 'sr-only' : 'px-3 py-2'}>
            {matches.length || t('No farmer or booking found.', 'कोई किसान या बुकिंग नहीं मिली।')}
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
                  <span className="w-full text-muted">{farmer.bookings.join(', ')}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </search>
  )
}
