import { useSearchParams } from 'react-router'
import { formatRupees } from '../../rates'
import { named, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { DataTable, Figures, Input, PageHead, Panel, TextLink } from '../ui'
import { hoursLeft, type List, type Plan, type Ticket } from './workshop'

type History = { plan: Plan; last_service: { meter_hours: string; fixed_at: string } | null; parts_cost: string; items: (Ticket & { parts: { quantity: number; part: { name: string } }[] })[] }

function MachineHistory({ code }: { code: string }) {
  const { t, label } = useStaff()
  const { when } = useDates()
  const { data, error, reload } = useLoad<History>(`/mechanic/history/${encodeURIComponent(code)}`)
  if (!data) return <Waiting error={error} reload={reload} />

  return (
    <>
      <Figures
        items={[
          { label: t('Engine hours', 'इंजन के घंटे'), value: data.plan.meter_hours },
          { label: t('Last service', 'पिछली सर्विस'), value: data.last_service?.meter_hours ?? '-', note: data.last_service ? when(data.last_service.fixed_at) : t('None saved', 'कोई दर्ज नहीं') },
          { label: t('Next service', 'अगली सर्विस'), value: data.plan.next_service_hours, note: t(...hoursLeft(data.plan)) },
          { label: t('Spent on parts', 'पुर्ज़ों पर ख़र्च'), value: formatRupees(Number(data.parts_cost)) },
        ]}
      />
      <Panel index={1}>
        <DataTable
          rows={data.items}
          rowKey={(ticket) => ticket.id}
          columns={[
            { label: t('Fixed', 'ठीक हुआ'), value: (ticket) => when(ticket.fixed_at) },
            { label: t('Type', 'प्रकार'), value: (ticket) => label(named(ticket.kind)) },
            { label: t('Hours', 'घंटे'), value: (ticket) => ticket.meter_hours, right: true },
            { label: t('Work done', 'काम'), value: (ticket) => ticket.work_done ?? '-', wrap: true },
            { label: t('Parts', 'पुर्ज़े'), value: (ticket) => ticket.parts.map(({ part, quantity }) => `${part.name} × ${quantity}`).join(', ') || '-', wrap: true },
            { label: t('Cost', 'ख़र्च'), value: (ticket) => Number(ticket.parts_cost), look: 'money' },
          ]}
          actions={(ticket) => <TextLink to={`/portal/mechanic/tickets/${ticket.id}`}>{t('Open', 'खोलें')}</TextLink>}
        />
      </Panel>
    </>
  )
}

export function MachineHistoryPage() {
  const { t } = useStaff()
  const [query, setQuery] = useSearchParams()
  const { data, error, reload } = useLoad<List<Plan>>('/mechanic/service-plans')
  if (!data) return <Waiting error={error} reload={reload} />

  const codes = data.items.map((plan) => plan.machine_code).sort()
  const code = query.get('machine') ?? codes[0]

  return (
    <>
      <PageHead title={t('Machine history', 'मशीन का इतिहास')} body={t('Finished repairs and services', 'पूरी हुई मरम्मत और सर्विस')} />
      <Panel>
        <Input name="machine" label={t('Machine', 'मशीन')} value={code} onChange={(machine) => setQuery({ machine }, { replace: true })} options={codes.map((value) => ({ value, label: value }))} />
      </Panel>
      {code && <MachineHistory code={code} />}
    </>
  )
}
