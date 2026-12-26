import { motion } from 'motion/react'
import { stampIn } from '../motion'
import { formatMoney } from '../rates'
import { Paper, PaperHead, PaperTotal } from './InvoiceSheet'
import { useDates } from './live'
import { workOn, type Invoice } from './manager/office'
import { useStaff } from './staff'
import { Button, Chip, Facts, Status } from './ui'

/** Receipt for one payment (full or partial), showing what was paid and what remains on the bill. */
export function PaymentReceipt({
  invoice,
  paymentId,
  onPrint,
  onClose,
}: {
  invoice: Invoice
  paymentId: number
  onPrint: () => void
  onClose?: () => void
}) {
  const { t, label } = useStaff()
  const { when } = useDates()
  const index = invoice.payments.findIndex((p) => p.id === paymentId)
  if (index === -1) return null

  const payment = invoice.payments[index]
  // Work out totals as of this payment, so older partial receipts stay accurate too.
  const paidSoFar = invoice.payments.slice(0, index + 1).reduce((sum, p) => sum + Number(p.amount), 0)
  const remaining = Math.max(0, Math.round((Number(invoice.total) - paidSoFar) * 100) / 100)
  const isFull = remaining === 0
  const isTest = payment.method === 'online' && payment.reference?.startsWith('TEST-')
  const work = workOn(invoice, label)

  return (
    <div className="space-y-3">
      <Paper>
        <PaperHead
          title={`${t('Payment receipt', 'भुगतान रसीद')} · RCP-${payment.id}`}
          note={when(payment.received_at)}
          farmer={invoice.farmer}
          status={
            <div className="flex flex-wrap items-center gap-2">
              {isTest && <Chip color="bg-orange">{t('Test mode, no real money', 'टेस्ट मोड, असली पैसा नहीं')}</Chip>}
              <Status value={isFull ? 'Paid' : 'Partial'} />
            </div>
          }
        />
        <div className="grid items-center gap-6 sm:grid-cols-[1.4fr_1fr] print:break-inside-avoid">
          <div>
            <Facts
              items={[
                [t('Bill', 'बिल'), `INV-${invoice.id}`],
                ...(work ? ([[t('Work', 'काम'), work]] as [string, string][]) : []),
                [t('Method', 'तरीका'), label(payment.method)],
                ...(payment.reference ? ([[t('Reference', 'नंबर'), payment.reference]] as [string, string][]) : []),
                [t('Amount paid', 'दी गई रकम'), <strong key="paid" className="text-lg">{formatMoney(payment.amount)}</strong>],
                [t('Bill total', 'बिल की कुल रकम'), formatMoney(invoice.total)],
                [t('Paid so far', 'अब तक मिले'), formatMoney(paidSoFar.toFixed(2))],
              ]}
            />
            <PaperTotal label={isFull ? t('Remaining amount', 'बाकी रकम') : t('Remaining to pay', 'देना बाकी')} amount={remaining.toFixed(2)} />
          </div>
          {isFull ? (
            <motion.p variants={stampIn} initial="hidden" animate="shown" className="mx-auto w-fit border-4 border-double border-leaf px-5 py-2 text-center font-semibold text-leaf">
              <span className="block text-3xl leading-tight">{t('PAID', 'चुकता')}</span>
              <span className="text-xs">{when(payment.received_at)}</span>
            </motion.p>
          ) : (
            <p className="rounded-lg border border-ink/20 bg-cream px-4 py-3 text-center text-sm">
              {t(`Receipt for ${formatMoney(payment.amount)}. ${formatMoney(remaining.toFixed(2))} is still left to pay.`, `${formatMoney(payment.amount)} की रसीद। अभी ${formatMoney(remaining.toFixed(2))} देना बाकी है।`)}
            </p>
          )}
        </div>
      </Paper>
      <div className="flex flex-wrap justify-end gap-3 print:hidden">
        {onClose && (
          <Button look="plain" onClick={onClose}>
            {t('Close', 'बंद करें')}
          </Button>
        )}
        <Button look="plain" onClick={onPrint}>
          {t('Print receipt', 'रसीद प्रिंट करें')}: RCP-{payment.id}
        </Button>
      </div>
    </div>
  )
}
