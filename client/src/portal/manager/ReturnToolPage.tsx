import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { formatMoney } from '../../rates'
import { useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { managerPath, plural, useStaff } from '../staff'
import { Facts, Input, PageHead, Panel, PanelTitle, StaffForm } from '../ui'
import type { Loan, Tool } from './tools'

function TakeBack({ loan, reload }: { loan: Loan; reload: () => void }) {
  const { t, label } = useStaff()
  const { date } = useDates()
  const navigate = useNavigate()
  const { send, busy, failure } = useSend()
  const [damage, setDamage] = useState('0')
  const [method, setMethod] = useState('cash')
  // The same sums as the server, shown before anything is saved.
  const cost = Number(damage) || 0
  const deposit = Number(loan.deposit)
  const above = Math.max(0, cost - deposit)
  const collect = formatMoney(String(Number(loan.hire) + Number(loan.late_charge) + above))
  const refund = formatMoney(String(Math.max(0, deposit - cost)))

  async function save({ condition, reference }: Record<string, string>) {
    const back = await send<Loan>(`/tools/loans/${loan.id}/return`, { condition, damage, method, ...(method === 'upi' && { reference }) })
    if (back) navigate(managerPath(`invoices/${back.invoice_id}`))
    else reload()
  }

  return (
    <>
      <PageHead title={t('Take back tool', 'औज़ार वापस लें')} body={`${loan.tool.code} · ${label(loan.tool.kind)} · ${loan.farmer.name}, ${loan.farmer.village}`} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel index={1}>
          <PanelTitle>{t('Condition', 'हालत')}</PanelTitle>
          <p className="mb-4 text-sm text-muted">
            {t('When it went out', 'देते समय')}: “{loan.condition_out}”
          </p>
          <StaffForm submit={method === 'later' ? t(`Bill ${collect} and refund ${refund}`, `${collect} का बिल बनाएँ और ${refund} लौटाएँ`) : t(`Collect ${collect} and refund ${refund}`, `${collect} लें और ${refund} लौटाएँ`)} busy={busy} onSubmit={save} onCancel={() => navigate(-1)}>
            <Input name="condition" label={t('Condition now', 'अभी की हालत')} hint={t('Check the tank, nozzle, battery and straps with the farmer.', 'किसान के साथ टंकी, नोज़ल, बैटरी और पट्टे जाँचें।')} maxLength={500} />
            <Input name="damage" type="number" label={t('Repair cost (₹)', 'मरम्मत का ख़र्च (₹)')} value={damage} onChange={setDamage} min={0} max={999999} step={0.01} hint={t('0 when nothing is damaged', 'कुछ न टूटा हो तो 0')} />
            <Input
              name="method"
              label={t('Paid by', 'भुगतान का तरीका')}
              value={method}
              onChange={setMethod}
              options={[...['cash', 'upi'].map((value) => ({ value, label: label(value) })), { value: 'later', label: t('Will pay later', 'बाद में देंगे') }]}
              hint={method === 'later' ? t('It is added to their unpaid bill, or to a new one.', 'यह उनके बाकी बिल में जुड़ेगा, या नया बिल बनेगा।') : undefined}
            />
            {method === 'upi' && <Input name="reference" label={t('UPI reference', 'UPI नंबर')} maxLength={100} />}
          </StaffForm>
          <div className="mt-4">
            <Problem error={failure} />
          </div>
        </Panel>
        <Panel index={2} className="bg-sand p-4 sm:p-5">
          <PanelTitle>{t('Settlement', 'हिसाब')}</PanelTitle>
          <Facts
            items={[
              [t('Due back', 'लौटाना था'), date(loan.due_on)],
              [t(`Hire, ${plural(loan.days, 'day')}`, `किराया, ${loan.days} दिन`), formatMoney(loan.hire)],
              [t(`Late, ${plural(loan.late_days, 'day')}`, `देर, ${loan.late_days} दिन`), formatMoney(loan.late_charge)],
              ...(above > 0 ? [[t('Damage above the deposit', 'जमा से ज़्यादा नुक़सान'), formatMoney(String(above))] as [string, string]] : []),
              [t('To collect', 'लेना है'), <strong key="collect">{collect}</strong>],
              [t('Deposit held', 'जमा रकम'), formatMoney(loan.deposit)],
              [t('Damage', 'नुक़सान'), `- ${formatMoney(String(Math.min(cost, deposit)))}`],
              [t('Refund to farmer', 'किसान को लौटाना है'), <strong key="refund">{refund}</strong>],
            ]}
          />
          <p className="mt-3 text-sm text-muted">{t('Late charges never come out of the deposit.', 'देर का पैसा जमा रकम से नहीं कटता।')}</p>
        </Panel>
      </div>
    </>
  )
}

/** The address names the tool, because a tool has only one open loan. */
export function ReturnToolPage() {
  const { id } = useParams()
  const { data, error, reload } = useLoad<{ items: Tool[] }>('/tools')
  if (!data) return <Waiting error={error} reload={reload} />
  const loan = data.items.find((tool) => tool.id === Number(id))?.loan
  return loan ? <TakeBack loan={loan} reload={reload} /> : <Navigate to={managerPath('tools')} replace />
}
