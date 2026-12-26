import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { PillLink } from '../../components/PillLink'
import { nextId } from '../actions'
import { nowText, type Data, type Request } from '../data'
import { farmerByPhone, isOpen } from '../rules'
import { managerPath, useStaff } from '../staff'
import { Button, DataTable, Facts, Input, PageHead, Panel, PanelTitle, StaffForm, Tabs, TextButton, TextLink } from '../ui'

const updateRequest = (data: Data, id: number, change: Partial<Request>): Data => ({
  ...data,
  requests: data.requests.map((request) => (request.id === id ? { ...request, ...change } : request)),
})

function AddRequest({ onDone }: { onDone: () => void }) {
  const { data, save, t, label } = useStaff()

  function add({ channel, phone, who, need }: Record<string, string>) {
    const request = { id: nextId(data.requests), channel, phone, who: who || 'Unknown number', need, received_at: nowText, status: 'New' }
    save({ ...data, requests: [request, ...data.requests] }, ['Added request', 'अनुरोध जोड़ा'], `RQ-${request.id}`, need)
    onDone()
  }

  return (
    <Panel>
      <PanelTitle>{t('Add request', 'अनुरोध जोड़ें')}</PanelTitle>
      <StaffForm submit={t('Save request', 'अनुरोध सहेजें')} onSubmit={add} onCancel={onDone}>
        <Input name="channel" label={t('How they contacted us', 'कैसे संपर्क किया')} options={['call', 'whatsapp', 'missed_call'].map((value) => ({ value, label: label(value) }))} />
        <Input name="phone" label={t('Phone', 'फ़ोन')} type="tel" />
        <Input name="who" label={t('Name and village', 'नाम और गाँव')} optional />
        <Input name="need" label={t('What they need', 'क्या चाहिए')} />
      </StaffForm>
    </Panel>
  )
}

function RequestDetails({ request }: { request: Request }) {
  const { data, save, t, label, day } = useStaff()
  const [closing, setClosing] = useState(false)
  const farmer = farmerByPhone(data, request.phone)
  const ref = `RQ-${request.id}`

  return (
    <Panel index={2}>
      <PanelTitle>
        {ref} · {request.who}
      </PanelTitle>
      <Facts
        items={[
          [t('Received', 'कब आया'), `${day(request.received_at)} · ${label(request.channel)}`],
          [t('Phone', 'फ़ोन'), request.phone],
          [
            t('Saved farmer', 'सहेजा किसान'),
            farmer ? <TextLink to={managerPath(`farmers/${farmer.id}`)}>{farmer.name}</TextLink> : t('New number', 'नया नंबर'),
          ],
          [t('Need', 'ज़रूरत'), request.need],
          ...(request.reason ? [[t('Closed because', 'बंद करने का कारण'), request.reason] as [string, string]] : []),
        ]}
      />
      {isOpen(request) && (
        <>
          <p className="my-4 rounded-lg bg-amber/50 px-3 py-2 text-sm">
            {t('The queue follows the time a request came in. Asking to go first does not change it.', 'कतार अनुरोध के समय से चलती है। पहले माँगने से नंबर नहीं बदलता।')}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <PillLink href={managerPath(`bookings/new?request=${request.id}`)}>{t('Make booking', 'बुकिंग करें')}</PillLink>
            <PillLink href={managerPath(`tools/give?request=${request.id}`)} style="dashed">
              {t('Give out tool', 'औज़ार दें')}
            </PillLink>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 text-sm">
            <TextButton onClick={() => save(updateRequest(data, request.id, { status: 'Callback' }), ['Called, no answer', 'कॉल किया, जवाब नहीं'], ref)}>
              {t('Called, no answer', 'कॉल किया, जवाब नहीं')}
            </TextButton>
            <TextButton onClick={() => setClosing(true)}>{t('Close request', 'अनुरोध बंद करें')}</TextButton>
          </div>
          {closing && (
            <div className="mt-3">
              <StaffForm
                submit={t('Close request', 'अनुरोध बंद करें')}
                look="danger"
                onCancel={() => setClosing(false)}
                onSubmit={({ reason }) => save(updateRequest(data, request.id, { status: 'Closed', reason }), ['Closed request', 'अनुरोध बंद किया'], ref, `Reason: ${reason}`)}
              >
                <Input name="reason" label={t('Reason', 'कारण')} />
              </StaffForm>
            </div>
          )}
        </>
      )}
    </Panel>
  )
}

const tabs = {
  open: isOpen,
  converted: (request: Request) => request.status === 'Converted',
  closed: (request: Request) => request.status === 'Closed',
}

export function RequestsPage() {
  const { data, t, label, day } = useStaff()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<keyof typeof tabs>('open')
  const [adding, setAdding] = useState(false)
  const rows = data.requests.filter(tabs[tab])
  const selected = rows.find((request) => request.id === Number(params.get('id'))) ?? rows[0]
  const count = (name: keyof typeof tabs) => data.requests.filter(tabs[name]).length

  return (
    <>
      <PageHead
        title={t('Requests', 'अनुरोध')}
        body={t('Calls, missed calls and WhatsApp in one inbox. A request stays here until it is booked or closed.', 'कॉल, मिस्ड कॉल और WhatsApp एक जगह। बुक या बंद होने तक अनुरोध यहीं रहता है।')}
      >
        <Button onClick={() => setAdding(true)}>{t('Add request', 'अनुरोध जोड़ें')}</Button>
      </PageHead>
      {adding && <AddRequest onDone={() => setAdding(false)} />}
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'open', label: t('Open', 'खुले'), count: count('open') },
          { value: 'converted', label: t('Booked', 'बुक हुए'), count: count('converted') },
          { value: 'closed', label: t('Closed', 'बंद'), count: count('closed') },
        ]}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[1fr_22rem]">
        <Panel key={tab} index={1}>
          <DataTable
            rows={rows}
            rowKey={(request) => request.id}
            highlight={(request) => request === selected}
            columns={[
              { label: t('No.', 'नंबर'), value: (request) => `RQ-${request.id}` },
              { label: t('Received', 'कब आया'), value: (request) => day(request.received_at) },
              { label: t('Channel', 'माध्यम'), value: (request) => label(request.channel) },
              {
                label: t('Who and what', 'कौन और क्या'),
                value: (request) => request.who,
                show: (request) => (
                  <>
                    <span className="block font-semibold">{request.who}</span>
                    {request.need}
                  </>
                ),
                wrap: true,
              },
              { label: t('Status', 'स्थिति'), value: (request) => request.status, look: 'status' },
            ]}
            actions={(request) => <TextButton onClick={() => setParams({ id: String(request.id) }, { preventScrollReset: true })}>{t('Open', 'खोलें')}</TextButton>}
          />
        </Panel>
        {selected && <RequestDetails key={selected.id} request={selected} />}
      </div>
    </>
  )
}
