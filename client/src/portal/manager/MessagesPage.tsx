import { useState } from 'react'
import { bookingMessage, billMessage, breakdownMessage, cancelledMessage, rainMessage, reminderMessage } from '../farmerMessages'
import { useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Booking, Page } from '../operator/work'
import { managerPath, useStaff } from '../staff'
import { Button, DataTable, FarmerMessage, Note, PageHead, Panel, PanelTitle, Tabs, TextButton, TextLink } from '../ui'
import type { Invoice } from './office'

type Notice = {
  id: number
  kind: 'queued' | 'confirmed' | 'rain' | 'breakdown' | 'cancelled' | 'bill' | 'reminder'
  farmer: { id: number; name: string; phone: string }
  booking: Booking | null
  queue_place: number | null
  invoice: Invoice | null
  was_at: string | null
  created_at: string
  sent_at: string | null
  sent_by: string | null
}

function textOf({ kind, booking, queue_place, invoice, was_at }: Notice) {
  if (invoice) return kind === 'reminder' ? reminderMessage(invoice) : billMessage(invoice)
  if (kind === 'cancelled') return cancelledMessage(booking!, was_at)
  // The booking is back in the queue, so the message names the time that no longer holds.
  if (kind === 'rain' || kind === 'breakdown') return (kind === 'rain' ? rainMessage : breakdownMessage)({ ...booking!, start_at: was_at })
  return bookingMessage(booking!, queue_place)
}

export function MessagesPage() {
  const { t, label } = useStaff()
  const { when } = useDates()
  const [tab, setTab] = useState<'waiting' | 'sent'>('waiting')
  const [chosen, setChosen] = useState<number | null>(null)
  const { data, error, reload } = useLoad<Page<Notice> & { waiting: number }>(`/messages?status=${tab}&limit=100`)
  const { send, busy, failure } = useSend()
  const [prepared, setPrepared] = useState<number | null>(null)
  const rows = data?.items ?? []
  const selected = tab === 'waiting' ? (rows.find(({ id }) => id === chosen) ?? rows[0]) : undefined
  const kinds = { queued: 'queue', confirmed: 'confirmed', rain: 'rain', breakdown: 'breakdown', cancelled: 'Cancelled', bill: 'bill', reminder: 'reminder' }

  async function markSent() {
    await send(`/messages/${selected!.id}/sent`, {})
    setPrepared(null)
    reload()
  }
  async function remind() {
    const answer = await send<{ created: number }>('/messages/reminders', {})
    if (answer) setPrepared(answer.created)
    setTab('waiting')
    reload()
  }

  return (
    <>
      <PageHead title={t('Messages', 'संदेश')} body={t('What each farmer should be told now, in simple Hindi. Share it, then mark it.', 'हर किसान को अभी क्या बताना है, सरल हिन्दी में। भेजें, फिर निशान लगाएँ।')}>
        <Button look="plain" disabled={busy} onClick={remind}>
          {t('Prepare payment reminders', 'भुगतान की याद के संदेश बनाएँ')}
        </Button>
      </PageHead>
      <div role="status">
        {prepared !== null && (
          <Note>
            {prepared
              ? t(`${prepared} reminders are ready.`, `${prepared} संदेश तैयार हैं।`)
              : t('No new reminder is needed. Farmers reminded this week, or who promised a later day, are left out.', 'नए संदेश की ज़रूरत नहीं है। इस हफ़्ते याद दिलाए गए या आगे की तारीख़ देने वाले किसान छोड़ दिए गए हैं।')}
          </Note>
        )}
      </div>
      <Problem error={failure} />
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'waiting', label: t('To share', 'भेजने हैं'), count: data?.waiting },
          { value: 'sent', label: t('Shared', 'भेजे गए') },
        ]}
      />
      {!data ? (
        <Waiting error={error} reload={reload} />
      ) : rows.length === 0 ? (
        <Panel>{tab === 'waiting' ? t('Every farmer has been told.', 'हर किसान को बता दिया गया है।') : t('Nothing is shared yet.', 'अभी कुछ नहीं भेजा गया।')}</Panel>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[1fr_24rem]">
          <Panel key={tab} index={1}>
            <DataTable
              rows={rows}
              rowKey={(notice) => notice.id}
              highlight={(notice) => notice === selected}
              columns={[
                { label: t('Farmer', 'किसान'), value: (notice) => notice.farmer.name },
                { label: t('About', 'विषय'), value: (notice) => label(kinds[notice.kind]) },
                {
                  label: t('Reference', 'संदर्भ'),
                  value: (notice) => (notice.invoice ? `INV-${notice.invoice.id}` : `BK-${notice.booking!.id}`),
                  show: ({ invoice, booking }) => <TextLink to={managerPath(invoice ? `invoices/${invoice.id}` : `bookings/${booking!.id}`)}>{invoice ? `INV-${invoice.id}` : `BK-${booking!.id}`}</TextLink>,
                },
                tab === 'sent' ? { label: t('Shared', 'भेजा'), value: (notice) => `${when(notice.sent_at)}, ${notice.sent_by}` } : { label: t('Since', 'कब से'), value: (notice) => when(notice.created_at) },
              ]}
              actions={tab === 'waiting' ? (notice) => <TextButton onClick={() => setChosen(notice.id)}>{t('Open', 'खोलें')}</TextButton> : undefined}
            />
          </Panel>
          {selected && (
            <Panel key={selected.id} index={2}>
              <PanelTitle action={<a href={`tel:+91${selected.farmer.phone}`} className="font-semibold text-accent underline underline-offset-4">{selected.farmer.phone}</a>}>{selected.farmer.name}</PanelTitle>
              <FarmerMessage phone={selected.farmer.phone} text={textOf(selected)} />
              <div className="mt-4">
                <Button disabled={busy} onClick={markSent}>
                  {t('I shared it', 'मैंने भेज दिया')}
                </Button>
              </div>
            </Panel>
          )}
        </div>
      )}
    </>
  )
}
