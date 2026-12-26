import { formatMoney } from '../../rates'
import { plural, useStaff } from '../staff'
import type { Summary } from './office'

/** Charges that still grow, so they are shown next to the bills and not in them. */
export function LateTools({ dues }: { dues: Summary }) {
  const { t } = useStaff()
  if (!dues.late_tools) return null
  return (
    <p className="mt-4 border-t border-ink/15 pt-3 text-sm">
      {t(`Also ${formatMoney(dues.late_tools_owed)} so far for ${plural(dues.late_tools, 'tool')} not returned in time. It is billed when the tool is back.`, `साथ में ${dues.late_tools} औज़ार समय पर नहीं लौटे, अब तक ${formatMoney(dues.late_tools_owed)}। लौटने पर बिल बनेगा।`)}
    </p>
  )
}
