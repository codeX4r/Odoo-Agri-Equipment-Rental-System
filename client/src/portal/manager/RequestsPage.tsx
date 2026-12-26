import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { PillLink } from '../../components/PillLink'
import { parsePhone } from '../../requestForm'
import { named, todayInIndia, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { managerPath, useStaff } from '../staff'
import { Button, DataTable, Facts, Input, PageHead, Panel, PanelTitle, StaffForm, Tabs, TextButton, TextLink } from '../ui'
import { VoiceNote } from './VoiceNote'
import { services, type Request, type RequestList } from './office'

function AddRequest({ onSaved, onCancel }: { onSaved: () => void; onCancel: () => void }) {
  const { t, label } = useStaff()
  const { send, busy, failure } = useSend()

  async function add({ channel, phone, name, village, machine, wanted_date, note, is_group }: Record<string, string>) {
    const optional = Object.fromEntries(Object.entries({ name, village, machine, wanted_date, note }).filter(([, value]) => value))
    if (await send('/requests', { channel, phone: parsePhone(phone) ?? phone, is_group: is_group === 'yes', ...optional })) onSaved()
  }

  return (
    <Panel>
      <PanelTitle>{t('Add request', 'अनुरोध जोड़ें')}</PanelTitle>
      <StaffForm submit={t('Save request', 'अनुरोध सहेजें')} busy={busy} onSubmit={add} onCancel={onCancel}>
        <Input name="channel" label={t('How they contacted us', 'कैसे संपर्क किया')} options={['call', 'missed_call', 'whatsapp'].map((value) => ({ value, label: label(value) }))} />
        <Input name="phone" label={t('Phone', 'फ़ोन')} type="tel" hint={t('For a missed call the number is enough.', 'मिस्ड कॉल के लिए नंबर काफ़ी है।')} />
        <Input name="name" label={t('Name', 'नाम')} maxLength={100} optional />
        <Input name="village" label={t('Village', 'गाँव')} maxLength={100} optional />
        <Input name="machine" label={t('What they need', 'क्या चाहिए')} optional options={[{ value: '', label: t('Not known yet', 'अभी पता नहीं') }, ...[...services, 'tool'].map((value) => ({ value, label: label(value) }))]} />
        <Input name="wanted_date" type="date" label={t('Date wanted', 'कब चाहिए')} min={todayInIndia()} optional />
        <Input name="is_group" label={t('For', 'किसके लिए')} options={[{ value: 'no', label: t('One farmer', 'एक किसान') }, { value: 'yes', label: t('A group of families', 'कई परिवार') }]} />
        <Input name="note" label={t('Note', 'नोट')} maxLength={500} optional />
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}

function RequestDetails({ request, onChanged }: { request: Request; onChanged: () => void }) {
  const { t, label } = useStaff()
  const { when, date } = useDates()
  const { send, busy, failure } = useSend()
  const [closing, setClosing] = useState(false)
  const isOpen = request.status === 'new' || request.status === 'callback'
  const link = `request=${request.id}`

  async function change(action: string, body: unknown = {}) {
    if (await send(`/requests/${request.id}/${action}`, body)) setClosing(false)
    onChanged()
  }

  return (
    <Panel index={2}>
      <PanelTitle>
        RQ-{request.id} · {request.name ?? request.farmer?.name ?? request.phone}
      </PanelTitle>
      <Facts
        items={[
          [t('Received', 'कब आया'), `${when(request.received_at)} · ${label(request.channel)}`],
          [t('Phone', 'फ़ोन'), <a key="phone" href={`tel:+91${request.phone}`} className="font-semibold text-accent underline underline-offset-4">{request.phone}</a>],
          [
            t('Saved farmer', 'सहेजा किसान'),
            request.farmer ? <TextLink key="farmer" to={managerPath(`farmers/${request.farmer.id}`)}>{`${request.farmer.name}, ${request.farmer.village}`}</TextLink> : t('New number', 'नया नंबर'),
          ],
          ...(request.village ? [[t('Village', 'गाँव'), [request.village, request.district].filter(Boolean).join(', ')] as [string, string]] : []),
          [t('Need', 'ज़रूरत'), request.machine ? label(request.machine) : t('Not known yet', 'अभी पता नहीं')],
          ...(request.input_area && request.unit ? [[t('Field', 'खेत'), `${label(request.crop!)}, ${request.input_area} ${label(request.unit)}`] as [string, string]] : []),
          ...(request.wanted_date ? [[t('Date wanted', 'कब चाहिए'), date(request.wanted_date)] as [string, string]] : []),
          ...(request.is_group ? [[t('For', 'किसके लिए'), t('A group of families', 'कई परिवार')] as [string, string]] : []),
          ...(request.close_reason ? [[t('Closed because', 'बंद करने का कारण'), request.close_reason] as [string, string]] : []),
        ]}
      />
      {request.note && <p className="mt-3 rounded-lg bg-white px-3 py-2 text-sm">“{request.note}”</p>}
      <VoiceNote key={String(request.has_voice)} request={request} onSaved={onChanged} />
      {request.booking_ids.map((id) => (
        <span key={id} className="mr-4">
          <TextLink to={managerPath(`bookings/${id}`)}>BK-{id}</TextLink>
        </span>
      ))}
      {request.group && <TextLink to={managerPath(`groups?id=${request.group.id}`)}>{request.group.name}</TextLink>}
      {isOpen && (
        <>
          <p className="my-4 rounded-lg bg-amber/50 px-3 py-2 text-sm">
            {t('The queue follows the time a request came in. Asking to go first does not change it.', 'कतार अनुरोध के समय से चलती है। पहले माँगने से नंबर नहीं बदलता।')}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {request.machine === 'tool' ? (
              <PillLink href={managerPath(`tools/give?${link}`)}>{t('Give out tool', 'औज़ार दें')}</PillLink>
            ) : request.is_group ? (
              <PillLink href={managerPath(`groups?${link}`)}>{t('Make group', 'समूह बनाएँ')}</PillLink>
            ) : (
              <PillLink href={managerPath(`bookings/new?${link}`)}>{t('Make booking', 'बुकिंग करें')}</PillLink>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 text-sm">
            {request.status === 'new' && <TextButton onClick={() => change('callback')}>{t('Called, no answer', 'कॉल किया, जवाब नहीं')}</TextButton>}
            <TextButton onClick={() => setClosing(true)}>{t('Close request', 'अनुरोध बंद करें')}</TextButton>
          </div>
          {closing && (
            <div className="mt-3">
              <StaffForm submit={t('Close request', 'अनुरोध बंद करें')} look="danger" busy={busy} onCancel={() => setClosing(false)} onSubmit={({ reason }) => change('close', { reason })}>
                <Input name="reason" label={t('Reason', 'कारण')} maxLength={500} />
              </StaffForm>
            </div>
          )}
          <Problem error={failure} />
        </>
      )}
    </Panel>
  )
}

export function RequestsPage() {
  const { t, label } = useStaff()
  const { when } = useDates()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<keyof RequestList['counts']>('open')
  const [adding, setAdding] = useState(false)
  const { data, error, reload } = useLoad<RequestList>(`/requests?status=${tab}&limit=100`)
  const rows = data?.items ?? []
  const selected = rows.find((request) => request.id === Number(params.get('id'))) ?? rows[0]
  const need = (request: Request) => [request.machine && label(request.machine), request.is_group && t('group', 'समूह'), request.note].filter(Boolean).join(' · ') || t('Call back to ask', 'पूछने के लिए कॉल करें')

  return (
    <>
      <PageHead
        title={t('Requests', 'अनुरोध')}
        body={t('Calls, missed calls, WhatsApp and the website in one inbox. A request stays here until it is booked or closed.', 'कॉल, मिस्ड कॉल, WhatsApp और वेबसाइट एक जगह। बुक या बंद होने तक अनुरोध यहीं रहता है।')}
      >
        {!adding && <Button onClick={() => setAdding(true)}>{t('Add request', 'अनुरोध जोड़ें')}</Button>}
      </PageHead>
      {adding && (
        <AddRequest
          onCancel={() => setAdding(false)}
          onSaved={() => {
            setAdding(false)
            setTab('open')
            reload()
          }}
        />
      )}
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'open', label: t('Open', 'खुले'), count: data?.counts.open },
          { value: 'converted', label: t('Booked', 'बुक हुए'), count: data?.counts.converted },
          { value: 'closed', label: t('Closed', 'बंद'), count: data?.counts.closed },
        ]}
      />
      {!data ? (
        <Waiting error={error} reload={reload} />
      ) : rows.length === 0 ? (
        <Panel>{t('No requests here.', 'यहाँ कोई अनुरोध नहीं है।')}</Panel>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[1fr_22rem]">
          <Panel key={tab} index={1}>
            <DataTable
              rows={rows}
              rowKey={(request) => request.id}
              highlight={(request) => request === selected}
              columns={[
                { label: t('No.', 'नंबर'), value: (request) => `RQ-${request.id}` },
                { label: t('Received', 'कब आया'), value: (request) => when(request.received_at) },
                { label: t('Channel', 'माध्यम'), value: (request) => label(request.channel) },
                {
                  label: t('Who and what', 'कौन और क्या'),
                  value: (request) => request.name ?? request.phone,
                  show: (request) => (
                    <>
                      <span className="block font-semibold">{request.name ?? request.farmer?.name ?? request.phone}</span>
                      {need(request)}
                    </>
                  ),
                  wrap: true,
                },
                { label: t('Status', 'स्थिति'), value: (request) => named(request.status), look: 'status' },
              ]}
              actions={(request) => <TextButton onClick={() => setParams({ id: String(request.id) }, { preventScrollReset: true })}>{t('Open', 'खोलें')}</TextButton>}
            />
          </Panel>
          {selected && <RequestDetails key={selected.id} request={selected} onChanged={reload} />}
        </div>
      )}
    </>
  )
}
