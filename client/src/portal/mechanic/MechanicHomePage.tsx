import { formatRupees } from '../../rates'
import { useSession } from '../../session'
import { MeterArt, PartsArt, TractorArt } from '../art'
import { Board, BoardSection, Hero } from '../dashboard'
import { named, useDates, useLoad, useRefresh } from '../live'
import { Waiting } from '../liveUi'
import { plural, useStaff } from '../staff'
import { ButtonLink, DataTable, Facts, TextLink } from '../ui'
import { ClosedAlerts } from './ClosedAlerts'
import { hoursLeft, stockNames, type Part, type Plan, type Ticket } from './workshop'

type Dashboard = { broken_down: number; overdue: number; due_soon: number; tickets: Ticket[]; service: Plan[]; to_buy: Part[]; purchase_total: string }

export function MechanicHomePage() {
  const { t, label } = useStaff()
  const { when } = useDates()
  const { user } = useSession()
  const { data, error, reload } = useLoad<Dashboard>('/mechanic/dashboard')
  useRefresh(reload)
  if (!data) return <Waiting error={error} reload={reload} />

  return (
    <>
      <Hero
        greeting={t(`Hello, ${user?.name}`, `नमस्ते, ${user?.name} जी`)}
        lines={data.broken_down ? [t(plural(data.broken_down, 'machine'), `${data.broken_down} मशीन`), t('broken down', 'ख़राब')] : [t('No machine is', 'कोई मशीन'), t('broken down', 'ख़राब नहीं है')]}
        boxed={data.broken_down ? t(plural(data.broken_down, 'machine'), `${data.broken_down} मशीन`) : undefined}
        body={t('Fix breakdowns first, then the late services.', 'पहले ख़राब मशीनें ठीक करें, फिर देर वाली सर्विस।')}
        actions={<ButtonLink to="/portal/mechanic/tickets">{t('See all or report', 'सभी देखें या सूचना दें')}</ButtonLink>}
        cards={[
          { label: t('Service late', 'सर्विस में देर'), value: data.overdue, to: '/portal/mechanic/service', color: 'cream', art: <TractorArt /> },
          { label: t('Due within 50 hours', '50 घंटे में सर्विस'), value: data.due_soon, to: '/portal/mechanic/service', color: 'amber', art: <MeterArt /> },
          { label: t('Parts to buy', 'ख़रीदने वाले पुर्ज़े'), value: data.to_buy.length, note: formatRupees(Number(data.purchase_total)), to: '/portal/mechanic/parts', color: 'violet', art: <PartsArt /> },
        ]}
      />
      <ClosedAlerts />
      <Board
        side={
          <>
            <BoardSection index={2} title={t('Service due soonest', 'सबसे पहले सर्विस')}>
              <Facts items={data.service.map((plan) => [plan.machine_code, t(...hoursLeft(plan))])} />
            </BoardSection>
            <BoardSection index={3} title={t('Parts to buy', 'ख़रीदने वाले पुर्ज़े')}>
              <Facts items={data.to_buy.map((part) => [part.name, `${t(`${part.stock} left, need ${part.minimum}`, `${part.stock} बचे, ${part.minimum} चाहिए`)} · ${label(stockNames[part.status])}`])} />
            </BoardSection>
          </>
        }
      >
        <BoardSection index={1} title={t('Open repairs', 'चालू मरम्मत')}>
          <DataTable
            rows={data.tickets}
            rowKey={(ticket) => ticket.id}
            columns={[
              { label: t('Machine', 'मशीन'), value: (ticket) => ticket.machine_code },
              { label: t('Problem', 'समस्या'), value: (ticket) => ticket.issue, wrap: true },
              { label: t('Type', 'प्रकार'), value: (ticket) => label(named(ticket.kind)) },
              { label: t('Reported', 'सूचना'), value: (ticket) => when(ticket.reported_at) },
              { label: t('Status', 'स्थिति'), value: (ticket) => named(ticket.status), look: 'status' },
            ]}
            actions={(ticket) => <TextLink to={`/portal/mechanic/tickets/${ticket.id}`}>{t('Open', 'खोलें')}</TextLink>}
          />
        </BoardSection>
      </Board>
    </>
  )
}
