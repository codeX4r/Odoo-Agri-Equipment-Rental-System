import { useEffect, useRef } from 'react'
import { ApiError } from '../api'
import { ContentShimmer } from '../components/Shimmer'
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
  PAUSE_TOO_LONG: ['The lost hours are more than the time since the work started. Check them again.', 'खोए घंटे काम शुरू होने के बाद के समय से ज़्यादा हैं। फिर देखें।'],
  MACHINE_BROKEN: ['The machine is not repaired yet. The manager can also send another one.', 'मशीन अभी ठीक नहीं हुई है। मैनेजर दूसरी मशीन भी भेज सकते हैं।'],
  DUPLICATE_PHOTO: ['This photo is already pending.', 'यह फ़ोटो भेजना पहले से बाकी है।'],
  DUPLICATE_FILL: ['This diesel entry was just saved. Check pending work.', 'यह डीज़ल अभी सहेजा गया है। बाकी काम देखें।'],
  TOO_MANY_HOURS: ['The meter reading is too high for this job. Look at the meter again.', 'मीटर की संख्या इस काम के लिए बहुत ज़्यादा है। मीटर फिर देखें।'],
  ACRES_REQUIRED: ['Enter the acres done.', 'कितने एकड़ काम हुआ, लिखें।'],
  LEAVE_OVERLAP: ['Leave is already requested for some of these days.', 'इनमें से कुछ दिनों की छुट्टी पहले ही माँगी गई है।'],
  PAST_DATE: ['This day or time has already passed.', 'यह दिन या समय बीत चुका है।'],
  PHONE_KNOWN: ['This phone number is already saved with us. Call the office to connect your account.', 'यह नंबर हमारे पास पहले से है। खाता जोड़ने के लिए दफ़्तर में फ़ोन करें।'],
  ALREADY_EXISTS: ['This is already saved. Check the phone number or the name.', 'यह पहले से सहेजा हुआ है। फ़ोन नंबर या नाम जाँचें।'],
  RESOURCE_BUSY: ['A machine or operator is not free at this time. Nothing was saved. Choose again.', 'कोई मशीन या ऑपरेटर इस समय खाली नहीं है। कुछ सहेजा नहीं गया। फिर चुनें।'],
  WRONG_RESOURCES: ['Choose one of each machine, and an operator.', 'हर तरह की एक मशीन और एक ऑपरेटर चुनें।'],
  BAD_TIME: ['The end must be after the start.', 'ख़त्म होने का समय शुरू के बाद का होना चाहिए।'],
  REASON_REQUIRED: ['Someone asked earlier. Write why this one goes first.', 'किसी और ने पहले माँगा था। इन्हें पहले देने का कारण लिखें।'],
  REFERENCE_USED: ['This UPI reference is already recorded.', 'यह UPI नंबर पहले से दर्ज है।'],
  MACHINE_BOOKED: ['This machine has booked work. Move it first.', 'इस मशीन पर काम बुक है। पहले उसे हटाएँ।'],
  OPERATOR_BOOKED: ['This operator has work on these days. Move it first.', 'इन दिनों ऑपरेटर का काम तय है। पहले उसे हटाएँ।'],
  TOOL_OUT: ['This tool is already with a farmer.', 'यह औज़ार किसी किसान के पास है।'],
  TOOL_IN_REPAIR: ['This tool is being repaired.', 'यह औज़ार मरम्मत में है।'],
  ALREADY_REPORTED: ['This machine is already reported.', 'इस मशीन की सूचना पहले ही दी जा चुकी है।'],
  AMOUNT_CHANGED: ['The amount changed meanwhile. Check the new one and try again.', 'इस बीच रकम बदल गई। नई रकम देखकर फिर कोशिश करें।'],
  NOTHING_TO_PAY: ['This operator has no unpaid work.', 'इस ऑपरेटर का कोई वेतन बाकी नहीं है।'],
  TOO_MANY_REQUESTS: ['You already have 10 open requests. We will call you soon.', 'आपके 10 अनुरोध पहले से खुले हैं। हम जल्द फ़ोन करेंगे।'],
  TIME_TAKEN: ['Someone has just taken this time. Choose another.', 'यह समय अभी किसी और ने ले लिया। दूसरा समय चुनें।'],
  TIME_KEPT: ['This time is kept for farmers who asked earlier. Choose another.', 'यह समय पहले माँगने वाले किसानों के लिए है। दूसरा समय चुनें।'],
  TIME_NOT_OFFERED: ['This time is no longer offered. Choose another.', 'यह समय अब नहीं मिल सकता। दूसरा समय चुनें।'],
  BAD_ACRES: ['This is more than the acres of the field.', 'यह खेत के एकड़ से ज़्यादा है।'],
  BAD_PERIOD: ['The last day cannot be before the first day.', 'आख़िरी दिन पहले दिन से पहले नहीं हो सकता।'],
  PERIOD_TOO_LONG: ['A machine can be hired for up to 92 days.', 'मशीन ज़्यादा से ज़्यादा 92 दिन के लिए मिल सकती है।'],
  TOO_MANY_BOOKINGS: ['You can have 10 booked machines. Please call us for more.', 'आप 10 मशीनें बुक रख सकते हैं। और चाहिए तो हमें फ़ोन करें।'],
  WRONG_STATUS: ['This has already changed. The latest details are shown now.', 'इसमें बदलाव हो चुका है। अब नई जानकारी दिख रही है।'],
  BILL_HAS_PAYMENTS: ['Money was received for this bill. Cancel the payments first.', 'इस बिल पर पैसे मिल चुके हैं। पहले भुगतान रद्द करें।'],
  BILL_CANCELLED: ['This bill is cancelled.', 'यह बिल रद्द है।'],
  GATEWAY_FAILED: ['The payment page did not open. Nothing was paid. Try again.', 'भुगतान का पेज नहीं खुला। कोई पैसा नहीं गया। फिर कोशिश करें।'],
  NOT_PAID: ['This payment could not be confirmed. Call the office if money was taken.', 'इस भुगतान की पुष्टि नहीं हुई। पैसा कट गया हो तो दफ़्तर में फ़ोन करें।'],
  NO_CASH: ['This operator carries no cash now.', 'इस ऑपरेटर के पास अभी नकद नहीं है।'],
  AREA_TOO_SMALL: ['The field must be at least 0.01 acre.', 'खेत कम से कम 0.01 एकड़ का होना चाहिए।'],
  ROWS_TO_CORRECT: ['Nothing was saved. Correct the rows marked in red.', 'कुछ सहेजा नहीं गया। लाल निशान वाली पंक्तियाँ ठीक करें।'],
  METER_JUMP: ['This is much higher than the last reading. Look at the meter again.', 'यह पिछली रीडिंग से बहुत ज़्यादा है। मीटर फिर देखें।'],
  TOO_MANY_ACRES: ['This is more than the size of the field. Check the acres again.', 'यह खेत के आकार से ज़्यादा है। एकड़ फिर देखें।'],
  NOTHING_LEFT: ['Nothing is left for later.', 'बाद के लिए कुछ बाकी नहीं है।'],
  ALREADY_CONTINUED: ['The rest of this work is already booked.', 'बाकी काम पहले से बुक है।'],
  ALREADY_PAID_OUT: ['The operator is already paid for these hours, so they cannot change.', 'इन घंटों का वेतन दिया जा चुका है, इसलिए ये नहीं बदल सकते।'],
  REQUEST_USED: ['This request is already booked for someone else.', 'यह अनुरोध किसी और के लिए बुक हो चुका है।'],
  GROUP_FULL: ['All families of this group are booked.', 'इस समूह के सभी परिवार बुक हो चुके हैं।'],
  SAME_VILLAGE: ['Choose two different villages.', 'दो अलग गाँव चुनें।'],
  BAD_VOICE: ['This file is not a voice note.', 'यह फ़ाइल आवाज़ का संदेश नहीं है।'],
  BIGHA_NOT_SET: ['The bigha size of this district is not set yet. Use acres.', 'इस ज़िले के बीघा का नाप अभी तय नहीं है। एकड़ में लिखें।'],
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
      {detail ? `${language === 'en' ? '' : `${t('Not done:', 'नहीं हुआ:')} `}${detail}` : t(...known)}
    </p>
  )
}

/** Shown until the first answer arrives. */
export function Waiting({ error, reload }: { error: unknown; reload: () => void }) {
  const { t } = useStaff()
  if (!error) {
    return (
      <div role="status">
        <span className="sr-only">{t('Loading…', 'लोड हो रहा है…')}</span>
        <ContentShimmer />
      </div>
    )
  }

  return (
    <Panel>
      <Problem error={error} />
      <div className="mt-4">
        <Button onClick={reload}>{t('Try again', 'फिर कोशिश करें')}</Button>
      </div>
    </Panel>
  )
}
