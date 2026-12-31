import { useState } from 'react'
import { useDates } from '../live'
import { useStaff } from '../staff'
import { Button, Input, Note, Panel, PanelTitle, StaffForm, TextButton } from '../ui'
import { BreakdownForm } from './BreakdownForm'
import { hoursSince, openPause, pauseNames, shortStops, type Booking, type Job } from './work'

type Props = { booking: Booking; job: Job | null; broken: boolean; busy: boolean; act: (path: string, body: object) => Promise<boolean>; reload: () => void }

/** Work stands still. After a short stop the operator goes on alone. A long problem goes to the manager, who sends a mechanic. */
export function StopPanel({ booking, job, broken, busy, act, reload }: Props) {
  const { t } = useStaff()
  const { when } = useDates()
  const [choice, setChoice] = useState<'short' | 'long' | null>(null)
  const [reason, setReason] = useState<string>(shortStops[0])
  const machine = booking.meter?.equipment ?? ''
  const pause = openPause(job)

  if (broken) {
    return (
      <Note>
        {t(`The manager knows that ${machine} broke down and will send a mechanic. Stay with the machine and wait for a call.`, `मैनेजर को ${machine} की ख़राबी पता है और वे मैकेनिक भेजेंगे। मशीन के पास रहें और फ़ोन का इंतज़ार करें।`)}{' '}
        {pause && t('You can start again here when the machine is repaired or changed.', 'मशीन ठीक होने या बदलने पर आप यहीं से फिर शुरू कर सकते हैं।')}
      </Note>
    )
  }

  const close = () => setChoice(null)
  const report = (
    <BreakdownForm
      bookingId={booking.id}
      machine={machine}
      onCancel={close}
      onSaved={() => {
        close()
        reload()
      }}
    />
  )

  if (job && pause) {
    return (
      <Panel index={1} className="border-t-4 border-t-orange bg-white p-4 sm:p-5">
        <PanelTitle>{t('Work is paused', 'काम रुका हुआ है')}</PanelTitle>
        <p className="mb-4 text-sm">
          <strong className="font-semibold">{t(...pauseNames[pause.reason])}</strong>
          {pause.note && ` · ${pause.note}`} · {t(`since ${when(pause.started_at)}`, `${when(pause.started_at)} से`)}
        </p>
        <StaffForm key={pause.id} submit={t('Start work again', 'काम फिर शुरू करें')} busy={busy} onSubmit={({ hours }) => act(`/jobs/${job.id}/resume`, { hours })}>
          <Input name="hours" type="number" label={t('How many hours were lost?', 'कितने घंटे ख़राब हुए?')} hint={t('Filled in from the clock. Change it if it is wrong. The farmer does not pay for them.', 'घड़ी से भरा है। ग़लत हो तो बदलें। किसान से इनका पैसा नहीं लगेगा।')} defaultValue={hoursSince(pause.started_at)} min={0.01} max={9999} step={0.01} />
        </StaffForm>
        <div className="mt-4 border-t border-ink/15 pt-3">{choice === 'long' ? report : <TextButton onClick={() => setChoice('long')}>{t('It will take long: tell the manager', 'इसमें देर लगेगी: मैनेजर को बताएँ')}</TextButton>}</div>
      </Panel>
    )
  }

  return (
    <Panel index={1}>
      <PanelTitle>{job ? t('Did the work stop?', 'काम रुक गया?') : t('Is the machine broken?', 'मशीन ख़राब हो गई?')}</PanelTitle>
      {choice === 'long' ? (
        report
      ) : choice === 'short' && job ? (
        <StaffForm submit={t('Pause the work', 'काम रोकें')} busy={busy} onCancel={close} onSubmit={async ({ reason, note }) => {
          if (await act(`/jobs/${job.id}/pause`, { reason, ...(note && { note }) })) close()
        }}>
          <Input name="reason" label={t('Why did it stop?', 'काम क्यों रुका?')} value={reason} onChange={setReason} options={shortStops.map((value) => ({ value, label: t(...pauseNames[value]) }))} />
          <Input name="note" label={reason === 'other' ? t('What happened?', 'क्या हुआ?') : t('Note (optional)', 'नोट (ज़रूरी नहीं)')} maxLength={500} optional={reason !== 'other'} />
        </StaffForm>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {job && (
            <div>
              <p className="mb-3 text-sm">{t('Rain or another short stop of an hour or two. You start again yourself, without asking the manager.', 'बारिश या एक-दो घंटे की छोटी रुकावट। आप ख़ुद फिर शुरू करेंगे, मैनेजर से पूछना ज़रूरी नहीं।')}</p>
              <Button look="plain" onClick={() => setChoice('short')}>
                {t('Short stop', 'थोड़ी देर की रुकावट')}
              </Button>
            </div>
          )}
          <div>
            <p className="mb-3 text-sm">{t('The machine does not work, or another problem that takes long. The manager sends a mechanic.', 'मशीन नहीं चल रही, या कोई और लंबी समस्या। मैनेजर मैकेनिक भेजेंगे।')}</p>
            <Button look="danger" onClick={() => setChoice('long')}>
              {t('Tell the manager', 'मैनेजर को बताएँ')}
            </Button>
          </div>
        </div>
      )}
    </Panel>
  )
}
