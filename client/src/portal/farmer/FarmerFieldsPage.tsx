import { useState } from 'react'
import { useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Button, DataTable, Input, Note, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'
import { useMyFarmer, type FarmerField } from './farmer'
import { NewProfile } from './NewProfile'

export function FarmerFieldsPage() {
  const { t, label } = useStaff()
  const { farmer, isNew, error, reload } = useMyFarmer()
  const { send, busy, failure } = useSend()
  const [editing, setEditing] = useState<FarmerField | 'new' | null>(null)
  if (isNew) return <NewProfile onSaved={reload} />
  if (!farmer) return <Waiting error={error} reload={reload} />

  const field = editing === 'new' ? null : editing

  async function save(values: Record<string, string>) {
    const { crop, input_area, unit } = values
    // Unchanged sizes are left out, so the saved bigha size of an old field stays.
    const size = field && Number(field.input_area) === Number(input_area) && field.unit === unit ? {} : { input_area, unit }
    const saved = field
      ? await send(`/me/farmer/fields/${field.id}`, { crop, ...size }, { method: 'PATCH' })
      : await send('/me/farmer/fields', { crop, input_area, unit })
    if (!saved) return
    setEditing(null)
    reload()
  }

  return (
    <>
      <PageHead title={t('My fields', 'मेरे खेत')} body={t(`${farmer.total_acres} acres in total`, `कुल ${farmer.total_acres} एकड़`)}>
        {!editing && <Button onClick={() => setEditing('new')}>{t('Add a field', 'खेत जोड़ें')}</Button>}
      </PageHead>
      {editing && (
        <Panel key={field?.id ?? 'new'}>
          <PanelTitle>{field ? t('Change field', 'खेत बदलें') : t('New field', 'नया खेत')}</PanelTitle>
          <StaffForm submit={t('Save field', 'खेत सहेजें')} busy={busy} onSubmit={save} onCancel={() => setEditing(null)}>
            <Input name="crop" label={t('Crop', 'फ़सल')} defaultValue={field?.crop} maxLength={50} />
            <Input name="input_area" type="number" label={t('Size', 'आकार')} defaultValue={field?.input_area} min={0.01} max={99999} step={0.01} />
            <Input
              name="unit"
              label={t('Unit', 'इकाई')}
              defaultValue={field?.unit ?? 'bigha'}
              options={(['bigha', 'acre'] as const).map((value) => ({ value, label: label(value) }))}
              hint={t(`In ${farmer.district.name}, 1 bigha is counted as ${Number(farmer.district.acres_per_bigha)} acre.`, `${farmer.district.name} में 1 बीघा ${Number(farmer.district.acres_per_bigha)} एकड़ गिना जाता है।`)}
            />
          </StaffForm>
          <div className="mt-4">
            <Problem error={failure} />
          </div>
        </Panel>
      )}
      <Panel index={1}>
        <DataTable
          rows={farmer.fields}
          rowKey={(row) => row.id}
          columns={[
            { label: t('Crop', 'फ़सल'), value: (row) => label(row.crop) },
            { label: t('Size', 'आकार'), value: (row) => `${row.input_area} ${label(row.unit)}` },
            { label: t('In acres', 'एकड़ में'), value: (row) => row.area_acres, right: true },
          ]}
          actions={(row) => <TextButton onClick={() => setEditing(row)}>{t('Change', 'बदलें')}</TextButton>}
        />
      </Panel>
      <Note>{t('Bills use acres. If the bigha size looks wrong for your area, please call Dharti.', 'बिल एकड़ में बनता है। अगर आपके इलाके का बीघा अलग है, तो धरती को फ़ोन करें।')}</Note>
    </>
  )
}
