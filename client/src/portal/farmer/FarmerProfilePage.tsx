import { useState } from 'react'
import { useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Input, Note, PageHead, Panel, StaffForm } from '../ui'
import { districtOptions, useMyFarmer, type District } from './farmer'
import { NewProfile } from './NewProfile'

export function FarmerProfilePage({ onSaved }: { onSaved: () => void }) {
  const { t } = useStaff()
  const { farmer, isNew, error, reload } = useMyFarmer()
  const districts = useLoad<{ items: District[] }>('/districts')
  const { send, busy, failure } = useSend()
  const [saved, setSaved] = useState(false)
  if (isNew) return <NewProfile onSaved={reload} />
  if (!farmer || !districts.data) return <Waiting error={error ?? districts.error} reload={farmer ? districts.reload : reload} />

  return (
    <>
      <PageHead title={t('My details', 'मेरी जानकारी')} body={t(`Mobile number: ${farmer.phone}`, `मोबाइल नंबर: ${farmer.phone}`)} />
      <Panel>
        <StaffForm
          submit={t('Save', 'सहेजें')}
          busy={busy}
          onSubmit={async ({ name, village, district }) => {
            setSaved(false)
            if (!(await send('/me/farmer', { name, village, district_id: Number(district) }, { method: 'PATCH' }))) return
            setSaved(true)
            reload()
            onSaved()
          }}
        >
          <Input name="name" label={t('Name', 'नाम')} defaultValue={farmer.name} maxLength={100} />
          <Input name="village" label={t('Village', 'गाँव')} defaultValue={farmer.village} maxLength={100} />
          <Input name="district" label={t('District', 'ज़िला')} defaultValue={farmer.district.id} options={districtOptions(districts.data.items)} hint={t('Fields you already saved keep their acres.', 'पहले से सहेजे खेतों के एकड़ नहीं बदलेंगे।')} />
        </StaffForm>
        <div className="mt-4" role="status">
          {saved && <Note>{t('Saved.', 'सहेज लिया।')}</Note>}
        </div>
        <Problem error={failure} />
      </Panel>
      <Note>{t('Only staff can change your mobile number. Please call Dharti.', 'मोबाइल नंबर सिर्फ़ स्टाफ़ बदल सकता है। धरती को फ़ोन करें।')}</Note>
    </>
  )
}
