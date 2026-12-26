import { useState } from 'react'
import { formatRupees } from '../../rates'
import type { Loan } from '../data'
import { daysBetween, today } from '../data'
import { sum } from '../rules'
import { plural, useStaff } from '../staff'
import { Button, DataTable, Figures, Input, PageHead, Panel, PanelTitle, StaffForm, Steps, TextButton } from '../ui'

const isPaid = (loan: Loan) => loan.status.startsWith('Paid')

export function LoansPage() {
  const { data, save, t, day } = useStaff()
  const [adding, setAdding] = useState(false)
  const { loans, subsidy } = data
  const unpaid = loans.filter((loan) => !isPaid(loan))
  const steps = [
    { label: t('Applied', 'आवेदन किया'), note: day('10 Jan') },
    { label: t('Papers checked', 'काग़ज़ जाँचे'), note: day('02 Feb') },
    { label: t('Inspection done', 'निरीक्षण हुआ'), note: day('20 May') },
    { label: t('Approved', 'मंज़ूर') },
    { label: t('Money received', 'पैसा मिला') },
  ]
  const nextStep = steps[subsidy.stepsDone]

  function markPaid(loan: Loan) {
    const next = loans.map((item) => (item === loan ? { ...item, status: 'Paid for June', left: item.left - 1, due: item.due.replace('Jun', 'Jul') } : item))
    save({ ...data, loans: next }, ['Paid EMI', 'किस्त चुकाई'], loan.machine, formatRupees(loan.emi))
  }

  function add({ machine, bank, emi, left }: Record<string, string>) {
    const loan = { machine, bank, emi: Number(emi), left: Number(left), due: '30 Jun', status: 'Due' }
    save({ ...data, loans: [...loans, loan] }, ['Added loan', 'क़र्ज़ जोड़ा'], machine, bank)
    setAdding(false)
  }

  return (
    <>
      <PageHead title={t('Loans & subsidy', 'क़र्ज़ और सब्सिडी')} body={t('This page records loan payments. It does not pay the bank.', 'यहाँ किस्त सिर्फ़ दर्ज होती है। बैंक को भुगतान नहीं होता।')}>
        <Button look="plain" onClick={() => setAdding(true)}>
          {t('Add loan', 'क़र्ज़ जोड़ें')}
        </Button>
      </PageHead>
      <Figures
        items={[
          { label: t('EMIs each month', 'हर महीने की किस्त'), value: formatRupees(sum(loans, (loan) => loan.emi)), note: t(plural(loans.length, 'loan'), `${loans.length} क़र्ज़`) },
          { label: t('Still to pay in June', 'जून में बाकी'), value: formatRupees(sum(unpaid, (loan) => loan.emi)), note: unpaid.map((loan) => loan.machine).join(', '), color: 'bg-amber' },
          { label: t('Subsidy expected', 'सब्सिडी की उम्मीद'), value: formatRupees(subsidy.claim), note: t(`${subsidy.percent}% of ${formatRupees(subsidy.price)}`, `${formatRupees(subsidy.price)} का ${subsidy.percent}%`) },
        ]}
      />
      {adding && (
        <Panel>
          <PanelTitle>{t('Add loan', 'क़र्ज़ जोड़ें')}</PanelTitle>
          <StaffForm submit={t('Save loan', 'क़र्ज़ सहेजें')} onSubmit={add} onCancel={() => setAdding(false)}>
            <Input name="machine" label={t('Machine', 'मशीन')} options={data.machines.filter(({ code }) => !loans.some((loan) => loan.machine === code)).map(({ code }) => ({ value: code, label: code }))} />
            <Input name="bank" label={t('Bank', 'बैंक')} />
            <Input name="emi" type="number" label={t('EMI (₹)', 'किस्त (₹)')} min={1} />
            <Input name="left" type="number" label={t('EMIs left', 'बाकी किस्तें')} min={1} step={1} />
          </StaffForm>
        </Panel>
      )}
      <Panel index={2}>
        <DataTable
          rows={loans}
          rowKey={(loan) => loan.machine}
          exportName="loans"
          columns={[
            { label: t('Machine', 'मशीन'), value: (loan) => loan.machine },
            { label: t('Lender', 'बैंक'), value: (loan) => loan.bank },
            { label: 'EMI', value: (loan) => loan.emi, look: 'money' },
            { label: t('Next due', 'अगली तारीख़'), value: (loan) => day(loan.due) },
            { label: t('EMIs left', 'बाकी किस्तें'), value: (loan) => loan.left, right: true },
            { label: t('Status', 'स्थिति'), value: (loan) => (isPaid(loan) ? t('Paid for June', 'जून की चुकाई') : t(`Due in ${daysBetween(today, loan.due)} days`, `${daysBetween(today, loan.due)} दिन में`)) },
          ]}
          actions={(loan) => !isPaid(loan) && <TextButton onClick={() => markPaid(loan)}>{t('Mark paid', 'चुकाई हुई')}</TextButton>}
        />
      </Panel>
      <Panel index={3}>
        <PanelTitle>{t(`Subsidy claim, ${subsidy.machine} harvester`, `सब्सिडी, ${subsidy.machine} हार्वेस्टर`)}</PanelTitle>
        <Steps items={steps.map((step, index) => ({ ...step, note: step.note ?? (index < subsidy.stepsDone ? day(today) : t('Waiting', 'बाकी')), done: index < subsidy.stepsDone }))} />
        {nextStep && (
          <div className="mt-5">
            <Button onClick={() => save({ ...data, subsidy: { ...subsidy, stepsDone: subsidy.stepsDone + 1 } }, ['Updated subsidy', 'सब्सिडी आगे बढ़ी'], subsidy.machine, nextStep.label)}>
              {t(`Mark "${nextStep.label}" done`, `"${nextStep.label}" पूरा हुआ`)}
            </Button>
          </div>
        )}
      </Panel>
    </>
  )
}
