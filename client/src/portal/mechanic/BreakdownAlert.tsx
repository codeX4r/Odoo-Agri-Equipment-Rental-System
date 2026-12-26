import { Link } from 'react-router'
import { useLoad, useRefresh } from '../live'
import { useStaff } from '../staff'
import type { List, Ticket } from './workshop'

/** On every workshop page. A breakdown reported in the field shows up without reloading. */
export function BreakdownAlert() {
  const { t } = useStaff()
  const { data, reload } = useLoad<List<Ticket>>('/mechanic/tickets?status=reported&limit=5')
  useRefresh(reload)

  return (
    <div role="alert" className="space-y-2 empty:hidden">
      {data?.items.map((ticket) => (
        <Link key={ticket.id} to={`/portal/mechanic/tickets/${ticket.id}`} className="block rounded-lg border-2 border-error bg-white px-4 py-3 text-sm font-semibold text-error hover:underline">
          {t(`${ticket.machine_code} broke down`, `${ticket.machine_code} ख़राब हुई`)}: {ticket.issue}
          {ticket.location && ` · ${ticket.location}`}
        </Link>
      ))}
    </div>
  )
}
