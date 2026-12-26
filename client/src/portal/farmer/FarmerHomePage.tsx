import { useSession } from '../../session'
import { Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Facts, Figures, Note, PageHead, Panel, PanelTitle, TextLink } from '../ui'
import { useMyFarmer } from './farmer'
import { NewProfile } from './NewProfile'

export function FarmerHomePage() {
  const { t } = useStaff()
  const { user } = useSession()
  const { farmer, isNew, error, reload } = useMyFarmer()

  return (
    <>
      <PageHead title={t(`Hello, ${farmer?.name ?? user?.name}`, `नमस्ते, ${farmer?.name ?? user?.name} जी`)} body={t('Your details and fields with Dharti', 'धरती में आपकी जानकारी और खेत')} />
      {isNew ? (
        <NewProfile onSaved={reload} />
      ) : !farmer ? (
        <Waiting error={error} reload={reload} />
      ) : (
        <>
          <Figures
            items={[
              { label: t('Fields', 'खेत'), value: farmer.field_count, to: '/portal/farmer/fields', color: 'bg-sky' },
              { label: t('Total land', 'कुल ज़मीन'), value: `${farmer.total_acres} ${t('acres', 'एकड़')}`, to: '/portal/farmer/fields' },
            ]}
          />
          <Panel index={1}>
            <PanelTitle action={<TextLink to="/portal/farmer/profile">{t('Change', 'बदलें')}</TextLink>}>{t('My details', 'मेरी जानकारी')}</PanelTitle>
            <Facts
              items={[
                [t('Mobile number', 'मोबाइल नंबर'), farmer.phone],
                [t('Village', 'गाँव'), farmer.village],
                [t('District', 'ज़िला'), farmer.district.name],
              ]}
            />
          </Panel>
          {farmer.field_count === 0 && (
            <Note>
              {t('Add your first field, so staff know its size when you call.', 'अपना पहला खेत जोड़ें, ताकि फ़ोन करने पर स्टाफ़ को उसका आकार पता हो।')} <TextLink to="/portal/farmer/fields">{t('Add a field', 'खेत जोड़ें')}</TextLink>
            </Note>
          )}
          <Note>{t('Booking, bills and tools are not here yet. For these, please call Dharti.', 'बुकिंग, बिल और औज़ार अभी यहाँ नहीं हैं। इनके लिए धरती को फ़ोन करें।')}</Note>
        </>
      )}
    </>
  )
}
