import { useNavigate, useSearchParams } from 'react-router'
import { giveOutTool } from '../actions'
import { addDays, fromInputDate, today, toInputDate } from '../data'
import { farmerByPhone, farmerOf, toolKind, toolsInStore } from '../rules'
import { managerPath, useStaff } from '../staff'
import { Input, Note, PageHead, Panel, StaffForm } from '../ui'

export function GiveToolPage() {
  const { data, save, t, label, day } = useStaff()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const request = data.requests.find((item) => item.id === Number(params.get('request')))
  const farmer = request && farmerByPhone(data, request.phone)
  const tools = toolsInStore(data).filter((tool) => !data.toolsInRepair.includes(tool))

  function give(values: Record<string, string>) {
    const due = fromInputDate(values.due)
    const requests = data.requests.map((item) => (item === request ? { ...item, status: 'Converted' } : item))
    const next = giveOutTool({ ...data, requests }, values.tool, Number(values.farmer), due)
    save(next, ['Gave out tool', 'औज़ार दिया'], values.tool, `${farmerOf(data, Number(values.farmer)).name}, due ${due}, deposit ₹1,000`)
    navigate(managerPath('tools'))
  }

  return (
    <>
      <PageHead title={t('Give out tool', 'औज़ार दें')} body={request ? `RQ-${request.id} · ${request.who} · ${request.need}` : t('₹300 a day, ₹1,000 refundable deposit', '₹300 प्रति दिन, ₹1,000 वापसी वाली जमा रकम')} />
      {request && !farmer && <Note>{t('This number is not saved yet. Add the farmer first, then give out the tool.', 'यह नंबर सहेजा नहीं है। पहले किसान जोड़ें, फिर औज़ार दें।')}</Note>}
      <div className="max-w-2xl">
        <Panel index={1}>
          <StaffForm submit={t('Take ₹1,000 deposit and give', '₹1,000 जमा लें और दें')} onSubmit={give} onCancel={() => navigate(-1)}>
            <Input name="tool" label={t('Tool', 'औज़ार')} defaultValue={params.get('tool') ?? undefined} options={tools.map((tool) => ({ value: tool, label: `${tool} · ${label(toolKind(tool))}` }))} />
            <Input name="farmer" label={t('Farmer', 'किसान')} defaultValue={farmer?.id} options={data.farmers.map(({ id, name, village }) => ({ value: String(id), label: `${name}, ${village}` }))} />
            <Input name="due" type="date" label={t('Return by', 'कब लौटाना है')} defaultValue={toInputDate(addDays(today, 2))} min={toInputDate(addDays(today, 1))} max="2027-12-31" hint={t(`Given out today, ${day(today)}`, `आज दिया, ${day(today)}`)} />
          </StaffForm>
        </Panel>
      </div>
    </>
  )
}
