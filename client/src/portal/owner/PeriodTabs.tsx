import { todayInIndia } from '../live'
import { useStaff } from '../staff'
import { Tabs } from '../ui'
import { seasonOf, type Period } from './period'

export function PeriodTabs({ value, onChange }: { value: Period; onChange: (period: Period) => void }) {
  const { t } = useStaff()
  return (
    <Tabs
      value={value}
      onChange={onChange}
      options={[
        { value: 'today', label: t('Today', 'आज') },
        { value: 'week', label: t('This week', 'इस हफ़्ते') },
        { value: 'season', label: t(...seasonOf(todayInIndia()).name) },
      ]}
    />
  )
}
