import { formatRupees } from '../../rates'
import { useCached } from '../../offline/usePortal'
import { named, useRefresh } from '../live'
import { Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { ButtonLink, DataTable, Facts, Figures, PageHead, Panel, PanelTitle, TextLink } from '../ui'
import { ClosedAlerts } from './ClosedAlerts'
import { machineName, placeName } from './issueFacts'
import { hoursLeft, stockNames, type Part, type Plan, type Ticket } from './workshop'

type Dashboard = { broken_down: number; overdue: number; due_soon: number; tickets: Ticket[]; service: Plan[]; to_buy: Part[]; purchase_total: string }

export function MechanicHomePage() {
  const { t, label } = useStaff()
  const { data, error, reload } = useCached<Dashboard>('/mechanic/dashboard', cache => cache.dashboard)
  useRefresh(reload)
  if (!data) return <Waiting error={error} reload={reload} />

  return (
    <>
      <PageHead title={t('Workshop', 'वर्कशॉप')} body={t('The repairs the manager gave you, and the services due', 'मैनेजर ने आपको दी हुई मरम्मत, और बाकी सर्विस')}>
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
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="min-w-0 lg:col-span-2">
          <Panel index={1}>
            <PanelTitle>{t('Open repairs', 'चालू मरम्मत')}</PanelTitle>
            <DataTable
              rows={data.tickets}
              rowKey={(ticket) => ticket.id}
              columns={[
                { label: t('Machine', 'मशीन'), value: (ticket) => machineName(ticket, label), wrap: true },
                { label: t('Problem', 'समस्या'), value: (ticket) => ticket.issue, wrap: true },
                { label: t('Place', 'जगह'), value: placeName, wrap: true },
                { label: t('Reported by', 'सूचना देने वाले'), value: (ticket) => [ticket.reported_by, ticket.phone].filter(Boolean).join(', '), wrap: true },
                { label: t('Status', 'स्थिति'), value: (ticket) => named(ticket.status), look: 'status' },
              ]}
              actions={(ticket) => <TextLink to={`/portal/mechanic/tickets/${ticket.id}`}>{t('Open', 'खोलें')}</TextLink>}
            />
          </Panel>
        </div>
        <Panel index={2}>
          <PanelTitle>{t('Service due soonest', 'सबसे पहले सर्विस')}</PanelTitle>
          <Facts items={data.service.map((plan) => [plan.machine_code, t(...hoursLeft(plan))])} />
        </Panel>
        <Panel index={3}>
          <PanelTitle>{t('Parts to buy', 'ख़रीदने वाले पुर्ज़े')}</PanelTitle>
          <Facts items={data.to_buy.map((part) => [part.name, `${t(`${part.stock} left, need ${part.minimum}`, `${part.stock} बचे, ${part.minimum} चाहिए`)} · ${label(stockNames[part.status])}`])} />
        </Panel>
      </div>
    </>
  )
}
