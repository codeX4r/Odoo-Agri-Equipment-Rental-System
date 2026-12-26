import { formatMoney } from '../../rates'
import { named, useDates, useLoad, useRefresh } from '../live'
import { Waiting } from '../liveUi'
import { MachinePhoto } from '../MachinePhoto'
import { ClosedAlerts } from '../mechanic/ClosedAlerts'
import { issueFacts, machineName, type Issue } from '../mechanic/issueFacts'
import type { TicketStatus } from '../mechanic/workshop'
import { managerPath, useStaff } from '../staff'
import { DataTable, Facts, PageHead, Panel, PanelTitle, Status, TextLink } from '../ui'
import { AssignMechanic, type Mechanic } from './AssignMechanic'
import type { Machine } from './office'

type Ticket = { id: number; machine_code: string; kind: 'breakdown' | 'service'; status: TicketStatus; issue: string; location: string | null; reported_at: string; ready_at: string | null; fixed_at: string | null; work_done: string | null; parts_cost: string }
type OpenTicket = Ticket & Issue & { mechanic: Mechanic | null; assigned_at: string | null; needed_part: { name: string; stock: number } | null; steps: { id: number; status: TicketStatus; by: string; at: string; part: string | null }[] }
type Workshop = { open: OpenTicket[]; mechanics: (Mechanic & { open: number })[]; fixed: Ticket[]; service_due: { machine_code: string; hours_left: number }[]; parts_low: { name: string; fits: string; stock: number; minimum: number }[] }

/** Reports from the field wait here for a mechanic. After that it shows how each repair is going. */
export function WorkshopPage() {
  const { t, label } = useStaff()
  const { when, date } = useDates()
  const workshop = useLoad<Workshop>('/repairs')
  const equipment = useLoad<{ items: Machine[] }>('/equipment')
  useRefresh(workshop.reload)
  if (!workshop.data || !equipment.data) return <Waiting error={workshop.error ?? equipment.error} reload={() => [workshop, equipment].forEach(({ reload }) => reload())} />

  const { fixed, mechanics, service_due, parts_low } = workshop.data
  const open = workshop.data.open.toSorted((a, b) => Number(!!a.mechanic) - Number(!!b.mechanic))
  const machineOf = (code: string) => equipment.data!.items.find((machine) => machine.code === code)

  return (
    <>
      <PageHead title={t('Workshop', 'वर्कशॉप')} body={t('Choose a mechanic for each breakdown and follow the repair', 'हर ख़राबी के लिए मैकेनिक चुनें और मरम्मत देखें')} />
      <ClosedAlerts />
      {open.length === 0 && <Panel>{t('No machine is being repaired.', 'किसी मशीन की मरम्मत नहीं चल रही है।')}</Panel>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {open.map((ticket, index) => {
          const machine = machineOf(ticket.machine_code)
          return (
            <Panel key={ticket.id} index={index} className={ticket.mechanic ? undefined : 'border-t-4 border-t-error! bg-white p-4 sm:p-5'}>
              {machine && (
                <div className="group relative mb-3 h-44 overflow-hidden rounded-lg">
                  <MachinePhoto kind={machine.kind} />
                </div>
              )}
              <PanelTitle action={<Status value={named(ticket.status)} />}>
                {machineName(ticket, label)}
              </PanelTitle>
              <Facts
                items={[
                  [t('Type', 'प्रकार'), label(named(ticket.kind))],
                  ...issueFacts(ticket, { t, label }),
                  [t('Reported', 'सूचना'), when(ticket.reported_at)],
                  [t('Mechanic', 'मैकेनिक'), ticket.mechanic ? `${ticket.mechanic.name}, ${when(ticket.assigned_at)}` : <strong key="none" className="text-error">{t('Not chosen yet', 'अभी चुना नहीं')}</strong>],
                  ...(ticket.needed_part ? [[t('Waiting for', 'किसका इंतज़ार'), `${ticket.needed_part.name} (${t(`${ticket.needed_part.stock} in stock`, `स्टॉक में ${ticket.needed_part.stock}`)})`] as [string, string]] : []),
                  [t('Expected back', 'कब तक लौटेगी'), ticket.ready_at ? when(ticket.ready_at) : t('Not known yet', 'अभी पता नहीं')],
                ]}
              />
              <div className="mt-4 empty:hidden">
                <AssignMechanic key={ticket.mechanic?.id} ticketId={ticket.id} mechanic={ticket.mechanic} mechanics={mechanics} onSaved={workshop.reload} />
              </div>
              <ol className="mt-4 space-y-1 border-s-4 border-ink/20 ps-3 text-sm">
                {ticket.steps.map((step) => (
                  <li key={step.id}>
                    <strong className="font-semibold">{label(named(step.status))}</strong>
                    {step.part && ` · ${step.part}`} <span className="text-muted">{when(step.at)}</span>
                  </li>
                ))}
              </ol>
              {machine && machine.booking_ids.length > 0 && (
                <TextLink to={managerPath(`schedule/rain?machine=${machine.id}`)}>{t(`Move ${machine.booking_ids.length} waiting bookings`, `इंतज़ार की ${machine.booking_ids.length} बुकिंग आगे बढ़ाएँ`)}</TextLink>
              )}
            </Panel>
          )
        })}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel index={3}>
          <PanelTitle>{t('Service due', 'सर्विस बाकी')}</PanelTitle>
          {service_due.length ? (
            <Facts items={service_due.map(({ machine_code, hours_left }) => [machine_code, hours_left < 0 ? <span key={machine_code} className="font-semibold text-error">{t(`${-hours_left} hours late`, `${-hours_left} घंटे देर`)}</span> : t(`in ${hours_left} hours`, `${hours_left} घंटे बाकी`)])} />
          ) : (
            <p className="text-sm">{t('No service is due within 50 engine hours.', '50 घंटों में कोई सर्विस बाकी नहीं है।')}</p>
          )}
        </Panel>
        <Panel index={4}>
          <PanelTitle>{t('Spare parts running low', 'कम पड़ रहे पुर्ज़े')}</PanelTitle>
          {parts_low.length ? <Facts items={parts_low.map((part) => [`${part.name}, ${part.fits}`, t(`${part.stock} left, need ${part.minimum}`, `${part.stock} बचे, ${part.minimum} चाहिए`)])} /> : <p className="text-sm">{t('Every part is in stock.', 'सभी पुर्ज़े स्टॉक में हैं।')}</p>}
        </Panel>
      </div>
      {fixed.length > 0 && (
        <Panel index={5}>
          <PanelTitle>{t('Fixed lately', 'हाल में ठीक हुईं')}</PanelTitle>
          <DataTable
            rows={fixed}
            rowKey={(ticket) => ticket.id}
            columns={[
              { label: t('Machine', 'मशीन'), value: (ticket) => ticket.machine_code },
              { label: t('Problem', 'समस्या'), value: (ticket) => ticket.issue, wrap: true },
              { label: t('Work done', 'काम'), value: (ticket) => ticket.work_done ?? '-', wrap: true },
              { label: t('Fixed', 'ठीक हुआ'), value: (ticket) => (ticket.fixed_at ? date(ticket.fixed_at) : '-') },
              { label: t('Cost of parts', 'पुर्ज़ों का ख़र्च'), value: (ticket) => formatMoney(ticket.parts_cost), right: true },
            ]}
          />
        </Panel>
      )}
    </>
  )
}
