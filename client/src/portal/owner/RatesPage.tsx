import { useStaff } from '../staff'
import { Note, PageHead } from '../ui'
import { DistrictsPanel } from './DistrictsPanel'
import { MachineBuffers } from './MachineBuffers'
import { OtherCharges } from './OtherCharges'
import { StandardRates } from './StandardRates'

export function RatesPage() {
  const { t } = useStaff()

  return (
    <>
      <PageHead title={t('Rates & districts', 'दर और ज़िले')} body={t('Changes apply to new bookings, fields and tool rentals only', 'बदलाव सिर्फ़ नई बुकिंग, नए खेत और नए औज़ार किराए पर लागू होंगे')} />
      <div className="grid items-start gap-4 2xl:grid-cols-2">
        <StandardRates />
        <DistrictsPanel />
        <OtherCharges />
        <MachineBuffers />
        <Note>{t('Each booking keeps the rate agreed at the time. The manager can agree a different rate only for a group.', 'हर बुकिंग में तय समय की दर ही रहती है। मैनेजर सिर्फ़ समूह के लिए अलग दर तय कर सकता है।')}</Note>
      </div>
    </>
  )
}
