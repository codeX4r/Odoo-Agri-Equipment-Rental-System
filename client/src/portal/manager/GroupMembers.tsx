import { useState } from 'react'
import { ApiError } from '../../api'
import { crops as cropNames, parsePhone } from '../../requestForm'
import { districtOptions, type District } from '../farmer/farmer'
import { addDays, todayInIndia, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Button, Input, Panel, PanelTitle, StaffForm } from '../ui'
import type { Group } from './office'

const crops = cropNames.map((crop) => crop[0].toUpperCase() + crop.slice(1))
const MOST = 50
type Row = { phone: string; name: string; size: string }
const empty: Row = { phone: '', name: '', size: '' }
const isUsed = (row: Row) => Object.values(row).some((value) => value.trim())
/** The server's reasons, for staff who read Hindi. */
const reasons: Record<string, string> = {
  'This phone is in the list twice.': 'यह फ़ोन सूची में दो बार है।',
  'This phone is new. Enter a name.': 'यह फ़ोन नया है। नाम लिखें।',
  'No field is saved. Enter the size.': 'कोई खेत सहेजा नहीं है। आकार लिखें।',
  'Already booked in this group.': 'इस समूह में पहले से बुक है।',
  'Enter a 10-digit mobile number.': '10 अंकों का मोबाइल नंबर लिखें।',
}

/** The families of a group, typed as one list and booked in one step. */
export function GroupMembers({ group, onSaved, onCancel }: { group: Group; onSaved: () => void; onCancel: () => void }) {
  const { t, label } = useStaff()
  const { send, busy, failure } = useSend()
  const districts = useLoad<{ items: District[] }>('/districts')
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: Math.min(MOST, Math.max(1, group.families - group.bookings.length)) }, () => empty))
  const [phoneProblems, setPhoneProblems] = useState<Record<number, string>>({})
  const [sent, setSent] = useState<number[]>([]) // which line of the form each sent row came from
  if (!districts.data) return <Waiting error={districts.error} reload={districts.reload} />

  const count = rows.filter(isUsed).length
  const refused = failure instanceof ApiError ? failure.rows : []
  const problems: Record<number, string> = { ...Object.fromEntries(refused.map(({ row, message }) => [sent[row - 1], message])), ...phoneProblems }
  const change = (index: number, part: Partial<Row>) => {
    setRows(rows.map((row, place) => (place === index ? { ...row, ...part } : row)))
    setPhoneProblems({})
  }

  async function save({ village, district, unit, crop, date }: Record<string, string>) {
    const used = rows.flatMap((row, index) => (isUsed(row) ? [index] : []))
    const wrong = used.filter((index) => !parsePhone(rows[index].phone))
    setPhoneProblems(Object.fromEntries(wrong.map((index) => [index, 'Enter a 10-digit mobile number.'])))
    if (wrong.length || used.length === 0) return
    setSent(used)
    const members = used.map((index) => ({ phone: parsePhone(rows[index].phone), ...(rows[index].name.trim() && { name: rows[index].name.trim() }), ...(rows[index].size && { size: rows[index].size }) }))
    if (await send(`/groups/${group.id}/bookings`, { village, district_id: Number(district), unit, crop, requested_date: date, rows: members })) onSaved()
  }

  const cell = 'min-h-11 w-full min-w-0 rounded-lg border border-ink bg-white px-3 text-base aria-invalid:border-2 aria-invalid:border-error'
  return (
    <Panel>
      <PanelTitle>{t(`Book the families of ${group.name}`, `${group.name} के परिवारों की बुकिंग`)}</PanelTitle>
      <p className="mb-4 text-sm text-muted">{t('A saved farmer needs only the phone. Empty rows are left out.', 'सहेजे किसान का सिर्फ़ फ़ोन लिखें। खाली पंक्तियाँ छोड़ दी जाती हैं।')}</p>
      <StaffForm submit={t(`Book ${count} ${count === 1 ? 'family' : 'families'}`, `${count} परिवार बुक करें`)} busy={busy || count === 0} onSubmit={save} onCancel={onCancel}>
        <Input name="village" label={t('Village of new farmers', 'नए किसानों का गाँव')} maxLength={100} />
        <Input name="district" label={t('District', 'ज़िला')} options={[{ value: '', label: t('Choose', 'चुनें') }, ...districtOptions(districts.data.items)]} hint={t('It sets the size of a bigha for new farmers.', 'नए किसानों के बीघा का नाप इसी से तय होता है।')} />
        <Input name="crop" label={t('Crop this time', 'इस बार की फ़सल')} options={crops.map((value) => ({ value, label: label(value) }))} />
        <Input name="date" type="date" label={t('Date wanted', 'कब चाहिए')} defaultValue={addDays(todayInIndia(), 1)} min={todayInIndia()} />
        <Input name="unit" label={t('Unit of the field sizes', 'खेत के आकार की इकाई')} options={['bigha', 'acre'].map((value) => ({ value, label: label(value) }))} />
        <div className="space-y-2 @md:col-span-2">
          <div aria-hidden className="grid grid-cols-[1.5rem_1.3fr_1.3fr_0.8fr] gap-2 text-sm font-semibold">
            <span />
            <span>{t('Phone', 'फ़ोन')}</span>
            <span>{t('Name', 'नाम')}</span>
            <span>{t('Size', 'आकार')}</span>
          </div>
          {rows.map((row, index) => {
            const problem = problems[index]
            const about = { 'aria-invalid': !!problem, 'aria-describedby': problem ? `family-${index}` : undefined }
            return (
              <div key={index}>
                <div className="grid grid-cols-[1.5rem_1.3fr_1.3fr_0.8fr] items-center gap-2">
                  <span className="text-sm text-muted tabular-nums">{index + 1}</span>
                  <input {...about} type="tel" aria-label={t(`Phone of family ${index + 1}`, `परिवार ${index + 1} का फ़ोन`)} value={row.phone} onChange={(event) => change(index, { phone: event.target.value })} className={cell} />
                  <input {...about} aria-label={t(`Name of family ${index + 1}`, `परिवार ${index + 1} का नाम`)} value={row.name} maxLength={100} onChange={(event) => change(index, { name: event.target.value })} className={cell} />
                  <input {...about} type="number" min={0.01} max={99999} step={0.01} aria-label={t(`Field size of family ${index + 1}`, `परिवार ${index + 1} के खेत का आकार`)} value={row.size} onChange={(event) => change(index, { size: event.target.value })} className={cell} />
                </div>
                {problem && (
                  <p id={`family-${index}`} className="mt-1 pl-8 text-sm font-semibold text-error">
                    {t(problem, reasons[problem] ?? problem)}
                  </p>
                )}
              </div>
            )
          })}
          {rows.length < MOST && (
            <Button look="plain" onClick={() => setRows([...rows, empty])}>
              {t('Add a row', 'पंक्ति जोड़ें')}
            </Button>
          )}
        </div>
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}
