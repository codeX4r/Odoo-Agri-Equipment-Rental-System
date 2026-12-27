import { useState } from 'react'
import { formatMoney } from '../../rates'
import { useSend } from '../live'
import { Problem } from '../liveUi'
import { AmountInput } from '../PaymentFields'
import { useStaff } from '../staff'
import { Button, Chip, Panel, PanelTitle, StaffForm } from '../ui'
import { payWithRazorpay, type Proof } from './razorpay'

type Order = { order_id: string; amount: string; razorpay_key: string | null }

/** Pays all or a part of one bill, in test mode. With a Razorpay key its page opens, otherwise our own test page. Staff open it for a farmer without an account. */
export function PayOnline<Bill extends { id: number; balance: string }>({
  bill,
  isOpen,
  path = '/me/payments',
  defaultOpen = false,
  onPaid,
}: {
  bill: Bill
  isOpen: boolean // something is left to pay
  path?: '/me/payments' | '/online-payments'
  defaultOpen?: boolean
  onPaid: (updated: Bill) => void
}) {
  const { t } = useStaff()
  const forStaff = path === '/online-payments'
  const { send, busy, failure } = useSend()
  const [step, setStep] = useState<'closed' | 'amount' | 'test' | 'confirm'>(defaultOpen && isOpen ? 'amount' : 'closed')
  const [order, setOrder] = useState<Order>()
  const [proof, setProof] = useState<Proof>()
  const [message, setMessage] = useState('')
  const name = `INV-${bill.id}`

  async function confirm(made: Order, paid?: Proof) {
    const updated = await send<Bill>(`${path}/${made.order_id}/confirm`, paid ?? {})
    if (!updated) return
    setMessage('')
    setStep('closed')
    onPaid(updated)
  }
  function stop() {
    setMessage(t('Nothing was paid.', 'कोई भुगतान नहीं हुआ।'))
    setStep('closed')
  }
  async function start(amount: string) {
    const made = await send<Order>(path, { invoice_id: bill.id, amount })
    if (!made) return
    setOrder(made)
    if (!made.razorpay_key) return setStep('test')
    const paid = await payWithRazorpay(made.razorpay_key, made.order_id, name)
    if (paid === undefined) return setMessage(t('The payment page did not open. Check your internet and try again.', 'भुगतान का पेज नहीं खुला। इंटरनेट देखकर फिर कोशिश करें।'))
    if (paid === null) return stop()
    setProof(paid)
    setStep('confirm') // shown when the answer is lost, so the payment can be checked again
    await confirm(made, paid)
  }

  if (!isOpen && !message) return null
  return (
    <Panel className="bg-white p-4 sm:p-5 print:hidden">
      {message && (
        <p role="status" className={`font-semibold ${isOpen ? 'mb-3' : ''}`}>
          {message}
        </p>
      )}
      {isOpen && step === 'closed' && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p>
            <span className="block text-sm text-muted">
              {name} · {t('Left to pay', 'देना बाकी')}
            </span>
            <strong className="text-2xl font-semibold tabular-nums">{formatMoney(bill.balance)}</strong>
          </p>
          <Button
            onClick={() => {
              setMessage('')
              setStep('amount')
            }}
          >
            {forStaff ? t('Pay online', 'ऑनलाइन भुगतान') : t('Pay now', 'अभी भुगतान करें')}
          </Button>
        </div>
      )}
      {step === 'amount' && (
        <>
          <PanelTitle action={<Chip color="bg-orange">{t('Test mode, no real money', 'टेस्ट मोड, असली पैसा नहीं')}</Chip>}>{t(`Pay ${name}`, `${name} का भुगतान`)}</PanelTitle>
          <StaffForm submit={t('Go to payment', 'भुगतान पर जाएँ')} busy={busy} onSubmit={({ amount }) => start(amount)} onCancel={() => setStep('closed')}>
            <AmountInput label={forStaff ? t('How much does the farmer pay online?', 'किसान ऑनलाइन कितना दे रहे हैं?') : t('How much do you want to pay?', 'कितना देना है?')} owed={bill.balance} min={Math.min(1, Number(bill.balance))} />
          </StaffForm>
        </>
      )}
      {step === 'test' && order && (
        <div className="mx-auto max-w-sm rounded-card border border-ink/25 bg-cream p-5 text-center">
          <Chip color="bg-orange">{t('Test mode, no real money', 'टेस्ट मोड, असली पैसा नहीं')}</Chip>
          <p className="mt-4 text-sm text-muted">{name}</p>
          <p className="text-3xl font-semibold tabular-nums">{formatMoney(order.amount)}</p>
          <p className="mt-2 text-sm">{t('This page takes the place of the bank. Choose what should happen.', 'यह पेज बैंक की जगह है। चुनें कि क्या होना चाहिए।')}</p>
          <div className="mt-5 grid gap-3">
            <Button disabled={busy} onClick={() => confirm(order)}>
              {t('Payment works', 'भुगतान हो जाए')}
            </Button>
            <Button look="plain" disabled={busy} onClick={stop}>
              {t('Payment fails', 'भुगतान न हो')}
            </Button>
          </div>
        </div>
      )}
      {step === 'confirm' && order && (
        <Button disabled={busy} onClick={() => confirm(order, proof)}>
          {t('Check the payment again', 'भुगतान फिर जाँचें')}
        </Button>
      )}
      <div className="mt-4 empty:hidden">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}
