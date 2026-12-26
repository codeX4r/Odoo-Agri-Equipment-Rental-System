import { useState } from 'react'
import { Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Button, DataTable, Note, PageHead, Panel, TextButton } from '../ui'
import { useMyFarmer, type FarmerField } from './farmer'
import { FieldForm } from './FieldForm'
import { NewProfile } from './NewProfile'

export function FarmerFieldsPage({ onSaved }: { onSaved: () => void }) {
  const { t, label } = useStaff()
  const { farmer, isNew, error, reload } = useMyFarmer()
  const [editing, setEditing] = useState<FarmerField | 'new' | null>(null)
  if (isNew) return <NewProfile onSaved={reload} />
  if (!farmer) return <Waiting error={error} reload={reload} />

  const field = editing === 'new' ? null : editing

  return (
    <>
      <PageHead title={t('My fields', 'मेरे खेत')} body={t(`${farmer.total_acres} acres in total`, `कुल ${farmer.total_acres} एकड़`)}>
        {!editing && <Button onClick={() => setEditing('new')}>{t('Add a field', 'खेत जोड़ें')}</Button>}
      </PageHead>
      {editing && (
        <FieldForm
          key={field?.id ?? 'new'}
          path="/me/farmer/fields"
          district={farmer.district}
          field={field ?? undefined}
          onSaved={() => {
            setEditing(null)
            reload()
            onSaved()
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      <Panel index={1}>
        <DataTable
          rows={farmer.fields}
          rowKey={(row) => row.id}
          columns={[
            { label: t('Field', 'खेत'), value: (row) => row.name ?? '-' },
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
