import type { ReactNode } from 'react'
import type { useStaff } from '../staff'
import type { Ticket } from './workshop'

export type Issue = Pick<Ticket, 'machine_code' | 'machine_type' | 'issue' | 'location' | 'village' | 'district' | 'reported_by' | 'phone'>

/** "Tractor T-05" */
export function machineName({ machine_type, machine_code }: Issue, label: (value: string) => string) {
  const kind = machine_type.toLowerCase().replaceAll(' ', '_')
  const known = label(kind)
  return `${known === kind ? machine_type : known} ${machine_code}` // a mechanic can type any other kind
}
/** "Sanwer, Indore". A report from the workshop has only the place that was typed. */
export const placeName = ({ village, district, location }: Issue) => [village, district].filter(Boolean).join(', ') || location || '-'

/** What a mechanic needs to go there: the problem, the machine, where it stands and whom to call. */
export function issueFacts(issue: Issue, { t, label }: Pick<ReturnType<typeof useStaff>, 't' | 'label'>): [string, ReactNode][] {
  const { village, district, location, reported_by, phone } = issue
  const facts: [string, ReactNode][] = [
    [t('Problem', 'समस्या'), issue.issue],
    [t('Machine', 'मशीन'), machineName(issue, label)],
  ]
  if (village) facts.push([t('Village', 'गाँव'), village])
  if (district) facts.push([t('City or district', 'शहर या ज़िला'), district])
  if (location) facts.push([t('Place', 'जगह'), location])
  if (reported_by) facts.push([t('Reported by', 'सूचना देने वाले'), reported_by])
  if (phone) {
    facts.push([
      t('Mobile number', 'मोबाइल नंबर'),
      <a key="phone" href={`tel:+91${phone}`} className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">
        {phone}
      </a>,
    ])
  }
  return facts
}
