import { useSend } from '../live'
import { Problem } from '../liveUi'
import { useStaff } from '../staff'
import { Input, Panel, PanelTitle, StaffForm } from '../ui'
import type { District, FarmerField } from './farmer'

/** `path` is where this farmer's fields are saved. Without `field` it adds a new one. */
type Props = { path: string; district: District; field?: FarmerField; onSaved: () => void; onCancel: () => void }

export function FieldForm({ path, district, field, onSaved, onCancel }: Props) {
  const { t, label } = useStaff()
  const { send, busy, failure } = useSend()
  const factor = Number(district.acres_per_bigha)

  const noBigha = t('The bigha size of your district is not set yet, so give the size in acres.', 'आपके ज़िले के बीघा का नाप अभी तय नहीं है, इसलिए एकड़ में लिखें।')

  async function save({ name, crop, input_area, unit }: Record<string, string>) {
    // Unchanged sizes are left out, so the saved bigha size of an old field stays.
    const size = field && Number(field.input_area) === Number(input_area) && field.unit === unit ? {} : { input_area, unit }
    const saved = field ? await send(`${path}/${field.id}`, { crop, ...(name && { name }), ...size }, { method: 'PATCH' }) : await send(path, { crop, input_area, unit, ...(name && { name }) })
    if (saved) onSaved()
  }

  return (
    <Panel>
      <PanelTitle>{field ? t('Change field', 'खेत बदलें') : t('New field', 'नया खेत')}</PanelTitle>
      <StaffForm submit={t('Save field', 'खेत सहेजें')} busy={busy} onSubmit={save} onCancel={onCancel}>
        <Input name="name" label={t('Name or place of the field', 'खेत का नाम या जगह')} hint={t('Such as "near the well", so the operator finds it.', 'जैसे "कुएँ के पास", ताकि ऑपरेटर को मिल जाए।')} defaultValue={field?.name ?? ''} maxLength={100} optional={!!field && !field.name} />
        <Input name="crop" label={t('Crop', 'फ़सल')} defaultValue={field?.crop} maxLength={50} />
        <Input name="input_area" type="number" label={t('Size', 'आकार')} defaultValue={field?.input_area} min={0.01} max={99999} step={0.01} />
        <Input
          name="unit"
          label={t('Unit', 'इकाई')}
          defaultValue={field?.unit ?? (factor ? 'bigha' : 'acre')}
          options={(['bigha', 'acre'] as const).filter((value) => value === 'acre' || factor || field?.unit === 'bigha').map((value) => ({ value, label: label(value) }))}
          hint={factor ? t(`In ${district.name}, 1 bigha is counted as ${factor} acre.`, `${district.name} में 1 बीघा ${factor} एकड़ गिना जाता है।`) : noBigha}
        />
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}
