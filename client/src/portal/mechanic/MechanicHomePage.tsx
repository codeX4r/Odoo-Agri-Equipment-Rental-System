import { formatRupees } from '../../rates'
import { named, useDates, useLoad, useRefresh } from '../live'
import { Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { ButtonLink, DataTable, Facts, Figures, PageHead, Panel, PanelTitle, TextLink } from '../ui'
import { ClosedAlerts } from './ClosedAlerts'
import { hoursLeft, stockNames, type Part, type Plan, type Ticket } from './workshop'

type Dashboard = { broken_down: number; overdue: number; due_soon: number; tickets: Ticket[]; service: Plan[]; to_buy: Part[]; purchase_total: string }

export function MechanicHomePage() {
  const { t, label } = useStaff()
  const { when } = useDates()
  const { data, error, reload } = useLoad<Dashboard>('/mechanic/dashboard')
  useRefresh(reload)
  if (!data) return <Waiting error={error} reload={reload} />

  return (
    <>
      <PageHead title={t('Workshop', 'वर्कशॉप')} body={t('Fix breakdowns first, then the late services.', 'पहले ख़राब मशीनें ठीक करें, फिर देर वाली सर्विस।')}>
        <ButtonLink to="/portal/mechanic/tickets">{t('See all or report', 'सभी देखें या सूचना दें')}</ButtonLink>
      </PageHead>
      <ClosedAlerts />
      <Figures
        items={[
          { label: t('Broken down', 'ख़राब मशीनें'), value: data.broken_down, to: '/portal/mechanic/tickets', color: data.broken_down ? 'bg-peach' : undefined },
          { label: t('Service late', 'सर्विस में देर'), value: data.overdue, to: '/portal/mechanic/service', color: data.overdue ? 'bg-amber' : undefined },
          { label: t('Due within 50 hours', '50 घंटे में सर्विस'), value: data.due_soon, to: '/portal/mechanic/service' },
          { label: t('Parts to buy', 'ख़रीदने वाले पुर्ज़े'), value: data.to_buy.length, note: formatRupees(Number(data.purchase_total)), to: '/portal/mechanic/parts' },
        ]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-3">
        <div className="grid min-w-0 gap-5 xl:col-span-2">
          <Panel index={1}>
            <PanelTitle>{t('Open repairs', 'चालू मरम्मत')}</PanelTitle>
            <DataTable
              rows={data.tickets}
              rowKey={(ticket) => ticket.id}
              columns={[
                { label: t('Machine', 'मशीन'), value: (ticket) => ticket.machine_code },
                { label: t('Problem', 'समस्या'), value: (ticket) => ticket.issue, wrap: true },
                { label: t('Reported', 'सूचना'), value: (ticket) => when(ticket.reported_at) },
                { label: t('Status', 'स्थिति'), value: (ticket) => named(ticket.status), look: 'status' },
              ]}
              actions={(ticket) => <TextLink to={`/portal/mechanic/tickets/${ticket.id}`}>{t('Open', 'खोलें')}</TextLink>}
            />
          </Panel>
        </div>
        <div className="grid min-w-0 gap-5">
          <Panel index={2}>
            <PanelTitle>{t('Service due soonest', 'सबसे पहले सर्विस')}</PanelTitle>
            <Facts items={data.service.map((plan) => [plan.machine_code, t(...hoursLeft(plan))])} />
          </Panel>
          <Panel index={3}>
            <PanelTitle>{t('Parts to buy', 'ख़रीदने वाले पुर्ज़े')}</PanelTitle>
            <Facts items={data.to_buy.map((part) => [part.name, `${t(`${part.stock} left, need ${part.minimum}`, `${part.stock} बचे, ${part.minimum} चाहिए`)} · ${label(stockNames[part.status])}`])} />
          </Panel>
        </div>
      </div>
    </>
  )
}
