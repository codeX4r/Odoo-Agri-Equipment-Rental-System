import { motion } from 'motion/react'
import { useState } from 'react'
import { rowIn } from '../../motion'
import type { Message, MessageKind } from '../data'
import { messageText } from '../messages'
import { farmerOf, queueOf } from '../rules'
import { useStaff } from '../staff'
import { Button, DataTable, FarmerMessage, PageHead, Panel, PanelTitle, Tabs, TextButton } from '../ui'

/** One example record for each kind of message, except the queue, which changes. */
const examples: { kind: MessageKind; farmer_id: number; ref: string }[] = [
  { kind: 'confirmed', farmer_id: 1, ref: 'BK-42' },
  { kind: 'rain', farmer_id: 6, ref: 'BK-48' },
  { kind: 'breakdown', farmer_id: 5, ref: 'BK-52' },
  { kind: 'bill', farmer_id: 1, ref: 'INV-71' },
  { kind: 'reminder', farmer_id: 2, ref: 'INV-66' },
  { kind: 'tool', farmer_id: 12, ref: 'BS-05' },
  { kind: 'straw', farmer_id: 6, ref: '' },
]

export function MessagesPage() {
  const { data, save, t, label } = useStaff()
  const [tab, setTab] = useState<'waiting' | 'sent' | 'templates'>('waiting')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const waiting = data.messages.filter((message) => !message.sent)
  const sent = data.messages.filter((message) => message.sent)
  const rows = tab === 'sent' ? sent : waiting
  const selected = rows.find((message) => message.id === selectedId) ?? rows[0]
  const [next] = queueOf(data)
  const templates = next ? [...examples, { kind: 'queue' as const, farmer_id: next.farmer_id, ref: `BK-${next.id}` }] : examples
  const about = (kind: MessageKind) => (kind === 'tool' ? t('Tool due', 'औज़ार लौटाना') : label(kind))

  function markSent(message: Message) {
    const messages = data.messages.map((item) => (item === message ? { ...item, sent: true } : item))
    save({ ...data, messages }, ['Told the farmer', 'किसान को बताया'], message.ref, farmerOf(data, message.farmer_id).name)
  }

  return (
    <>
      <PageHead title={t('Messages', 'संदेश')} body={t('Simple Hindi messages, ready to share by hand', 'सरल हिन्दी संदेश, हाथ से भेजने के लिए तैयार')} />
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'waiting', label: t('To share', 'भेजने हैं'), count: waiting.length },
          { value: 'sent', label: t('Shared', 'भेजे गए'), count: sent.length },
          { value: 'templates', label: t('Templates', 'नमूने') },
        ]}
      />
      {tab === 'templates' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {templates.map((template, index) => (
            <Panel key={template.kind} index={index}>
              <PanelTitle>{about(template.kind)}</PanelTitle>
              <motion.p variants={rowIn} lang="hi" className="text-sm leading-relaxed whitespace-pre-line">
                {messageText(data, template)}
              </motion.p>
            </Panel>
          ))}
        </div>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[1fr_24rem]">
          <Panel key={tab} index={1}>
            <DataTable
              rows={rows}
              rowKey={(message) => message.id}
              highlight={(message) => message === selected}
              columns={[
                { label: t('Farmer', 'किसान'), value: (message) => farmerOf(data, message.farmer_id).name },
                { label: t('About', 'विषय'), value: (message) => about(message.kind) },
                { label: t('Reference', 'संदर्भ'), value: (message) => message.ref },
                { label: t('Status', 'स्थिति'), value: (message) => (message.sent ? 'Sent' : 'Not sent'), look: 'status' },
              ]}
              actions={(message) => <TextButton onClick={() => setSelectedId(message.id)}>{t('Open', 'खोलें')}</TextButton>}
            />
          </Panel>
          {selected && (
            <Panel key={selected.id} index={2}>
              <PanelTitle>{farmerOf(data, selected.farmer_id).name}</PanelTitle>
              <FarmerMessage text={messageText(data, selected)} />
              {!selected.sent && (
                <div className="mt-3">
                  <Button look="plain" onClick={() => markSent(selected)}>
                    {t('Mark as shared', 'भेज दिया')}
                  </Button>
                </div>
              )}
            </Panel>
          )}
        </div>
      )}
    </>
  )
}
