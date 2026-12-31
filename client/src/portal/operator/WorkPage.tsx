import { useField, useFieldSend } from '../../offline/useField'
import { ended, snapshot } from '../../offline/database'
import { LocalPhoto } from '../../offline/SyncStatus'
import { useState, type ChangeEvent } from 'react'
import { useParams } from 'react-router'
import { formatMoney, formatRupees } from '../../rates'
import { fieldText } from '../farmer/farmer'
import { named, useDates, useLoad, useRefresh } from '../live'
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
  const sync = useField()
  const entries = sync?.rows.filter(e => e.booking === Number(id)) ?? []
  const cached = sync?.list.find(w => w.booking.id === Number(id))
  const online = !sync || (sync.connection === 'online' && !entries.length)
  const live = useLoad<Work>(`/bookings/${id}/work`, undefined, online)
  const reload = live.reload
  useRefresh(() => { if (online) reload() })
  const denied = live.error instanceof ApiError && [403,404].includes(live.error.status)
  const same = cached && live.data && snapshot(cached) === snapshot(live.data)
  const serverIsNewer = live.data && (live.data.job?.version ?? 0) > (cached?.job?.version ?? 0)
  const data = !online ? cached : denied ? undefined : same || serverIsNewer ? live.data : cached ?? live.data
  const error = online ? live.error : sync?.connection === 'checking' || cached ? undefined : new ApiError('UNREACHABLE')
  const { send, busy, failure } = useFieldSend(data)
  const [meterEnd, setMeterEnd] = useState('')
  const [acres, setAcres] = useState<string | null>(null)
  const [last, setLast] = useState<{ path: string; body: object } | null>(null) // to send again after a second look
  const [compressing, setCompressing] = useState(false)
  const [badPhoto, setBadPhoto] = useState(false)
  if (!data) return <Waiting error={error} reload={online ? reload : () => sync?.wake(true)} />

  const { booking, job, bill, broken } = data
  const { farmer, field, meter } = booking
  const worked = job && meterEnd ? Math.round((Number(meterEnd) - Number(job.meter_start)) * 100) / 100 : 0
  const pause = openPause(job)
  const isWaiting = !!pause || (broken && job?.status === 'running') // everything else comes after starting again
  const photo = job && (job.photo_id ?? job.photos.at(-1)?.id)

  async function act(path: string, body: object, blob?: Blob) {
    if (!sync) setLast({ path, body })
    const saved = await send(path, body, blob)
    if (!sync) reload()
    return !!saved
  }

  async function addPhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    if (!file || !job) return
    setCompressing(true)
    setBadPhoto(false)
    try {
      await act(`/jobs/${job.id}/photos`, { filename: 'field.jpg' }, await smallJpeg(file))
    } catch {
      setBadPhoto(true)
    }
    setCompressing(false)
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
        {entries.length ? <span>{t('Saved on this device · pending', 'इस डिवाइस पर सहेजा गया · बाकी')}</span> : <Status value={pause ? 'Paused' : named(job?.status ?? booking.status)} />}
      </PageHead>
      <Problem error={failure ?? error} />
      {ended(entries) && <Note>{entries.some(e => e.action === 'breakdowns')
        ? t('Report pending. Call the manager now. Do not use this machine.', 'रिपोर्ट बाकी है। अभी मैनेजर को फ़ोन करें। मशीन न चलाएँ।')
        : t('Waiting for server confirmation. Do not submit again.', 'सर्वर से पुष्टि बाकी है। दोबारा न भेजें।')}</Note>}
      {needsLook && last && (
        <Button look="plain" disabled={busy} onClick={() => act(last.path, { ...last.body, checked: true })}>
          {needsLook === 'METER_JUMP' ? t('I looked again. The meter really shows this.', 'मैंने फिर देखा। मीटर पर यही है।') : t('I checked again. The acres are right.', 'मैंने फिर देखा। एकड़ सही हैं।')}
        </Button>
      )}

      <Panel>
        <PanelTitle
          action={
            farmer.phone && <a href={`tel:+91${farmer.phone}`} className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">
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

      {!ended(entries) && !entries.some(e => e.state === 'conflict') && <>
      {!job && !broken && booking.status === 'scheduled' && (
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
          {photo && photo < 0 && sync ? <LocalPhoto db={sync.db} photoKey={entries.find(e => e.seq === -photo)?.key} /> : photo && !online ? <p>{t('Photo already uploaded', 'फ़ोटो पहले भेजी गई')}</p> : photo ? (
            <img src={photoUrl(job, photo)} alt={t('The finished field', 'पूरा हुआ खेत')} className="max-h-80 rounded-lg border border-ink" />
          ) : (
            <p className="text-sm">{t('Needed before you can finish.', 'काम पूरा करने से पहले ज़रूरी है।')}</p>
          )}
          {job.status === 'running' && (
            <label className="mt-4 block text-sm font-semibold">
              {busy ? t('Please wait…', 'कृपया रुकें…') : photo ? t('Take another photo', 'दूसरी फ़ोटो लें') : t('Take a photo', 'फ़ोटो लें')}
              <input type="file" accept="image/*" capture="environment" disabled={busy || compressing} onChange={addPhoto} className="mt-2 block min-h-11 w-full text-sm" />
            </label>
          )}
          {badPhoto && (
            <p role="alert" className="mt-2 text-sm font-semibold text-error">
              {t('This photo could not be read. Take another one.', 'यह फ़ोटो पढ़ी नहीं जा सकी। दूसरी लें।')}
            </p>
          )}
        </Panel>
      )}

      {job?.status === 'running' && photo && !isWaiting && !compressing && (
        <Panel index={2}>
          <PanelTitle>{t('Finish work', 'काम पूरा करें')}</PanelTitle>
          <StaffForm submit={t('Send to farmer for approval', 'मंज़ूरी के लिए किसान को भेजें')} busy={busy} onSubmit={(values) => finish(job, values)}>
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
            <CollectCash jobId={job.id} balance={bill.balance} onSaved={reload} />
          )}
        </Panel>
      )}
      {(job?.status === 'approved' || job?.status === 'invoiced') && (
        <Note>
          {t('This job is approved and finished.', 'यह काम मंज़ूर और पूरा हो गया है।')} <TextLink to="/portal/operator">{t('My jobs', 'मेरे काम')}</TextLink>
        </Note>
      )}
      {job && <DieselForm work={data} target={{ job_id: job.id }} title={t('Diesel for this job', 'इस काम का डीज़ल')} />}
      </>}
    </>
  )
}
