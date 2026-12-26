import { Link } from 'react-router'
import { useLoad, useRefresh } from '../live'
import { managerPath, useStaff } from '../staff'
import { machineName, placeName, type Issue } from './issueFacts'

/** On every page of the manager, until a mechanic is chosen, and then on every page of that mechanic, until the repair starts. */
export function BreakdownAlert({ role }: { role: 'manager' | 'mechanic' }) {
  const { t, label } = useStaff()
  const isManager = role === 'manager'
  const { data, reload } = useLoad<{ items: (Issue & { id: number })[] }>(isManager ? '/repairs/unassigned' : '/mechanic/tickets?status=reported&limit=5')
  useRefresh(reload)

  return (
    <div role="alert" className="space-y-2 empty:hidden print:hidden">
      {data?.items.map((ticket) => (
        <Link key={ticket.id} to={isManager ? managerPath('workshop') : `/portal/mechanic/tickets/${ticket.id}`} className="block rounded-lg border-2 border-error bg-white px-4 py-3 text-sm font-semibold text-error hover:underline">
          {t(`${machineName(ticket, label)} broke down`, `${machineName(ticket, label)} ख़राब हुई`)}: {ticket.issue} · {placeName(ticket)}
          {isManager && ` · ${t('Choose a mechanic', 'मैकेनिक चुनें')}`}
        </Link>
      ))}
    </div>
  )
}
