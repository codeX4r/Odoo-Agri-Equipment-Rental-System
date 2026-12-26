import { useState } from 'react'
import { formatMoney } from '../../rates'
import { addDays, named, todayInIndia, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Machine } from '../manager/office'
import { sum } from '../rules'
import { useStaff } from '../staff'
import { Button, DataTable, Facts, Figures, Input, Note, PageHead, Panel, PanelTitle, StaffForm, Steps, TextButton } from '../ui'
import { stageNames, type Loan, type Subsidy } from './loans'

function AddLoan({ machines, onSaved, onCancel }: { machines: Machine[]; onSaved: () => void; onCancel: () => void }) {
  const { t } = useStaff()
  const { send, busy, failure } = useSend()

  return (
    <Panel>
      <PanelTitle>{t('Add loan', 'क़र्ज़ जोड़ें')}</PanelTitle>
      <StaffForm
        submit={t('Save loan', 'क़र्ज़ सहेजें')}
        busy={busy}
        onCancel={onCancel}
        onSubmit={async ({ machine, bank, emi, next_due, left }) => {
          if (await send('/loans', { equipment_id: Number(machine), bank, emi, next_due, left: Number(left) })) onSaved()
        }}
      >
        <Input name="machine" label={t('Machine', 'मशीन')} options={machines.map(({ id, code }) => ({ value: String(id), label: code }))} />
        <Input name="bank" label={t('Bank', 'बैंक')} maxLength={100} />
        <Input name="emi" type="number" label={t('EMI (₹)', 'किस्त (₹)')} min={1} step={0.01} />
        <Input name="next_due" type="date" label={t('Next EMI is due on', 'अगली किस्त कब है')} />
        <Input name="left" type="number" label={t('EMIs left', 'बाकी किस्तें')} min={1} max={600} step={1} />
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}

function AddClaim({ machines, onSaved, onCancel }: { machines: Machine[]; onSaved: () => void; onCancel: () => void }) {
  const { t } = useStaff()
  const { send, busy, failure } = useSend()

  return (
    <Panel>
      <PanelTitle>{t('Add subsidy claim', 'सब्सिडी का दावा जोड़ें')}</PanelTitle>
      <StaffForm
        submit={t('Save claim', 'दावा सहेजें')}
        busy={busy}
        onCancel={onCancel}
        onSubmit={async ({ machine, price, percent, applied_on }) => {
          if (await send('/subsidies', { equipment_id: Number(machine), price, percent, applied_on })) onSaved()
        }}
      >
        <Input name="machine" label={t('Machine', 'मशीन')} options={machines.map(({ id, code }) => ({ value: String(id), label: code }))} />
        <Input name="price" type="number" label={t('Price of the machine (₹)', 'मशीन की क़ीमत (₹)')} min={1} step={0.01} />
        <Input name="percent" type="number" label={t('Subsidy (%)', 'सब्सिडी (%)')} defaultValue={40} min={0.01} max={100} step={0.01} />
        <Input name="applied_on" type="date" label={t('Applied on', 'आवेदन कब किया')} defaultValue={todayInIndia()} max={todayInIndia()} />
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}

function Claim({ claim, onChanged }: { claim: Subsidy; onChanged: () => void }) {
  const { t } = useStaff()
  const { date } = useDates()
  const { send, busy, failure } = useSend()
  const [step, setStep] = useState<string | null>(null)
  const stages = ['applied', 'papers_checked', 'inspected', 'approved', 'received'] as const
  const doneOn = (stage: string) => claim.steps.find((item) => item.stage === stage)
  const rejected = doneOn('rejected')

  return (
    <Panel index={3}>
      <PanelTitle>{t(`Subsidy claim, ${claim.equipment.code}`, `सब्सिडी का दावा, ${claim.equipment.code}`)}</PanelTitle>
      <Facts
        items={[
          [t('Price of the machine', 'मशीन की क़ीमत'), formatMoney(claim.price)],
          [t(`Claim, ${claim.percent}%`, `दावा, ${claim.percent}%`), <strong key="claim">{formatMoney(claim.claim)}</strong>],
          ...(claim.received ? [[t('Money received', 'मिला पैसा'), formatMoney(claim.received)] as [string, string]] : []),
        ]}
      />
      <div className="mt-4">
        <Steps items={stages.map((stage) => ({ label: t(...stageNames[stage]), note: doneOn(stage) ? date(doneOn(stage)!.done_on) : rejected ? '-' : t('Waiting', 'बाकी'), done: !!doneOn(stage) }))} />
      </div>
      {rejected && <Note>{t(`Rejected on ${date(rejected.done_on)}. ${rejected.note ?? ''}`, `${date(rejected.done_on)} को नामंज़ूर। ${rejected.note ?? ''}`)}</Note>}
      {step ? (
        <div className="mt-5">
          <StaffForm
            key={step}
            look={step === 'rejected' ? 'danger' : 'main'}
            submit={t(`Save "${stageNames[step][0]}"`, `"${stageNames[step][1]}" सहेजें`)}
            busy={busy}
            onCancel={() => setStep(null)}
            onSubmit={async ({ done_on, received, note }) => {
              if (await send(`/subsidies/${claim.id}/steps`, { stage: step, done_on, ...(received && { received }), ...(note && { note }) })) setStep(null)
              onChanged()
            }}
          >
            <Input name="done_on" type="date" label={t('On which day', 'किस दिन')} defaultValue={todayInIndia()} min={claim.steps.at(-1)!.done_on} max={todayInIndia()} />
            {step === 'received' && <Input name="received" type="number" label={t('Amount received (₹)', 'मिली रकम (₹)')} defaultValue={Number(claim.claim)} min={1} step={0.01} />}
            <Input name="note" label={t('Note (optional)', 'नोट (ज़रूरी नहीं)')} maxLength={500} optional />
          </StaffForm>
        </div>
      ) : (
        claim.next_stage && (
          <div className="mt-5 flex flex-wrap gap-3">
            <Button onClick={() => setStep(claim.next_stage)}>{t(`Mark "${stageNames[claim.next_stage][0]}"`, `"${stageNames[claim.next_stage][1]}" दर्ज करें`)}</Button>
            <Button look="plain" onClick={() => setStep('rejected')}>
              {t('It was rejected', 'नामंज़ूर हुआ')}
            </Button>
          </div>
        )
      )}
      <Problem error={failure} />
    </Panel>
  )
}

export function LoansPage() {
  const { t } = useStaff()
  const { date } = useDates()
  const loans = useLoad<{ items: Loan[] }>('/loans')
  const subsidies = useLoad<{ items: Subsidy[] }>('/subsidies')
  const equipment = useLoad<{ items: Machine[] }>('/equipment')
  const { send, busy, failure } = useSend()
  const [adding, setAdding] = useState<'loan' | 'claim' | null>(null)
  const [undoing, setUndoing] = useState<Loan | null>(null)
  if (!loans.data || !subsidies.data || !equipment.data) {
    return <Waiting error={loans.error ?? subsidies.error ?? equipment.error} reload={() => [loans, subsidies, equipment].forEach(({ reload }) => reload())} />
  }

  const running = loans.data.items.filter(({ left }) => left > 0)
  const soon = running.filter(({ next_due }) => next_due! <= addDays(todayInIndia(), 30))
  const waiting = subsidies.data.items.filter(({ next_stage }) => next_stage)
  const claimed = subsidies.data.items.map(({ equipment }) => equipment.id)
  const saved = (list: { reload: () => void }) => () => {
    setAdding(null)
    list.reload()
  }

  return (
    <>
      <PageHead title={t('Loans & subsidy', 'क़र्ज़ और सब्सिडी')} body={t('This page records loan payments. It does not pay the bank.', 'यहाँ किस्त सिर्फ़ दर्ज होती है। बैंक को भुगतान नहीं होता।')}>
        <Button look="plain" onClick={() => setAdding('loan')}>
          {t('Add loan', 'क़र्ज़ जोड़ें')}
        </Button>
        <Button look="plain" onClick={() => setAdding('claim')}>
          {t('Add subsidy claim', 'सब्सिडी जोड़ें')}
        </Button>
      </PageHead>
      <Figures
        items={[
          { label: t('EMIs each month', 'हर महीने की किस्त'), value: formatMoney(String(sum(running, ({ emi }) => Number(emi)))), note: t(`${running.length} running loans`, `${running.length} चालू क़र्ज़`) },
          { label: t('Due in 30 days', '30 दिन में देना है'), value: formatMoney(String(sum(soon, ({ emi }) => Number(emi)))), note: soon.map((loan) => loan.equipment.code).join(', '), color: 'bg-amber' },
          { label: t('Subsidy expected', 'सब्सिडी की उम्मीद'), value: formatMoney(String(sum(waiting, ({ claim }) => Number(claim)))), note: waiting.map((claim) => claim.equipment.code).join(', ') },
        ]}
      />
      <Problem error={failure} />
      {adding === 'loan' && <AddLoan machines={equipment.data.items} onSaved={saved(loans)} onCancel={() => setAdding(null)} />}
      {adding === 'claim' && <AddClaim machines={equipment.data.items.filter(({ id }) => !claimed.includes(id))} onSaved={saved(subsidies)} onCancel={() => setAdding(null)} />}
      {undoing && (
        <Panel key={undoing.id}>
          <PanelTitle>{t(`Take back the last EMI of ${undoing.equipment.code}?`, `${undoing.equipment.code} की पिछली किस्त वापस लें?`)}</PanelTitle>
          <StaffForm
            look="danger"
            submit={t('Take it back', 'वापस लें')}
            busy={busy}
            onCancel={() => setUndoing(null)}
            onSubmit={async ({ reason }) => {
              if (await send(`/loans/${undoing.id}/payments/undo`, { due_on: undoing.payments[0].due_on, reason })) setUndoing(null)
              loans.reload()
            }}
          >
            <Input name="reason" label={t('Reason', 'कारण')} maxLength={500} />
          </StaffForm>
        </Panel>
      )}
      <Panel index={2}>
        {loans.data.items.length === 0 ? (
          <p className="text-sm">{t('No loans yet.', 'अभी कोई क़र्ज़ नहीं है।')}</p>
        ) : (
          <DataTable
            rows={loans.data.items}
            rowKey={(loan) => loan.id}
            highlight={(loan) => loan.status === 'overdue'}
            exportName="loans"
            columns={[
              { label: t('Machine', 'मशीन'), value: (loan) => loan.equipment.code },
              { label: t('Lender', 'बैंक'), value: (loan) => loan.bank },
              { label: 'EMI', value: (loan) => formatMoney(loan.emi), right: true },
              { label: t('Next due', 'अगली तारीख़'), value: (loan) => (loan.next_due ? date(loan.next_due) : '-') },
              { label: t('EMIs left', 'बाकी किस्तें'), value: (loan) => loan.left, right: true },
              { label: t('Last paid', 'पिछली किस्त'), value: (loan) => (loan.payments[0] ? date(loan.payments[0].paid_on) : '-') },
              { label: t('Status', 'स्थिति'), value: (loan) => named(loan.status), look: 'status' },
            ]}
            actions={(loan) => (
              <>
                {loan.next_due && (
                  <TextButton
                    onClick={async () => {
                      await send(`/loans/${loan.id}/payments`, { due_on: loan.next_due })
                      loans.reload()
                    }}
                  >
                    {t('Mark paid', 'चुकाई हुई')}
                  </TextButton>
                )}
                {loan.payments.length > 0 && <TextButton onClick={() => setUndoing(loan)}>{t('Undo last', 'पिछली वापस लें')}</TextButton>}
              </>
            )}
          />
        )}
      </Panel>
      {subsidies.data.items.map((claim) => (
        <Claim key={claim.id} claim={claim} onChanged={subsidies.reload} />
      ))}
    </>
  )
}
