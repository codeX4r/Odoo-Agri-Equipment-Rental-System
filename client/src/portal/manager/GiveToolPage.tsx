import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api } from '../../api'
import { formatMoney } from '../../rates'
import { parsePhone } from '../../requestForm'
import { findByPhone } from '../farmer/farmer'
import { addDays, todayInIndia, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Settings } from '../owner/money'
import { managerPath, useStaff } from '../staff'
import { Input, Note, PageHead, Panel, StaffForm, TextLink } from '../ui'
import type { Request } from './office'
import type { Tool } from './tools'

async function loadStart(requestId: string | null) {
  const [tools, settings, request] = await Promise.all([
    api<{ items: Tool[] }>('GET', '/tools'),
    api<Settings>('GET', '/settings'),
    requestId ? api<Request>('GET', `/requests/${requestId}`) : null,
  ])
  return { tools: tools.items.filter(({ status }) => status === 'in_store'), settings, request }
}

function GiveForm({ tools, settings, request, startTool, reload }: Awaited<ReturnType<typeof loadStart>> & { startTool?: string; reload: () => void }) {
  const { t, label } = useStaff()
  const navigate = useNavigate()
  const { send, busy, failure } = useSend()
  const [phone, setPhone] = useState(request?.phone ?? '')
  const digits = parsePhone(phone)
  const { data: farmer, error } = useLoad(`farmer ${digits}`, () => findByPhone(digits))

  async function give({ tool, due_on, condition }: Record<string, string>) {
    if (await send(`/tools/${tool}/give`, { farmer_id: farmer!.id, due_on, condition, ...(request && { request_id: request.id }) })) navigate(managerPath('tools'))
    else reload()
  }
  if (tools.length === 0) return <Note>{t('No tool is in the store now.', 'अभी स्टोर में कोई औज़ार नहीं है।')}</Note>

  return (
    <div className="max-w-2xl space-y-4">
      <Panel index={1}>
        <StaffForm submit={t(`Take ${formatMoney(settings.tool_deposit)} deposit and give`, `${formatMoney(settings.tool_deposit)} जमा लें और दें`)} busy={busy || !farmer} onSubmit={give} onCancel={() => navigate(-1)}>
          <Input
            name="phone"
            type="tel"
            label={t('Phone of the farmer', 'किसान का फ़ोन')}
            value={phone}
            onChange={setPhone}
            hint={farmer ? t(`Saved farmer: ${farmer.name}, ${farmer.village}`, `सहेजा किसान: ${farmer.name}, ${farmer.village}`) : t('10 digits', '10 अंक')}
          />
          <Input name="tool" label={t('Tool', 'औज़ार')} defaultValue={startTool} options={tools.map(({ id, code, kind }) => ({ value: String(id), label: `${code} · ${label(kind)}` }))} />
          <Input name="due_on" type="date" label={t('Return by', 'कब लौटाना है')} defaultValue={addDays(todayInIndia(), 1)} min={addDays(todayInIndia(), 1)} />
          <Input name="condition" label={t('Condition now', 'अभी की हालत')} defaultValue={t('Good, everything works', 'ठीक, सब चल रहा है')} hint={t('Check the tank, nozzle, battery and straps together.', 'साथ में टंकी, नोज़ल, बैटरी और पट्टे जाँचें।')} maxLength={500} />
        </StaffForm>
        <div className="mt-4">
          <Problem error={failure ?? error} />
        </div>
      </Panel>
      {digits && farmer === null && (
        <Note>
          {t('This number is not saved yet. Add the farmer first.', 'यह नंबर अभी सहेजा नहीं है। पहले किसान जोड़ें।')} <TextLink to={managerPath('farmers')}>{t('Farmers & fields', 'किसान और खेत')}</TextLink>
        </Note>
      )}
    </div>
  )
}

export function GiveToolPage() {
  const { t } = useStaff()
  const [params] = useSearchParams()
  const requestId = params.get('request')
  const { data, error, reload } = useLoad(`give tool ${requestId}`, () => loadStart(requestId))

  return (
    <>
      <PageHead
        title={t('Give out tool', 'औज़ार दें')}
        body={data ? t(`${formatMoney(data.settings.tool_day_rate)} a day, ${formatMoney(data.settings.tool_deposit)} refundable deposit, ${formatMoney(data.settings.tool_late_rate)} for each late day`, `${formatMoney(data.settings.tool_day_rate)} प्रति दिन, ${formatMoney(data.settings.tool_deposit)} वापसी वाली जमा, देर पर ${formatMoney(data.settings.tool_late_rate)} प्रति दिन`) : ''}
      />
      {data ? <GiveForm {...data} startTool={params.get('tool') ?? undefined} reload={reload} /> : <Waiting error={error} reload={reload} />}
    </>
  )
}
