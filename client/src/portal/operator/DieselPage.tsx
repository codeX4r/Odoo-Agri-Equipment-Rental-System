import { useEffect, useEffectEvent } from 'react'
import { useAssigned, useField } from '../../offline/useField'
import { useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { DataTable, Note, PageHead, Panel, PanelTitle } from '../ui'
import { DieselForm, type Fill } from './DieselForm'
import type { Page } from './work'

export function DieselPage() {
  const field = useField()
  const { t } = useStaff()
  const { when } = useDates()
  const fills = useLoad<Page<Fill>>('/fuel?limit=50', undefined, !field || field.connection === 'online')
  const reload = useEffectEvent(fills.reload)
  const lastUpload = field?.last
  useEffect(() => {
    if (lastUpload) reload()
  }, [lastUpload])

  const running = useAssigned('/bookings?status=in_progress&limit=100')
  const scheduled = useAssigned('/bookings?status=scheduled&limit=100')
  if ((!field && !fills.data) || !running.data || !scheduled.data) {
    return <Waiting error={fills.error ?? running.error ?? scheduled.error} reload={() => [fills, running, scheduled].forEach(({ reload }) => reload())} />
  }

  // The server accepts only machines the operator is booked to use.
  const machines = new Map([...running.data.items, ...scheduled.data.items].flatMap(({ meter }) => (meter ? [[meter.equipment_id, meter.equipment] as const] : [])))

  return (
    <>
      <PageHead title={t('Diesel', 'डीज़ल')} body={t('For one job, add it on the job page instead.', 'किसी एक काम का डीज़ल उस काम के पेज पर लिखें।')} />
      {machines.size > 0 ? (
        <DieselForm title={t('New fill', 'नया डीज़ल')} machines={[...machines].map(([id, code]) => ({ value: String(id), label: code }))} onSaved={fills.reload} />
      ) : (
        <Note>{t('You have no machine booked now.', 'अभी आपके नाम कोई मशीन बुक नहीं है।')}</Note>
      )}
      {fills.data && <Panel index={1}>
        <PanelTitle>{t('My latest fills', 'मेरे पिछले डीज़ल')}</PanelTitle>
        <DataTable
          rows={fills.data.items}
          rowKey={(fill) => fill.id}
          columns={[
            { label: t('Machine', 'मशीन'), value: (fill) => fill.equipment },
            { label: t('Time', 'समय'), value: (fill) => when(fill.filled_at) },
            { label: t('Job', 'काम'), value: (fill) => (fill.job_id ? `J-${fill.job_id}` : t('No job', 'कोई काम नहीं')) },
            { label: t('Litres', 'लीटर'), value: (fill) => fill.litres, right: true },
            { label: t('Cost', 'रुपये'), value: (fill) => Number(fill.cost), look: 'money' },
          ]}
        />
      </Panel>}
    </>
  )
}
