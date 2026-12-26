import { motion } from 'motion/react'
import { useState } from 'react'
import { api } from '../../api'
import { barIn, stagger } from '../../motion'
import { formatMoney } from '../../rates'
import { BillArt, ChartArt, PayArt, SackArt } from '../art'
import { named, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import type { Page } from '../operator/work'
import { RollingMoney } from '../RollingMoney'
import { managerPath, plural, useStaff } from '../staff'
import { Button, DataTable, Figures, PageHead, Panel, SearchBox, Tabs, TextLink } from '../ui'
import { CashPanel } from './CashPanel'
import { workOn, type Invoice, type Summary } from './office'

/** The amount, over a line that shows how much of the bill is paid. */
function Owes({ invoice }: { invoice: Invoice }) {
  return (
    <span className="inline-block min-w-20">
      {formatMoney(invoice.balance)}
      <span aria-hidden className="mt-1 block h-1 bg-sand">
        <motion.span variants={barIn} className="block h-full origin-left bg-leaf" style={{ width: `${(Number(invoice.paid) / Number(invoice.total)) * 100}%` }} />
      </span>
    </span>
  )
}

function InvoiceList({ query }: { query: string }) {
  const { t, label } = useStaff()
  const { date } = useDates()
  const [pages, setPages] = useState(1)
  const { data, error, reload } = useLoad(`invoices ${pages} ${query}`, async () => {
    const items: Invoice[] = []
    let next: number | null = null
    for (let page = 0; page < pages; page++) {
      const answer: Page<Invoice> = await api('GET', `/invoices?limit=50${query}${next ? `&cursor=${next}` : ''}`)
      items.push(...answer.items)
      next = answer.next_cursor
      if (!next) break
    }
    return { items, next }
  })
  if (!data) return <Waiting error={error} reload={reload} />
  if (data.items.length === 0) return <p className="py-4 text-sm">{t('No bills here.', 'यहाँ कोई बिल नहीं है।')}</p>

  return (
    <motion.div variants={stagger(0.02)} initial="hidden" animate="shown">
      <DataTable
        rows={data.items}
        rowKey={(invoice) => invoice.id}
        columns={[
          { label: t('Bill', 'बिल'), value: (invoice) => `INV-${invoice.id}` },
          { label: t('Farmer', 'किसान'), value: (invoice) => invoice.farmer.name },
          { label: t('Village', 'गाँव'), value: (invoice) => invoice.farmer.village },
          { label: t('Date', 'तारीख़'), value: (invoice) => date(invoice.created_at) },
          { label: t('Work', 'काम'), value: (invoice) => workOn(invoice, label), wrap: true },
          { label: t('Total', 'कुल'), value: (invoice) => formatMoney(invoice.total), right: true },
          { label: t('Owes', 'बाकी'), value: (invoice) => formatMoney(invoice.balance), show: (invoice) => <Owes invoice={invoice} />, right: true },
          { label: t('Status', 'स्थिति'), value: (invoice) => named(invoice.status), look: 'status' },
          { label: t('Promise', 'वादा'), value: (invoice) => (invoice.promised_on && Number(invoice.balance) > 0 ? date(invoice.promised_on) : '-') },
          { label: t('Reminded', 'याद दिलाया'), value: (invoice) => (invoice.reminded_at ? date(invoice.reminded_at) : '-') },
        ]}
        actions={(invoice) => <TextLink to={managerPath(`invoices/${invoice.id}`)}>{t('View', 'देखें')}</TextLink>}
      />
      {data.next && (
        <Button look="plain" onClick={() => setPages(pages + 1)}>
          {t('Show more', 'और दिखाएँ')}
        </Button>
      )}
    </motion.div>
  )
}

export function InvoicesPage() {
  const { t } = useStaff()
  const summary = useLoad<Summary>('/invoices/summary')
  const [status, setStatus] = useState<'open' | 'paid' | 'cancelled' | 'all'>('open')
  const [search, setSearch] = useState('')
  const query = `${status === 'all' ? '' : `&status=${status}`}${search && `&search=${encodeURIComponent(search)}`}`
  const totals = summary.data

  return (
    <>
      <PageHead title={t('Invoices', 'बिल')} body={t('Farm machine hire is GST-exempt', 'खेती की मशीन के किराए पर GST नहीं लगता')} />
      {totals ? (
        <Figures
          items={[
            { label: t('Billed today', 'आज के बिल'), value: <RollingMoney amount={totals.billed_today} />, art: <BillArt />, note: t(plural(totals.bills_today, 'bill'), `${totals.bills_today} बिल`) },
            { label: t('Received today', 'आज मिले'), value: <RollingMoney amount={totals.received_today} />, art: <PayArt />, note: t('cash and UPI', 'नकद और UPI') },
            { label: t('Billed in 7 days', '7 दिन के बिल'), value: <RollingMoney amount={totals.billed_week} />, art: <ChartArt />, note: t(plural(totals.bills_week, 'bill'), `${totals.bills_week} बिल`) },
            { label: t('Total owed', 'कुल बाकी'), value: <RollingMoney amount={totals.owed} />, art: <SackArt />, note: t(plural(totals.open_bills, 'open bill'), `${totals.open_bills} खुले बिल`), color: totals.open_bills ? 'bg-peach' : undefined },
          ]}
        />
      ) : (
        <Waiting error={summary.error} reload={summary.reload} />
      )}
      <CashPanel />
      <Tabs
        value={status}
        onChange={setStatus}
        options={[
          { value: 'open', label: t('Not paid yet', 'बाकी') },
          { value: 'paid', label: t('Paid', 'चुकता') },
          { value: 'cancelled', label: t('Cancelled', 'रद्द') },
          { value: 'all', label: t('All', 'सभी') },
        ]}
      />
      <Panel index={2}>
        <SearchBox label={t('Search farmer, village or bill', 'किसान, गाँव या बिल खोजें')} onSearch={setSearch} />
        <InvoiceList key={query} query={query} />
      </Panel>
    </>
  )
}
