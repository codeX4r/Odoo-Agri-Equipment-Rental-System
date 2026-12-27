import { useState, type ChangeEvent } from 'react'
import { useParams } from 'react-router'
import { formatMoney, formatRupees } from '../../rates'
import { fieldText } from '../farmer/farmer'
import { PayOnline } from '../farmer/PayOnline'
import { named, useDates, useLoad, useRefresh, useSend } from '../live'
import { ApiError } from '../../api'
import { Problem, Waiting } from '../liveUi'
import { PauseList } from '../PauseList'
import { useStaff } from '../staff'
import { Button, Facts, Input, Note, PageHead, Panel, PanelTitle, StaffForm, Status, TextLink } from '../ui'
import { CollectCash } from './CollectCash'
import { DieselForm } from './DieselForm'
import { StopPanel } from './StopPanel'
import { isHire, machinesOf, meterText, openPause, pauseText, photoUrl, quantityText, smallJpeg, type Job, type Work } from './work'

/** One job from start to the farmer's answer. Each step appears when the one before is saved. */
export function WorkPage() {
  const { id } = useParams()
  const { t, label } = useStaff()
  const { when } = useDates()
  const { data, error, reload } = useLoad<Work>(`/bookings/${id}/work`)
  useRefresh(reload) // notices a repaired machine
  const { send, busy, failure } = useSend()
  const [meterEnd, setMeterEnd] = useState('')
  const [acres, setAcres] = useState<string | null>(null)
  const [last, setLast] = useState<{ path: string; body: object } | null>(null) // to send again after a second look
  const [badPhoto, setBadPhoto] = useState(false)
  if (!data) return <Waiting error={error} reload={reload} />

  const { booking, job, bill, broken } = data
  const { farmer, field, meter } = booking
  const worked = job && meterEnd ? Math.round((Number(meterEnd) - Number(job.meter_start)) * 100) / 100 : 0
  const pause = openPause(job)
  const isWaiting = !!pause && !broken // everything else comes after starting again
  const photo = job && (job.photo_id ?? job.photos.at(-1)?.id)

  /** Loads the job again afterwards. After a failure too, because it may have changed on another phone. */
  async function act(path: string, body: object) {
    setLast({ path, body })
    await send(path, body, { version: job?.version })
    reload()
  }

  async function addPhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    if (!file || !job) return
    setBadPhoto(false)
    try {
      await act(`/jobs/${job.id}/photos`, { filename: 'field.jpg', content_base64: await smallJpeg(file) })
    } catch {
      setBadPhoto(true)
    }
    input.value = '' // so the same photo can be chosen again
  }

  const partDone = !isHire(booking) && Number(acres ?? field.area_acres) < Number(field.area_acres)
  const needsLook = failure instanceof ApiError && ['METER_JUMP', 'TOO_MANY_ACRES'].includes(failure.code) ? failure.code : null

  const finish = (job: Job, values: Record<string, string>) =>
    act(`/jobs/${job.id}/finish`, {
      meter_end: values.meter_end,
      idle_hours: values.idle_hours,
      actual_acres: values.actual_acres,
      photo_id: photo,
      ...(values.idle_reason && { idle_reason: values.idle_reason }),
      ...(values.note && { note: values.note }),
      ...(values.rest === 'later' && { rest_later: true }),
    })

  return (
    <>
      <PageHead title={t(`Job for ${farmer.name}`, `${farmer.name} का काम`)} body={`${label(booking.service)} · ${farmer.village}`}>
        <Status value={pause ? 'Paused' : named(job?.status ?? booking.status)} />
      </PageHead>
      <Problem error={failure ?? error} />
      {needsLook && last && (
        <Button look="plain" disabled={busy} onClick={() => act(last.path, { ...last.body, checked: true })}>
          {needsLook === 'METER_JUMP' ? t('I looked again. The meter really shows this.', 'मैंने फिर देखा। मीटर पर यही है।') : t('I checked again. The acres are right.', 'मैंने फिर देखा। एकड़ सही हैं।')}
        </Button>
      )}

      <Panel>
        <PanelTitle
          action={
            <a href={`tel:+91${farmer.phone}`} className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">
              {t('Call farmer', 'किसान को फ़ोन करें')}
            </a>
          }
        >
          {t('Work', 'काम')}
        </PanelTitle>
        <Facts
          items={[
            [t('Field', 'खेत'), `${fieldText(field, label)}, ${field.area_acres} ${t('acres', 'एकड़')}`],
            [t('Machines', 'मशीनें'), machinesOf(booking)],
            [t('Leave yard by', 'यार्ड से निकलें'), when(booking.leave_at)],
            [t('Start', 'शुरू'), when(booking.start_at)],
            ...(isHire(booking) ? ([[t('Last day', 'आख़िरी दिन'), when(booking.end_at)]] as [string, string][]) : []),
          ]}
        />
      </Panel>

      {!job && booking.status === 'scheduled' && (
        <Panel index={1}>
          <PanelTitle>{t('Start work', 'काम शुरू करें')}</PanelTitle>
          <StaffForm submit={t('Start work', 'काम शुरू करें')} busy={busy} onSubmit={({ meter_start }) => act(`/bookings/${booking.id}/jobs`, { meter_start })}>
            <Input
              name="meter_start"
              type="number"
              label={t(`Hours on the meter of ${meter?.equipment ?? 'the machine'}`, `${meter?.equipment ?? 'मशीन'} के मीटर पर घंटे`)}
              hint={meter?.last_reading ? t(`Last reading: ${meter.last_reading}`, `पिछली रीडिंग: ${meter.last_reading}`) : undefined}
              min={0}
              max={9999999}
              step={0.01}
            />
          </StaffForm>
        </Panel>
      )}

      {(booking.status === 'scheduled' || booking.status === 'in_progress') && (!job || job.status === 'running') && <StopPanel booking={booking} job={job} broken={broken} busy={busy} act={act} reload={reload} />}

      {job && job.pauses.some(({ ended_at }) => ended_at) && (
        <Panel index={1}>
          <PanelTitle>{t('Lost time', 'खोया समय')}</PanelTitle>
          <PauseList pauses={job.pauses.filter(({ ended_at }) => ended_at)} />
        </Panel>
      )}

      {job && !isWaiting && (
        <Panel index={1}>
          <PanelTitle>{t('Photo of the finished field', 'पूरे हुए खेत की फ़ोटो')}</PanelTitle>
          {photo ? (
            <img src={photoUrl(job, photo)} alt={t('The finished field', 'पूरा हुआ खेत')} className="max-h-80 rounded-lg border border-ink" />
          ) : (
            <p className="text-sm">{t('Needed before you can finish.', 'काम पूरा करने से पहले ज़रूरी है।')}</p>
          )}
          {job.status === 'running' && (
            <label className="mt-4 block text-sm font-semibold">
              {busy ? t('Please wait…', 'कृपया रुकें…') : photo ? t('Take another photo', 'दूसरी फ़ोटो लें') : t('Take a photo', 'फ़ोटो लें')}
              <input type="file" accept="image/*" capture="environment" disabled={busy} onChange={addPhoto} className="mt-2 block min-h-11 w-full text-sm" />
            </label>
          )}
          {badPhoto && (
            <p role="alert" className="mt-2 text-sm font-semibold text-error">
              {t('This photo could not be read. Take another one.', 'यह फ़ोटो पढ़ी नहीं जा सकी। दूसरी लें।')}
            </p>
          )}
        </Panel>
      )}

      {job?.status === 'running' && photo && !isWaiting && (
        <Panel index={2}>
          <PanelTitle>{t('Finish work', 'काम पूरा करें')}</PanelTitle>
          {!farmer.has_account && <p className="mb-4 text-sm">{t('This farmer has no account, so no approval is needed. Show them the numbers, because the bill is made at once.', 'इस किसान का खाता नहीं है, इसलिए मंज़ूरी नहीं चाहिए। उन्हें अंक दिखा दें, क्योंकि बिल तुरंत बनता है।')}</p>}
          <StaffForm submit={farmer.has_account ? t('Send to farmer for approval', 'मंज़ूरी के लिए किसान को भेजें') : t('Finish and make the bill', 'काम पूरा करें और बिल बनाएँ')} busy={busy} onSubmit={(values) => finish(job, values)}>
            <Input name="meter_end" type="number" label={t('Hours on the meter now', 'अब मीटर पर घंटे')} value={meterEnd} onChange={setMeterEnd} hint={t(`Started at ${job.meter_start}`, `शुरू में ${job.meter_start}`) + (worked > 0 ? t(`. That is ${worked} hours of work.`, `। यानी ${worked} घंटे काम।`) : '')} min={Number(job.meter_start)} max={9999999} step={0.01} />
            <Input name="actual_acres" type="number" label={t('Acres done', 'कितने एकड़ हुए')} value={acres ?? field.area_acres} onChange={setAcres} hint={t(`The field is ${field.area_acres} acres.`, `खेत ${field.area_acres} एकड़ का है।`)} min={0} max={999999} step={0.01} />
            {partDone && (
              <Input
                name="rest"
                label={t('And the rest of the field?', 'बाकी खेत का क्या?')}
                options={[
                  { value: '', label: t('Nothing more to do', 'और कुछ नहीं करना') },
                  { value: 'later', label: t('Do it later, at the same place in the queue', 'बाद में करेंगे, कतार में वही नंबर') },
                ]}
                optional
              />
            )}
            <Input name="idle_hours" type="number" label={t('Hours lost (stuck, waiting)', 'खोया समय, घंटे (फँसे, इंतज़ार)')} hint={t('Only while the engine was running. Paused time is saved already.', 'सिर्फ़ जब इंजन चालू था। रुका हुआ समय पहले से दर्ज है।')} defaultValue="0" min={0} step={0.01} />
            <Input name="idle_reason" label={t('Why was time lost?', 'समय क्यों खोया?')} hint={t('Needed when time was lost.', 'समय खोने पर ज़रूरी है।')} maxLength={500} optional />
            <Input name="note" label={t('Note (optional)', 'नोट (ज़रूरी नहीं)')} maxLength={500} optional />
          </StaffForm>
        </Panel>
      )}

      {job?.status === 'running' && (
        <Panel index={3}>
          <PanelTitle>{t('Could not do any work?', 'कोई काम नहीं हो पाया?')}</PanelTitle>
          <p className="mb-4 text-sm">{t('Use this only when nothing could be done and you are going back. The farmer pays nothing and keeps the place in the queue. Your hours are paid.', 'इसे तभी चुनें जब कुछ भी काम न हो पाए और आप वापस जा रहे हों। किसान से पैसा नहीं लगेगा और उनका नंबर वही रहेगा। आपके घंटों का वेतन मिलेगा।')}</p>
          <StaffForm look="danger" submit={t('Stop this work', 'यह काम रोकें')} busy={busy} onSubmit={({ stop_meter, stop_reason }) => act(`/jobs/${job.id}/stop`, { meter_end: stop_meter, reason: stop_reason })}>
            <Input name="stop_meter" type="number" label={t('Hours on the meter now', 'अब मीटर पर घंटे')} hint={t(`Started at ${job.meter_start}`, `शुरू में ${job.meter_start}`)} min={Number(job.meter_start)} max={9999999} step={0.01} />
            <Input name="stop_reason" label={t('What happened?', 'क्या हुआ?')} maxLength={500} />
          </StaffForm>
        </Panel>
      )}

      {job?.status === 'stopped' && <Note>{t('This work was stopped. It is back in the queue and the manager will plan it again.', 'यह काम रोक दिया गया है। यह फिर कतार में है और मैनेजर नया समय देंगे।')}</Note>}

      {job?.billing && job.status !== 'stopped' && (
        <Panel index={2}>
          <PanelTitle>{t('Work and amount', 'काम और रकम')}</PanelTitle>
          <Facts
            items={[
              [t('Meter', 'मीटर'), meterText(job, label('hours'))],
              [isHire(booking) ? t('Hours lost', 'खोया समय') : t('Hours lost, not charged', 'खोया समय, पैसा नहीं लगेगा'), `${job.approved_idle_hours ?? job.idle_hours}${job.idle_reason ? ` (${job.idle_reason})` : ''}`],
              ...(job.pauses.length ? ([[t('Hours paused, engine off', 'रुके घंटे, इंजन बंद'), pauseText(job, t)]] as [string, string][]) : []),
              [t('Acres done', 'एकड़'), job.actual_acres],
              ...(isHire(booking) ? ([[t('Hired for', 'किराए का समय'), quantityText(job.billing.quantity, job.billing.basis, label)]] as [string, string][]) : []),
              [t('Rate', 'दर'), `${formatRupees(Number(job.billing.rate))} / ${label(job.billing.basis)}`],
              [t('Total', 'कुल'), <strong key="total" className="text-xl">{formatRupees(Number(job.billing.amount))}</strong>],
            ]}
          />
        </Panel>
      )}

      {job?.status === 'awaiting_approval' && (
        <Note>
          {t(
            `Waiting for ${farmer.name} to approve this work in the farmer portal. It will be marked finished once they approve.`,
            `${farmer.name} के किसान पोर्टल से मंज़ूरी का इंतज़ार है। मंज़ूरी मिलते ही काम पूरा माना जाएगा।`,
          )}
        </Note>
      )}
      {job?.status === 'disputed' && (
        <Note>
          {t('The farmer did not agree. The manager will settle it.', 'किसान सहमत नहीं हुए। मैनेजर इसे सुलझाएँगे।')} “{job.dispute_reason}”
        </Note>
      )}
      {job && (job.status === 'approved' || job.status === 'invoiced') && bill && (
        <Panel index={2}>
          <PanelTitle>{t('Bill status', 'बिल की स्थिति')}</PanelTitle>
          <Facts
            items={[
              [t('Bill', 'बिल'), `INV-${bill.id}`],
              [t('Total', 'कुल'), formatMoney(bill.total)],
              [t('Paid', 'मिले'), formatMoney(bill.paid)],
              [t('Left to pay', 'देना बाकी'), <strong key="balance">{formatMoney(bill.balance)}</strong>],
            ]}
          />
          {Number(bill.balance) === 0 ? (
            <Note>{t('This work is fully paid.', 'इस काम का पूरा पैसा मिल गया।')}</Note>
          ) : (
            <>
              <CollectCash jobId={job.id} balance={bill.balance} onSaved={reload} />
              {!farmer.has_account && <p className="mt-4 text-sm text-muted">{t('What is not paid now stays on the farmer\'s bill, and the office sends a reminder on WhatsApp.', 'जो अभी नहीं मिला वह किसान के बिल में बाकी रहेगा, और दफ़्तर WhatsApp पर याद दिलाएगा।')}</p>}
            </>
          )}
        </Panel>
      )}
      {bill && data.online_payment && Number(bill.balance) > 0 && <PayOnline key={bill.balance} bill={bill} isOpen path="/online-payments" onPaid={reload} />}
      {(job?.status === 'approved' || job?.status === 'invoiced') && (
        <Note>
          {job.approval_basis === 'no_account' ? t('This job is finished and billed.', 'यह काम पूरा हो गया है और बिल बन गया है।') : t('This job is approved and finished.', 'यह काम मंज़ूर और पूरा हो गया है।')} <TextLink to="/portal/operator">{t('My jobs', 'मेरे काम')}</TextLink>
        </Note>
      )}
      {job && <DieselForm target={{ job_id: job.id }} title={t('Diesel for this job', 'इस काम का डीज़ल')} />}
    </>
  )
}
