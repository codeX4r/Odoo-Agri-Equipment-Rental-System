import { formatRupees } from '../../rates'
import { operatorPayDue } from '../actions'
import type { Operator } from '../data'
import { sum } from '../rules'
import { useStaff } from '../staff'
import { Button, DataTable, Figures, PageHead, Panel, TextButton } from '../ui'

export function PayPage() {
  const { data, save, t } = useStaff()
  const { operators, wage } = data
  const due = operatorPayDue(data)
  const onLeave = operators.filter((operator) => operator.status === 'On leave').length

  const setLeave = (operator: Operator, leave: boolean) =>
    save(
      { ...data, operators: operators.map((item) => (item === operator ? { ...item, status: leave ? 'On leave' : 'Free' } : item)) },
      leave ? ['Set leave', 'छुट्टी दर्ज की'] : ['Back from leave', 'छुट्टी से वापस'],
      operator.name,
    )

  return (
    <>
      <PageHead title={t('Operator pay', 'ऑपरेटर का वेतन')} body={t(`1 to 15 June, ${formatRupees(wage)} per hour (sample rate)`, `1 से 15 जून, ${formatRupees(wage)} प्रति घंटा (नमूना दर)`)}>
        <Button
          disabled={due === 0}
          onClick={() => save({ ...data, operators: operators.map((operator) => ({ ...operator, paid: true })) }, ['Paid operators', 'ऑपरेटर को वेतन दिया'], t('1 to 15 June', '1 से 15 जून'), formatRupees(due))}
        >
          {t('Mark all as paid', 'सबको भुगतान हुआ')}
        </Button>
      </PageHead>
      <Figures
        items={[
          { label: t('Operators', 'ऑपरेटर'), value: operators.length, note: t(`${onLeave} on leave today`, `${onLeave} आज छुट्टी पर`) },
          { label: t('Hours worked', 'काम के घंटे'), value: sum(operators, (operator) => operator.hours_june), note: t('from job records', 'काम के रिकॉर्ड से') },
          { label: t('To pay', 'देना है'), value: formatRupees(due), note: t('1 to 15 June', '1 से 15 जून'), color: 'bg-amber' },
        ]}
      />
      <Panel index={2}>
        <DataTable
          rows={operators}
          rowKey={(operator) => operator.code}
          exportName="operator-pay"
          columns={[
            { label: t('Operator', 'ऑपरेटर'), value: (operator) => operator.name },
            { label: t('Code', 'कोड'), value: (operator) => operator.code },
            { label: t('Phone', 'फ़ोन'), value: (operator) => operator.phone },
            { label: t('Hours', 'घंटे'), value: (operator) => operator.hours_june, right: true },
            { label: t('Pay', 'वेतन'), value: (operator) => operator.hours_june * wage, look: 'money' },
            { label: t('Payment', 'भुगतान'), value: (operator) => (operator.paid ? 'Paid' : 'Due'), look: 'status' },
            { label: t('Today', 'आज'), value: (operator) => operator.status, look: 'status' },
          ]}
          actions={(operator) => {
            if (operator.status === 'On leave') return <TextButton onClick={() => setLeave(operator, false)}>{t('Back at work', 'काम पर वापस')}</TextButton>
            return operator.status === 'Free' && <TextButton onClick={() => setLeave(operator, true)}>{t('Set leave', 'छुट्टी दें')}</TextButton>
          }}
        />
      </Panel>
    </>
  )
}
