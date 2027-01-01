import { useDisconnected, usePortalSend } from '../../offline/usePortal'
import { formatMoney } from '../../rates'
import { useSend } from '../live'
import { Problem } from '../liveUi'
import { isHire, meterText, pauseText, photoUrl, quantityText, type Booking, type Job } from '../operator/work'
import { useStaff } from '../staff'
import { Button, Facts, Input, Panel, PanelTitle, StaffForm } from '../ui'

/** Only the farmer reviews and approves finished work. Approving marks the job finished and creates its bill. */
export function ApproveWork({
  booking,
  job,
  onChanged,
  onApproved,
}: {
  booking: Booking
  job: Job
  onChanged: () => void
  onApproved?: (invoiceId?: number) => void
}) {
  const { t, label } = useStaff()
  const { send, busy, failure } = useSend()

  const offline = useDisconnected()
  const queue = usePortalSend(job.id, JSON.stringify([job.id, job.version, job.status, job.billing?.amount]))
  async function answer(action: 'approve' | 'dispute', body: object) {
    if (queue.enabled) return queue.save(action, body, undefined, result => {
      if (action === 'approve' && onApproved) onApproved(result.invoice_id)
      else onChanged()
    })
    const result = await send<{ invoice_id?: number }>(`/jobs/${job.id}/${action}`, body, { version: job.version })
    if (!result) return
    if (action === 'approve' && onApproved) return onApproved(result.invoice_id)
    onChanged()
  }

  return (
    <Panel className="border-t-4 border-t-orange bg-white p-4 sm:p-5">
      <PanelTitle>{t('Is this work and amount right?', 'क्या यह काम और रकम सही है?')}</PanelTitle>
      {job.photo_id && offline && <p>{t('Reconnect to view the field photo.', 'खेत की फ़ोटो देखने के लिए इंटरनेट जोड़ें।')}</p>}
      {job.photo_id && !offline && <img src={photoUrl(job, job.photo_id)} alt={t('The finished field', 'पूरा हुआ खेत')} className="mb-4 max-h-72 rounded-lg border border-ink" />}
      <Facts
        items={[
          [t('Work', 'काम'), label(booking.service)],
          [t('Acres done', 'कितने एकड़'), job.actual_acres],
          [t('Meter', 'मीटर'), meterText(job, label('hours'))],
          [isHire(booking) ? t('Time lost', 'खोया समय') : t('Time lost, not charged', 'खोया समय, पैसा नहीं लगेगा'), `${job.idle_hours} ${job.idle_reason ?? ''}`],
          ...(job.pauses.length ? ([[t('Hours paused, engine off', 'रुके घंटे, इंजन बंद'), pauseText(job, t)]] as [string, string][]) : []),
          [t('Total', 'कुल'), <strong key="total" className="text-xl">{`${quantityText(job.billing!.quantity, job.billing!.basis, label)} × ${formatMoney(job.billing!.rate)} = ${formatMoney(job.billing!.amount)}`}</strong>],
        ]}
      />
      {queue.rows.length ? <p role="status">{t('Answer saved on this device. Waiting for confirmation.', 'जवाब इस डिवाइस पर सहेजा है। पुष्टि बाकी है।')}</p> : <>
      <div className="mt-4">
        <Button disabled={busy || queue.busy} onClick={() => answer('approve', { farmer_confirmed: true })}>
          {t('Yes, it is right', 'हाँ, सही है')}
        </Button>
      </div>
      <div className="mt-6 border-t border-ink/15 pt-4">
        <StaffForm look="danger" submit={t('No, it is wrong', 'नहीं, गलत है')} busy={busy || queue.busy} onSubmit={({ reason }) => answer('dispute', { reason })}>
          <Input name="reason" label={t('If not, what is wrong?', 'अगर नहीं, तो क्या गलत है?')} hint={t('The manager will settle it before a bill is made.', 'बिल बनने से पहले मैनेजर इसे सुलझाएँगे।')} maxLength={500} />
        </StaffForm>
      </div>
      </>}
      <Problem error={failure ?? queue.failure} />
    </Panel>
  )
}
