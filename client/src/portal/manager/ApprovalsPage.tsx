import { useState } from 'react'
import { api } from '../../api'
import { formatRupees } from '../../rates'
import { useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { canTakeBack, type Leave } from '../operator/leave'
import { meterText, photoUrl, type Booking, type Job, type Page, type Work } from '../operator/work'
import { useStaff } from '../staff'
import { DataTable, Facts, Input, Note, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'

/** A disputed job keeps its booking in progress, so only those need a look. */
async function loadDisputes() {
  const { items } = await api<Page<Booking>>('GET', '/bookings?status=in_progress&limit=100')
  const works = await Promise.all(items.map(({ id }) => api<Work>('GET', `/bookings/${id}/work`)))
  return works.filter((work): work is Work & { job: Job } => work.job?.status === 'disputed')
}

/** Real answers to operators, saved on the server. */
export function ApprovalsPage() {
  const { t, label } = useStaff()
  const { date } = useDates()
  const leaves = useLoad<Page<Leave>>('/leave?status=pending&limit=100')
  const approved = useLoad<Page<Leave>>('/leave?status=approved&limit=100')
  const disputes = useLoad('disputes', loadDisputes)
  const { send, busy, failure } = useSend()
  const [done, setDone] = useState('')

  async function answer(path: string, body: unknown, message: string, version?: number) {
    setDone('')
    if (await send(path, body, { version })) setDone(message)
    leaves.reload()
    approved.reload()
    disputes.reload()
  }
  const away = approved.data?.items.filter(canTakeBack) ?? []

  if (!leaves.data || !disputes.data) {
    return (
      <Waiting
        error={leaves.error ?? disputes.error}
        reload={() => {
          leaves.reload()
          disputes.reload()
        }}
      />
    )
  }

  return (
    <>
      <PageHead title={t('Leave & disputes', 'छुट्टी और विवाद')} body={t('Requests from operators', 'ऑपरेटरों के अनुरोध')} />
      <Note>{t('These are real records and your answers are saved.', 'ये असली रिकॉर्ड हैं और आपके जवाब सहेजे जाते हैं।')}</Note>
      <div role="status">{done && <Note>{done}</Note>}</div>
      <Problem error={failure} />
      <Panel>
        <PanelTitle>{t('Leave requests', 'छुट्टी के अनुरोध')}</PanelTitle>
        <DataTable
          rows={leaves.data.items}
          rowKey={(leave) => leave.id}
          columns={[
            { label: t('Operator', 'ऑपरेटर'), value: (leave) => leave.operator },
            { label: t('Days', 'दिन'), value: (leave) => `${date(leave.from_date)} - ${date(leave.to_date)}` },
            { label: t('Reason', 'कारण'), value: (leave) => leave.reason, wrap: true },
          ]}
          actions={(leave) => (
            <>
              <TextButton onClick={() => answer(`/leave/${leave.id}/approve`, {}, t('Leave approved.', 'छुट्टी मंज़ूर हुई।'))}>{t('Approve', 'मंज़ूर करें')}</TextButton>
              <TextButton onClick={() => answer(`/leave/${leave.id}/reject`, {}, t('Leave refused.', 'छुट्टी नामंज़ूर हुई।'))}>{t('Refuse', 'नामंज़ूर करें')}</TextButton>
            </>
          )}
        />
      </Panel>
      {away.length > 0 && (
        <Panel index={1}>
          <PanelTitle>{t('Approved leave', 'मंज़ूर छुट्टी')}</PanelTitle>
          <DataTable
            rows={away}
            rowKey={(leave) => leave.id}
            columns={[
              { label: t('Operator', 'ऑपरेटर'), value: (leave) => leave.operator },
              { label: t('Days', 'दिन'), value: (leave) => `${date(leave.from_date)} - ${date(leave.to_date)}` },
            ]}
            actions={(leave) => <TextButton onClick={() => answer(`/leave/${leave.id}/cancel`, {}, t('The operator can be booked again.', 'ऑपरेटर को फिर काम दे सकते हैं।'))}>{t('Back at work', 'काम पर लौटे')}</TextButton>}
          />
        </Panel>
      )}
      {disputes.data.length === 0 && <Panel index={1}>{t('No disputed work.', 'कोई विवाद नहीं है।')}</Panel>}
      {disputes.data.map(({ booking, job }) => (
        <Panel key={job.id} index={1}>
          <PanelTitle>
            {t('Disputed work', 'विवाद')}: {booking.farmer.name}
          </PanelTitle>
          <Facts
            items={[
              [t('Farmer says', 'किसान ने कहा'), job.dispute_reason],
              [t('Work', 'काम'), `${label(booking.service)}, ${booking.meter?.equipment ?? ''}`],
              [t('Meter', 'मीटर'), meterText(job, label('hours'))],
              [t('Acres done', 'एकड़'), job.actual_acres],
              [t('Hours lost, as reported', 'बताया गया खोया समय'), `${job.idle_hours} ${job.idle_reason ?? ''}`],
              [t('Amount now', 'अभी की रकम'), formatRupees(Number(job.billing?.amount))],
            ]}
          />
          {job.photo_id && <img src={photoUrl(job, job.photo_id)} alt={t('The finished field', 'पूरा हुआ खेत')} className="my-4 max-h-64 rounded-lg border border-ink" />}
          <StaffForm
            submit={t('Settle and approve', 'सुलझाएँ और मंज़ूर करें')}
            busy={busy}
            onSubmit={({ idle_hours, actual_acres, reason }) => answer(`/jobs/${job.id}/resolve-dispute`, { idle_hours, actual_acres, reason }, t('Dispute settled.', 'विवाद सुलझ गया।'), job.version)}
          >
            <Input name="idle_hours" type="number" label={t('Hours not to charge', 'जिन घंटों का पैसा नहीं लगेगा')} defaultValue={job.idle_hours ?? 0} min={0} step={0.01} />
            <Input name="actual_acres" type="number" label={t('Acres agreed', 'तय एकड़')} defaultValue={job.actual_acres ?? 0} min={0} step={0.01} />
            <Input name="reason" label={t('What was agreed?', 'क्या तय हुआ?')} maxLength={500} />
          </StaffForm>
        </Panel>
      ))}
    </>
  )
}
