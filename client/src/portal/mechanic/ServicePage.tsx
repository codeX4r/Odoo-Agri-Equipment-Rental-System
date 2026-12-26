import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { MachineName } from '../MachinePhoto'
import { useStaff } from '../staff'
import { Button, DataTable, Input, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'
import { dueNames, hoursLeft, type List, type Plan, type Ticket } from './workshop'

export function ServicePage() {
  const { t } = useStaff()
  const navigate = useNavigate()
  const { data, error, reload } = useLoad<List<Plan>>('/mechanic/service-plans')
  const { send, busy, failure } = useSend()
  const [form, setForm] = useState<{ kind: 'new' } | { kind: 'meter' | 'service'; plan: Plan } | null>(null)
  if (!data) return <Waiting error={error} reload={reload} />

  async function save(path: string, body: unknown) {
    if (!(await send(path, body))) return
    setForm(null)
    reload()
  }

  return (
    <>
      <PageHead title={t('Service plan', 'सर्विस योजना')} body={t('Planned by engine hours, most urgent first', 'इंजन के घंटों के हिसाब से, सबसे ज़रूरी पहले')}>
        <Button onClick={() => setForm({ kind: 'new' })}>{t('Add a machine', 'मशीन जोड़ें')}</Button>
      </PageHead>
      <Problem error={failure} />
      {form?.kind === 'new' && (
        <Panel>
          <PanelTitle>{t('Add a machine', 'मशीन जोड़ें')}</PanelTitle>
          <StaffForm submit={t('Save machine', 'मशीन सहेजें')} busy={busy} onCancel={() => setForm(null)} onSubmit={({ before_season, ...plan }) => save('/mechanic/service-plans', { ...plan, ...(before_season && { before_season }) })}>
            <Input name="machine_code" label={t('Machine code', 'मशीन का कोड')} hint={t('Letters, numbers and dashes, such as T-09.', 'अंग्रेज़ी अक्षर, अंक और डैश, जैसे T-09।')} maxLength={40} />
            <Input name="machine_type" label={t('Type', 'प्रकार')} maxLength={120} />
            <Input name="meter_hours" type="number" label={t('Engine hours now', 'अभी इंजन के घंटे')} min={0} step={0.1} />
            <Input name="next_service_hours" type="number" label={t('Next service at', 'अगली सर्विस कितने घंटे पर')} min={0.1} step={0.1} />
            <Input name="before_season" label={t('Before season (optional)', 'किस मौसम से पहले (ज़रूरी नहीं)')} maxLength={120} optional />
          </StaffForm>
        </Panel>
      )}
      {form?.kind === 'meter' && (
        <Panel key={`meter ${form.plan.machine_code}`}>
          <PanelTitle>
            {form.plan.machine_code}: {t('new meter reading', 'मीटर की नई रीडिंग')}
          </PanelTitle>
          <StaffForm submit={t('Save reading', 'रीडिंग सहेजें')} busy={busy} onCancel={() => setForm(null)} onSubmit={(body) => save(`/mechanic/service-plans/${form.plan.machine_code}/meter`, body)}>
            <Input name="meter_hours" type="number" label={t('Engine hours', 'इंजन के घंटे')} defaultValue={form.plan.meter_hours} min={Number(form.plan.meter_hours)} step={0.1} />
          </StaffForm>
        </Panel>
      )}
      {form?.kind === 'service' && (
        <Panel key={`service ${form.plan.machine_code}`}>
          <PanelTitle>
            {form.plan.machine_code}: {t('start service', 'सर्विस शुरू करें')}
          </PanelTitle>
          <StaffForm
            submit={t('Start service', 'सर्विस शुरू करें')}
            busy={busy}
            onCancel={() => setForm(null)}
            onSubmit={async ({ issue }) => {
              const ticket = await send<Ticket>('/mechanic/tickets', { machine_code: form.plan.machine_code, kind: 'service', issue })
              if (ticket) navigate(`/portal/mechanic/tickets/${ticket.id}`)
            }}
          >
            <Input name="issue" label={t('What will you do?', 'क्या काम करेंगे?')} defaultValue={`${form.plan.next_service_hours} hour service`} maxLength={1000} />
          </StaffForm>
        </Panel>
      )}
      <Panel index={1}>
        <DataTable
          rows={data.items}
          rowKey={(plan) => plan.machine_code}
          search={t('Search machine', 'मशीन खोजें')}
          columns={[
            { label: t('Machine', 'मशीन'), value: (plan) => plan.machine_code, show: (plan) => <MachineName code={plan.machine_code} kind={plan.machine_type.toLowerCase().replace(' ', '_')} /> },
            { label: t('Type', 'प्रकार'), value: (plan) => plan.machine_type },
            { label: t('Engine hours', 'इंजन के घंटे'), value: (plan) => plan.meter_hours, right: true },
            { label: t('Service at', 'सर्विस कब'), value: (plan) => plan.next_service_hours, right: true },
            { label: t('Hours left', 'बाकी घंटे'), value: (plan) => t(...hoursLeft(plan)) },
            { label: t('Before season', 'मौसम से पहले'), value: (plan) => plan.before_season ?? '-' },
            { label: t('Status', 'स्थिति'), value: (plan) => dueNames[plan.due], look: 'status' },
          ]}
          actions={(plan) => (
            <>
              <TextButton onClick={() => setForm({ kind: 'meter', plan })}>{t('Meter', 'मीटर')}</TextButton>
              <TextButton onClick={() => setForm({ kind: 'service', plan })}>{t('Service', 'सर्विस')}</TextButton>
            </>
          )}
        />
      </Panel>
    </>
  )
}
