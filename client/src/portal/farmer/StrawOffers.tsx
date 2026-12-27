import { formatMoney } from '../../rates'
import { StrawArt } from '../art'
import { useDates, useSend } from '../live'
import { Problem } from '../liveUi'
import { useStaff } from '../staff'
import { ButtonLink, Panel, TextButton } from '../ui'
import { fieldText } from './farmer'
import type { Harvest } from './rentals'

/** After each finished harvest: book a straw reaper before the stubble is burnt. The manager sees the answer in the harvest follow-up. */
export function StrawOffers({ harvests, onChanged }: { harvests: Harvest[]; onChanged: () => void }) {
  const { t, label } = useStaff()
  const { date } = useDates()
  const { send, busy, failure } = useSend()

  async function decline(id: number) {
    await send(`/me/rentals/harvests/${id}/decline`, {})
    onChanged()
  }

  return (
    <>
      <Problem error={failure} />
      {harvests.map(({ id, field, harvested_at, acres, rate, estimate }, index) => (
        <Panel key={id} index={index} className="bg-amber/40 p-4 sm:p-5">
          <div className="flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:items-center">
            <div className="w-36 shrink-0 overflow-hidden sm:w-44">
              <StrawArt />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold">{t('Your harvest is done. Book a straw reaper now.', 'आपकी कटाई हो गई। अब स्ट्रॉ रीपर बुक करें।')}</h2>
              <p className="mt-1 text-sm">{t('Do not burn the stubble. The straw reaper turns it into fodder that you can keep or sell.', 'पराली न जलाएँ। स्ट्रॉ रीपर उससे भूसा बनाता है, जिसे आप रख या बेच सकते हैं।')}</p>
              <p className="mt-2 text-sm font-semibold">
                {fieldText(field, label)}, {acres} {t('acres', 'एकड़')}. {t(`Harvested on ${date(harvested_at)}`, `कटाई ${date(harvested_at)} को हुई`)}
              </p>
              <p className="text-sm">{t(`About ${formatMoney(estimate)}, at ${formatMoney(rate)} an acre`, `लगभग ${formatMoney(estimate)}, ${formatMoney(rate)} प्रति एकड़`)}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                <ButtonLink to={`/portal/farmer/request?machine=straw_reaper&field=${field.id}&type=acre`}>{t('Book straw reaper', 'स्ट्रॉ रीपर बुक करें')}</ButtonLink>
                {!busy && <TextButton onClick={() => decline(id)}>{t('I do not need it', 'मुझे नहीं चाहिए')}</TextButton>}
              </div>
            </div>
          </div>
        </Panel>
      ))}
    </>
  )
}
