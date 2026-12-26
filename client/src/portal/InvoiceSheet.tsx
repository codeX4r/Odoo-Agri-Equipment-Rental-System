import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { easeOut, panelStagger, paperIn, rowIn, stampIn } from '../motion'
import { formatMoney } from '../rates'
import { BillLines } from './BillLines'
import { named, useDates } from './live'
import type { Invoice } from './manager/office'
import { meterText } from './operator/work'
import { RollingMoney } from './RollingMoney'
import { useStaff } from './staff'
import { Facts, Status } from './ui'

/** White paper that feeds out of a slot, like a bill from a printer. */
export function Paper({ children, index = 0 }: { children: ReactNode; index?: number }) {
  return (
    <section className="min-w-0 print:break-inside-avoid">
      <div aria-hidden className="relative z-10 h-3 rounded-full bg-ink print:hidden" />
      <div className="overflow-hidden px-2 sm:px-4 print:overflow-visible print:p-0">
        <motion.div variants={paperIn} custom={index * panelStagger} initial="hidden" animate="shown">
          <div className="border-x border-ink/15 bg-white p-5 sm:p-8 print:border-0 print:p-0">{children}</div>
          <div aria-hidden className="torn-edge print:hidden" />
        </motion.div>
      </div>
    </section>
  )
}

type HeadProps = { title: string; note: string; status?: ReactNode; farmer: Invoice['farmer'] }

export function PaperHead({ title, note, status, farmer }: HeadProps) {
  const { t } = useStaff()

  return (
    <motion.header variants={rowIn} className="mb-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink pb-5">
        <div>
          <p className="text-xl font-semibold tracking-tight">Dharti Agri Rentals</p>
          <p className="text-sm text-muted">{t('Farm machines on hire, near Indore', 'किराए पर खेती की मशीनें, इंदौर के पास')}</p>
        </div>
        <div className="sm:text-end">
          <h2 className="text-xl font-semibold">{title}</h2>
          <p className="text-sm text-muted">{note}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4 text-sm">
        <div>
          <p className="text-muted">{t('Bill to', 'किसके नाम')}</p>
          <p className="text-base font-semibold">{farmer.name}</p>
          <p>
            {farmer.village} · {farmer.phone}
          </p>
        </div>
        {status}
      </div>
    </motion.header>
  )
}

export function PaperTotal({ label, amount }: { label: string; amount: string }) {
  return (
    <motion.p variants={rowIn} className="flex flex-wrap items-center justify-between gap-x-4 rounded-lg bg-sand px-4 py-3 font-semibold">
      <span>{label}</span>
      <span className="text-3xl tracking-tight">
        <RollingMoney amount={amount} />
      </span>
    </motion.p>
  )
}

function PaidBar({ invoice }: { invoice: Invoice }) {
  const { t } = useStaff()
  const share = Number(invoice.total) > 0 ? Number(invoice.paid) / Number(invoice.total) : 1

  return (
    <div className="text-sm">
      <p className="mb-2 flex justify-between gap-4">
        <span className="text-muted">{t('Paid so far', 'अब तक मिले')}</span>
        <strong>
          <RollingMoney amount={invoice.paid} />
        </strong>
      </p>
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-sand">
        <motion.div className="h-full origin-left bg-leaf" initial={{ scaleX: 0 }} animate={{ scaleX: share }} transition={{ duration: 0.8, delay: 0.4, ease: easeOut }} />
      </div>
    </div>
  )
}

function Stamp({ invoice }: { invoice: Invoice }) {
  const { t } = useStaff()
  const { date } = useDates()
  const lastPayment = invoice.payments.at(-1)
  const isPaid = invoice.status === 'paid'

  return (
    <motion.p variants={stampIn} initial="hidden" animate="shown" className={`mx-auto w-fit border-4 border-double px-5 py-2 text-center font-semibold ${isPaid ? 'border-leaf text-leaf' : 'border-error text-error'}`}>
      <span className="block text-3xl leading-tight">{isPaid ? t('PAID', 'चुकता') : t('CANCELLED', 'रद्द')}</span>
      {isPaid && lastPayment && <span className="text-xs">{date(lastPayment.received_at)}</span>}
    </motion.p>
  )
}

/** One bill on paper. Staff also see who took each payment and the readings behind the amount. */
export function InvoiceSheet({ invoice, index, forStaff = false }: { invoice: Invoice; index?: number; forStaff?: boolean }) {
  const { t, label } = useStaff()
  const { date } = useDates()
  const isCancelled = invoice.status === 'cancelled'
  const isOpen = invoice.status === 'unpaid' || invoice.status === 'partial'

  return (
    <Paper index={index}>
      <PaperHead title={`INV-${invoice.id}`} note={date(invoice.created_at)} farmer={invoice.farmer} status={<Status value={named(invoice.status)} />} />
      {invoice.old_due && (
        <p className="mb-3 font-semibold">
          {t('Balance from the old khata', 'पुराने खाते का बकाया')}
          {forStaff && invoice.note && `: ${invoice.note}`}
        </p>
      )}
      <BillLines invoice={invoice} />
      <div className="mt-6 grid items-center gap-6 sm:grid-cols-[1fr_1.4fr] print:break-inside-avoid">
        <div className="grid gap-6 max-sm:order-last">
          {!isCancelled && <PaidBar invoice={invoice} />}
          {!isOpen && <Stamp invoice={invoice} />}
        </div>
        <div>
          <Facts
            items={[
              ['GST', t('Exempt', 'छूट')],
              [t('Total', 'कुल'), formatMoney(invoice.total)],
              ...invoice.payments.map((payment, place): [string, string] => [
                `${place + 1}. ${date(payment.received_at)}, ${label(payment.method)}${forStaff ? ` ${payment.reference ?? ''} (${payment.received_by})` : ''}`,
                `−\u00a0${formatMoney(payment.amount)}`,
              ]),
              ...(invoice.promised_on && isOpen ? [[t('Promised to pay on', 'देने का वादा'), date(invoice.promised_on)] as [string, string]] : []),
            ]}
          />
          {!isCancelled && <PaperTotal label={t('Left to pay', 'देना बाकी')} amount={invoice.balance} />}
        </div>
      </div>
      {forStaff && invoice.lines.length > 0 && (
        <ul className="mt-6 border-t border-ink/30 pt-4 text-xs text-muted">
          {invoice.lines.map((line) => (
            <li key={line.job_id}>
              J-{line.job_id}: {t('meter', 'मीटर')} {meterText(line, label('hours'))}, {t('hours lost', 'खोया समय')} {Number(line.idle_hours)}, {line.acres} {t('acres', 'एकड़')}
            </li>
          ))}
        </ul>
      )}
    </Paper>
  )
}
