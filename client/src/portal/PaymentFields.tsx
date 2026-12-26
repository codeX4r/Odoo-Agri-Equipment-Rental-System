import { Minus, Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { formatMoney } from '../rates'
import { RollingMoney } from './RollingMoney'
import { useStaff } from './staff'
import { Input, Tabs } from './ui'

const step = 100
const stepButton = 'grid w-12 shrink-0 cursor-pointer place-items-center transition-[background-color,scale] hover:bg-sand active:scale-90 disabled:cursor-not-allowed disabled:opacity-35'
const quickButton = 'min-h-11 cursor-pointer rounded-full border border-ink/30 bg-white px-4 text-xs font-semibold transition-colors hover:border-ink hover:bg-sand'

type AmountProps = { label: string; hint?: string; /** What is owed, such as "2700.00". */ owed: string; min?: number }

/** The buttons move to the next full hundred. While typing, the plain input shows instead of the rolling digits. */
export function AmountInput({ label, hint, owed, min = 0.01 }: AmountProps) {
  const { t } = useStaff()
  const id = useId()
  const [typed, setTyped] = useState(String(Number(owed)))
  const most = Number(owed)
  const amount = Number(typed)
  const isAllowed = amount >= min && amount <= most
  const set = (value: number) => setTyped(String(Math.min(value, most)))

  return (
    <div className="@md:col-span-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="mt-1.5 flex min-h-16 overflow-hidden rounded-lg border border-ink/60 bg-white focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-leaf">
        <button type="button" aria-label={t(`${formatMoney(String(step))} less`, `${formatMoney(String(step))} कम`)} disabled={amount <= step} onClick={() => set((Math.ceil(amount / step) - 1) * step)} className={stepButton}>
          <Minus aria-hidden className="size-5" />
        </button>
        <div className="relative min-w-0 flex-1 border-x border-ink/15">
          <input
            id={id}
            name="amount"
            type="number"
            required
            min={min}
            max={most}
            step={0.01}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            className="peer no-spinner size-full bg-transparent text-center text-3xl font-semibold text-transparent tabular-nums outline-none focus:text-ink"
          />
          <span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center text-3xl font-semibold peer-focus:opacity-0">
            {typed === '' ? '–' : <RollingMoney amount={typed} />}
          </span>
        </div>
        <button type="button" aria-label={t(`${formatMoney(String(step))} more`, `${formatMoney(String(step))} ज़्यादा`)} disabled={amount >= most} onClick={() => set((Math.floor(amount / step) + 1) * step)} className={stepButton}>
          <Plus aria-hidden className="size-5" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          {isAllowed ? (
            <>
              {t('Left after this', 'इसके बाद बाकी')}: <strong className="text-ink"><RollingMoney amount={(most - amount).toFixed(2)} /></strong>
            </>
          ) : amount < min ? (
            t(`Pay at least ${formatMoney(String(min))}`, `कम से कम ${formatMoney(String(min))} दें`)
          ) : (
            t(`Not more than ${formatMoney(owed)}`, `${formatMoney(owed)} से ज़्यादा नहीं`)
          )}
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={() => set(Math.ceil(most / 2))} className={quickButton}>
            {t('Half', 'आधा')}
          </button>
          <button type="button" onClick={() => set(most)} className={quickButton}>
            {t('Full', 'पूरा')}
          </button>
        </div>
      </div>
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  )
}

/** What a farmer pays, for a `StaffForm`. It adds `amount`, `method` and, for UPI, `reference`. */
export function PaymentFields({ referenceLength = 100, ...amount }: AmountProps & { referenceLength?: number }) {
  const { t, label } = useStaff()
  const [method, setMethod] = useState<'cash' | 'upi'>('cash')

  return (
    <>
      <AmountInput {...amount} />
      <div>
        <p className="mb-1.5 text-sm font-semibold">{t('Method', 'तरीका')}</p>
        <Tabs label={t('Method', 'तरीका')} value={method} onChange={setMethod} options={(['cash', 'upi'] as const).map((value) => ({ value, label: label(value) }))} />
        <input type="hidden" name="method" value={method} />
      </div>
      {method === 'upi' && <Input name="reference" label={t('UPI reference', 'UPI नंबर')} maxLength={referenceLength} />}
    </>
  )
}
