import { useEffect, useRef } from 'react'
import { ApiError } from '../api'
import type { Words } from './data'
import { useStaff } from './staff'
import { Button, Panel } from './ui'

/** Server messages are in English. These are the ones farmers and operators meet most. */
const problems: Record<string, Words> = {
  UNREACHABLE: ['The server is not answering. Nothing is lost: try again.', 'सर्वर से जवाब नहीं मिला। कुछ खोया नहीं है, फिर कोशिश करें।'],
  STORAGE_UNAVAILABLE: ['The photo could not be saved. Try again.', 'फ़ोटो सहेजी नहीं जा सकी। फिर कोशिश करें।'],
  NOT_FOUND: ['This record is not available to you.', 'यह जानकारी आपके लिए उपलब्ध नहीं है।'],
  STALE_VERSION: ['This job changed on another phone. The latest details are shown now. Check them and try again.', 'यह काम दूसरे फ़ोन पर बदला गया है। अब नई जानकारी दिख रही है। देखकर फिर कोशिश करें।'],
  MACHINE_IN_USE: ['This machine is still running another job. Finish that one first.', 'यह मशीन अभी दूसरे काम पर है। पहले वह काम पूरा करें।'],
  NO_MACHINE: ['No machine is assigned. Call the manager.', 'कोई मशीन तय नहीं है। मैनेजर को फ़ोन करें।'],
  IDLE_TOO_LONG: ['Time lost cannot be more than the hours on the meter.', 'खोया समय मीटर के घंटों से ज़्यादा नहीं हो सकता।'],
  ACRES_REQUIRED: ['Enter the acres done.', 'कितने एकड़ काम हुआ, लिखें।'],
  LEAVE_OVERLAP: ['Leave is already requested for some of these days.', 'इनमें से कुछ दिनों की छुट्टी पहले ही माँगी गई है।'],
  PAST_DATE: ['Leave cannot start in the past.', 'छुट्टी बीते दिन से शुरू नहीं हो सकती।'],
  PHONE_KNOWN: ['This phone number is already saved with us. Call the office to connect your account.', 'यह नंबर हमारे पास पहले से है। खाता जोड़ने के लिए दफ़्तर में फ़ोन करें।'],
  ALREADY_EXISTS: ['This is already saved. Check the phone number or the name.', 'यह पहले से सहेजा हुआ है। फ़ोन नंबर या नाम जाँचें।'],
  AREA_TOO_SMALL: ['The field must be at least 0.01 acre.', 'खेत कम से कम 0.01 एकड़ का होना चाहिए।'],
  INVALID_INPUT: ['Please check what you typed.', 'कृपया लिखी हुई जानकारी जाँचें।'],
}

export function Problem({ error }: { error: unknown }) {
  const { t, language } = useStaff()
  const place = useRef<HTMLParagraphElement>(null)
  // On a phone the button that failed can be far from the message.
  useEffect(() => {
    place.current?.scrollIntoView({ block: 'nearest' })
  }, [error])
  if (!error) return null

  const code = error instanceof ApiError ? error.code : 'UNREACHABLE'
  const known = problems[code]
  // The English server message can say more, such as the last meter reading.
  const detail = error instanceof ApiError && (!known || (code === 'INVALID_INPUT' && language === 'en')) ? error.message : ''

  return (
    <p ref={place} role="alert" className="rounded-lg border-2 border-error bg-white px-4 py-3 text-sm font-semibold text-error">
      {detail ? `${language === 'hi' ? 'नहीं हुआ: ' : ''}${detail}` : t(...known)}
    </p>
  )
}

/** Marks one part of a page that is not connected yet, when the rest of the page shows real records. */
export function SampleTag() {
  const { t } = useStaff()
  return <span className="rounded-full bg-amber px-2 py-0.5 text-xs font-semibold">{t('Sample data', 'नमूना डेटा')}</span>
}

/** Shown until the first answer arrives. */
export function Waiting({ error, reload }: { error: unknown; reload: () => void }) {
  const { t } = useStaff()
  if (!error) return <p className="py-6 text-sm text-muted">{t('Loading…', 'लोड हो रहा है…')}</p>

  return (
    <Panel>
      <Problem error={error} />
      <div className="mt-4">
        <Button onClick={reload}>{t('Try again', 'फिर कोशिश करें')}</Button>
      </div>
    </Panel>
  )
}
