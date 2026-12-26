import { useState } from 'react'
import { useParams } from 'react-router'
import { formatRupees } from '../../rates'
import { fromLocalTime, named, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Button, Facts, Input, Note, PageHead, Panel, PanelTitle, StaffForm, Status, TextLink } from '../ui'
import { issueFacts, machineName } from './issueFacts'
import { hoursLeft, type List, type Part, type Plan, type Ticket, type TicketEvent } from './workshop'

type Details = Ticket & { plan: Plan; events: TicketEvent[]; parts: { part_id: number; quantity: number; unit_price: string; part: Part }[] }

export function TicketPage() {
  const { id } = useParams()
  const { t, label } = useStaff()
  const { when } = useDates()
  const ticket = useLoad<Details>(`/mechanic/tickets/${id}`)
  const parts = useLoad<List<Part>>('/mechanic/parts')
  const { send, busy, failure } = useSend()
  const [extra, setExtra] = useState<number[]>([])
  if (!ticket.data || !parts.data) {
    return (
      <Waiting
        error={ticket.error ?? parts.error}
        reload={() => {
          ticket.reload()
          parts.reload()
        }}
      />
    )
  }

  const { data } = ticket
  const allParts = parts.data.items
  const partName = (partId: number) => allParts.find((part) => part.id === partId)?.name ?? `#${partId}`
  const stockOf = (partId: number) => allParts.find((part) => part.id === partId)?.stock ?? 0
  // The server refuses to close a repair without every part it waited for.
  const required = data.events.flatMap((event) => event.needed_part_id ?? [])
  const used = [...new Set([...required, ...extra])]
  const unused = allParts.filter((part) => !used.includes(part.id))

  async function move(body: Record<string, unknown>) {
    if (await send(`/mechanic/tickets/${id}/status`, body)) setExtra([])
    ticket.reload()
    parts.reload()
  }
  const readyAt = (value: string) => (value ? { ready_at: fromLocalTime(value) } : {})

  return (
    <>
      <PageHead title={`${machineName(data, label)} · ${label(named(data.kind))}`} body={`${data.issue}`}>
        <Status value={named(data.status)} />
      </PageHead>
      <Problem error={failure} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel>
          <PanelTitle action={<TextLink to={`/portal/mechanic/history?machine=${data.machine_code}`}>{t('Machine history', 'मशीन का इतिहास')}</TextLink>}>{t('Problem', 'समस्या')}</PanelTitle>
          <Facts
            items={[
              ...issueFacts(data, { t, label }),
              [t('Reported', 'सूचना'), when(data.reported_at)],
              [t('Engine hours then', 'तब इंजन के घंटे'), data.meter_hours],
              [t('Next service', 'अगली सर्विस'), t(...hoursLeft(data.plan))],
              [t('Expected ready', 'कब तक ठीक'), when(data.ready_at)],
            ]}
          />
        </Panel>
        <Panel index={1}>
          <PanelTitle>{t('What happened', 'क्या हुआ')}</PanelTitle>
          <Facts items={data.events.map((event) => [when(event.created_at), `${label(named(event.status))}${event.needed_part_id ? `: ${partName(event.needed_part_id)}` : ''}`])} />
        </Panel>
      </div>

      {data.status === 'reported' && (
        <Button disabled={busy} onClick={() => move({ status: 'in_repair' })}>
          {t('Start repair', 'मरम्मत शुरू करें')}
        </Button>
      )}
      {data.status === 'waiting_for_part' && (
        <Panel index={2}>
          <Note>
            {t('Add the part to stock when it arrives, then continue.', 'पुर्ज़ा आने पर उसे स्टॉक में जोड़ें, फिर आगे बढ़ें।')} <TextLink to="/portal/mechanic/parts">{t('Spare parts', 'पुर्ज़े')}</TextLink>
          </Note>
          <div className="mt-4">
            <Button disabled={busy} onClick={() => move({ status: 'in_repair' })}>
              {t('Continue repair', 'मरम्मत जारी रखें')}
            </Button>
          </div>
        </Panel>
      )}
      {data.status === 'in_repair' && (
        <>
          <Panel index={2}>
            <PanelTitle>{t('Finish repair', 'मरम्मत पूरी करें')}</PanelTitle>
            {unused.length > 0 && (
              <div className="mb-4">
                <Input name="extra" label={t('Add a part you used', 'लगा हुआ पुर्ज़ा जोड़ें')} value="" onChange={(value) => value && setExtra([...extra, Number(value)])} options={[{ value: '', label: t('Choose a part', 'पुर्ज़ा चुनें') }, ...unused.map((part) => ({ value: String(part.id), label: `${part.name} (${part.stock})` }))]} />
              </div>
            )}
            <StaffForm
              submit={t('Mark as fixed', 'ठीक हो गया')}
              busy={busy}
              onSubmit={({ work_done, hours_spent, next_service_hours, ...values }) =>
                move({
                  status: 'fixed',
                  work_done,
                  hours_spent,
                  ...(next_service_hours && { next_service_hours }),
                  parts: used.map((partId) => ({ part_id: partId, quantity: Number(values[`part-${partId}`]) })),
                })
              }
            >
              {used.map((partId) => (
                <Input key={partId} name={`part-${partId}`} type="number" label={`${partName(partId)}: ${t('how many used', 'कितने लगे')}`} hint={t(`${stockOf(partId)} in stock`, `स्टॉक में ${stockOf(partId)}`)} defaultValue={1} min={1} step={1} />
              ))}
              <Input name="work_done" label={t('Work done', 'क्या काम किया')} maxLength={2000} />
              <Input name="hours_spent" type="number" label={t('Hours spent', 'कितने घंटे लगे')} min={0.01} max={999999} step={0.01} />
              <Input
                name="next_service_hours"
                type="number"
                label={t('Next service at engine hours', 'अगली सर्विस कितने घंटे पर')}
                hint={t(`Now at ${data.plan.meter_hours}`, `अभी ${data.plan.meter_hours}`)}
                min={0.1}
                step={0.1}
                optional={data.kind === 'breakdown'}
              />
            </StaffForm>
            {extra.length > 0 && (
              <div className="mt-3">
                <Button look="plain" onClick={() => setExtra([])}>
                  {t('Remove added parts', 'जोड़े गए पुर्ज़े हटाएँ')}
                </Button>
              </div>
            )}
          </Panel>
          <Panel index={3}>
            <PanelTitle>{t('Waiting for a part?', 'पुर्ज़े का इंतज़ार है?')}</PanelTitle>
            <StaffForm look="plain" submit={t('Wait for part', 'पुर्ज़े का इंतज़ार करें')} busy={busy} onSubmit={({ needed, ready, ready_time }) => move({ status: 'waiting_for_part', needed_part_id: Number(needed), ...readyAt(ready && `${ready}T${ready_time}`) })}>
              <Input name="needed" label={t('Which part?', 'कौन सा पुर्ज़ा?')} options={allParts.map((part) => ({ value: String(part.id), label: `${part.name} (${part.stock})` }))} />
              <Input name="ready" type="date" label={t('Expected ready (optional)', 'कब तक ठीक (ज़रूरी नहीं)')} optional />
              <Input name="ready_time" type="time" label={t('Time on that day', 'उस दिन का समय')} defaultValue="18:00" />
            </StaffForm>
          </Panel>
        </>
      )}
      {data.status === 'fixed' && (
        <Panel index={2}>
          <PanelTitle>{t('Repair', 'मरम्मत')}</PanelTitle>
          <Facts
            items={[
              [t('Fixed', 'ठीक हुआ'), when(data.fixed_at)],
              [t('Work done', 'काम'), data.work_done],
              [t('Hours spent', 'घंटे लगे'), data.hours_spent],
              ...data.parts.map(({ part, quantity, unit_price }): [string, string] => [part.name, `${quantity} × ${formatRupees(Number(unit_price))}`]),
              [t('Cost of parts', 'पुर्ज़ों का ख़र्च'), formatRupees(Number(data.parts_cost))],
            ]}
          />
        </Panel>
      )}
    </>
  )
}
