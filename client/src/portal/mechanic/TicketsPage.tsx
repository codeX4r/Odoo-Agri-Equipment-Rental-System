import { useDisconnected } from '../../offline/usePortal'
import { useField } from '../../offline/useField'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../../api'
import { named, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Button, DataTable, Input, PageHead, Panel, PanelTitle, StaffForm, Tabs, TextLink } from '../ui'
import { machineName, placeName } from './issueFacts'
import type { List, Plan, Ticket } from './workshop'

export function TicketsPage() {
  const { t, label } = useStaff()
  const { when } = useDates()
  const navigate = useNavigate()
  const [status, setStatus] = useState<'all' | 'fixed'>('all')
  const [pages, setPages] = useState(1)
  const [reporting, setReporting] = useState(false)
  const offline = useDisconnected()
  const cached = useField()?.cache?.dashboard
  const plans = useLoad<List<Plan>>('/mechanic/service-plans', undefined, !offline)
  const { send, busy, failure } = useSend()
  const live = useLoad(`tickets ${status} ${pages}`, async () => {
    const items: Ticket[] = []
    let next: number | null = null
    for (let page = 0; page < pages; page++) {
      const query = new URLSearchParams({ limit: '50', ...(status === 'fixed' && { status }), ...(next && { cursor: String(next) }) })
      const answer: List<Ticket> = await api('GET', `/mechanic/tickets?${query}`)
      items.push(...answer.items)
      next = answer.next_cursor
      if (!next) break
    }
    return { items, next }
  }, !offline)
  const { error, reload } = live
  const data = offline && cached ? { items: status === 'fixed' ? [] : cached.tickets, next: null } : live.data

  return (
    <>
      <PageHead title={t('Repairs', 'मरम्मत')} body={t('Breakdowns and services given to you, newest first', 'आपको मिली ख़राबी और सर्विस, नई सबसे ऊपर')}>
        {!reporting && !offline && plans.data && <Button onClick={() => setReporting(true)}>{t('Report a breakdown', 'ख़राबी की सूचना दें')}</Button>}
      </PageHead>
      {reporting && !offline && plans.data && (
        <Panel>
          <PanelTitle>{t('Report a breakdown', 'ख़राबी की सूचना दें')}</PanelTitle>
          <StaffForm
            submit={t('Save', 'सहेजें')}
            busy={busy}
            onCancel={() => setReporting(false)}
            onSubmit={async ({ machine_code, issue, location }) => {
              const ticket = await send<Ticket>('/mechanic/tickets', { machine_code, kind: 'breakdown', issue, ...(location && { location }) })
              if (ticket) navigate(`/portal/mechanic/tickets/${ticket.id}`)
            }}
          >
            <Input name="machine_code" label={t('Machine', 'मशीन')} options={plans.data.items.map((plan) => ({ value: plan.machine_code, label: `${plan.machine_code} · ${plan.machine_type}` })).sort((a, b) => a.value.localeCompare(b.value))} />
            <Input name="issue" label={t('What is wrong?', 'क्या ख़राब है?')} maxLength={1000} />
            <Input name="location" label={t('Where is it? (optional)', 'कहाँ है? (ज़रूरी नहीं)')} maxLength={120} optional />
          </StaffForm>
          <div className="mt-4">
            <Problem error={failure} />
          </div>
        </Panel>
      )}
      <Tabs
        value={status}
        options={[
          { value: 'all', label: t('All', 'सभी') },
          { value: 'fixed', label: t('Fixed', 'ठीक हुईं') },
        ]}
        onChange={(next) => {
          setStatus(next)
          setPages(1)
        }}
      />
      {!data ? (
        <Waiting error={error} reload={reload} />
      ) : (
        <Panel index={1}>
          <DataTable
            rows={data.items}
            rowKey={(ticket) => ticket.id}
            columns={[
              { label: t('Machine', 'मशीन'), value: (ticket) => machineName(ticket, label), wrap: true },
              { label: t('Problem', 'समस्या'), value: (ticket) => ticket.issue, wrap: true },
              { label: t('Place', 'जगह'), value: placeName, wrap: true },
              { label: t('Reported by', 'सूचना देने वाले'), value: (ticket) => [ticket.reported_by, ticket.phone].filter(Boolean).join(', '), wrap: true },
              { label: t('Reported', 'सूचना'), value: (ticket) => when(ticket.reported_at) },
              { label: t('Status', 'स्थिति'), value: (ticket) => named(ticket.status), look: 'status' },
            ]}
            actions={(ticket) => <TextLink to={`/portal/mechanic/tickets/${ticket.id}`}>{t('Open', 'खोलें')}</TextLink>}
          />
          {data.next && <Button look="plain" onClick={() => setPages(pages + 1)}>{t('Show more', 'और दिखाएँ')}</Button>}
        </Panel>
      )}
    </>
  )
}
