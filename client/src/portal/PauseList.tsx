import { useDates } from './live'
import { pauseNames, type Pause } from './operator/work'
import { useStaff } from './staff'
import { Facts } from './ui'

/** Every time the work stood still: why, when and for how long. */
export function PauseList({ pauses }: { pauses: Pause[] }) {
  const { t } = useStaff()
  const { when, clock } = useDates()
  return (
    <Facts
      items={pauses.map((pause, index) => [
        `${index + 1}. ${t(...pauseNames[pause.reason])}${pause.note ? `: ${pause.note}` : ''}`,
        <span key={pause.id}>
          {pause.hours === null ? t('Still paused', 'अभी रुका है') : t(`${Number(pause.hours)} hours lost`, `${Number(pause.hours)} घंटे खोए`)}
          <span className="block text-xs font-normal text-muted">
            {when(pause.started_at)}
            {pause.ended_at && ` - ${clock(pause.ended_at)}`}
          </span>
        </span>,
      ])}
    />
  )
}
