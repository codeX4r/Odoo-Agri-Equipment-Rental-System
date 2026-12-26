import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { formatRupees } from '../../rates'
import { takeBackTool } from '../actions'
import { today } from '../data'
import { farmerOf, settleTool, toolKind } from '../rules'
import { managerPath, plural, useStaff } from '../staff'
import { Facts, Input, PageHead, Panel, PanelTitle, StaffForm } from '../ui'

export function ReturnToolPage() {
  const { data, save, t, label, day } = useStaff()
  const navigate = useNavigate()
  const { id } = useParams()
  const [loan] = useState(() => data.toolLoans.find((item) => item.id === Number(id) && !item.returned))
  const [damage, setDamage] = useState('0')
  if (!loan) return <Navigate to={managerPath('tools')} replace />

  const farmer = farmerOf(data, loan.farmer_id)
  const { days, late, hire, lateCharge, collect, refund } = settleTool(loan, Number(damage))
  const isDamaged = Number(damage) > 0

  function takeBack({ condition = '' }: Record<string, string>) {
    save(takeBackTool(data, loan!.id, Number(damage), condition), ['Took back tool', 'औज़ार वापस लिया'], loan!.tool, `Collected ${formatRupees(collect)}, refunded ${formatRupees(refund)}. ${condition}`)
    navigate(managerPath('tools'))
  }

  return (
    <>
      <PageHead title={t('Take back tool', 'औज़ार वापस लें')} body={`${loan.tool} · ${label(toolKind(loan.tool))} · ${farmer.name} · ${day(today)}`} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel index={1}>
          <PanelTitle>{t('Condition', 'हालत')}</PanelTitle>
          <p className="mb-4 text-sm text-muted">{t('Check the tank, nozzle, battery and straps with the farmer.', 'किसान के साथ टंकी, नोज़ल, बैटरी और पट्टे जाँचें।')}</p>
          <StaffForm
            submit={t(`Collect ${formatRupees(collect)} and refund ${formatRupees(refund)}`, `${formatRupees(collect)} लें और ${formatRupees(refund)} लौटाएँ`)}
            onSubmit={takeBack}
            onCancel={() => navigate(-1)}
          >
            <Input name="damage" type="number" label={t('Repair cost (₹)', 'मरम्मत का ख़र्च (₹)')} value={damage} onChange={setDamage} min={0} hint={t('0 when nothing is damaged', 'कुछ न टूटा हो तो 0')} />
            {isDamaged && <Input name="condition" label={t('What is damaged', 'क्या टूटा है')} />}
          </StaffForm>
        </Panel>
        <Panel index={2} className="bg-sand p-4 sm:p-5">
          <PanelTitle>{t('Settlement', 'हिसाब')}</PanelTitle>
          <Facts
            items={[
              [t(`Hire, ${plural(days, 'day')}`, `किराया, ${days} दिन`), formatRupees(hire)],
              [t(`Late, ${plural(late, 'day')}`, `देर, ${late} दिन`), formatRupees(lateCharge)],
              ...(collect > hire + lateCharge ? [[t('Damage above the deposit', 'जमा से ज़्यादा नुक़सान'), formatRupees(collect - hire - lateCharge)] as [string, string]] : []),
              [t('To collect', 'लेना है'), <strong key="collect">{formatRupees(collect)}</strong>],
              [t('Deposit held', 'जमा रकम'), formatRupees(loan.deposit)],
              [t('Damage', 'नुक़सान'), `- ${formatRupees(Math.min(Number(damage), loan.deposit))}`],
              [t('Refund to farmer', 'किसान को लौटाना है'), <strong key="refund">{formatRupees(refund)}</strong>],
            ]}
          />
          <p className="mt-3 text-sm text-muted">{t('Late charges never come out of the deposit. The late rate is a sample.', 'देर का पैसा जमा रकम से नहीं कटता। देर की दर नमूना है।')}</p>
        </Panel>
      </div>
    </>
  )
}
