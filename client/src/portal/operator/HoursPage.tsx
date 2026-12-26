import { useState } from 'react'
import { named, todayInIndia, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { DataTable, Figures, Input, Note, PageHead, Panel, StaffForm } from '../ui'

type Hours = {
  from: string
  to: string
  meter_hours: string
  idle_hours: string
  items: { job_id: number; finished_at: string; status: string; service: string; farmer: string; equipment: string; meter_hours: string; idle_hours: string }[]
}

export function HoursPage() {
  const { t, label } = useStaff()
  const { date } = useDates()
  const today = todayInIndia()
  const [period, setPeriod] = useState({ from: `${today.slice(0, 7)}-01`, to: today })
  const { data, error, reload } = useLoad<Hours>(`/hours?${new URLSearchParams(period)}`)

  return (
    <>
      <PageHead title={t('My hours', 'मेरे घंटे')} body={t('Hours on the meter for finished jobs', 'पूरे हुए कामों के मीटर के घंटे')} />
      <Panel>
        <StaffForm submit={t('Show', 'दिखाएँ')} onSubmit={({ from, to }) => setPeriod({ from, to })}>
          <Input name="from" type="date" label={t('From', 'कब से')} defaultValue={period.from} max={today} />
          <Input name="to" type="date" label={t('To', 'कब तक')} defaultValue={period.to} max={today} hint={t('Up to 92 days.', 'ज़्यादा से ज़्यादा 92 दिन।')} />
        </StaffForm>
      </Panel>
      {!data ? (
        <Waiting error={error} reload={reload} />
      ) : (
        <>
          <Figures
            items={[
              { label: t('Meter hours', 'मीटर के घंटे'), value: data.meter_hours, color: 'bg-sky' },
              { label: t('Hours lost', 'खोया समय'), value: data.idle_hours },
            ]}
          />
          <Panel index={1}>
            <DataTable
              rows={data.items}
              rowKey={(row) => row.job_id}
              columns={[
                { label: t('Farmer', 'किसान'), value: (row) => row.farmer },
                { label: t('Day', 'दिन'), value: (row) => date(row.finished_at) },
                { label: t('Work', 'काम'), value: (row) => `${label(row.service)}, ${row.equipment}` },
                { label: t('Hours', 'घंटे'), value: (row) => row.meter_hours, right: true },
                { label: t('Lost', 'खोया'), value: (row) => row.idle_hours, right: true },
                { label: t('Status', 'स्थिति'), value: (row) => named(row.status), look: 'status' },
              ]}
            />
          </Panel>
        </>
      )}
      <Note>{t('Pay is not shown, because the hourly wage is not decided yet.', 'वेतन नहीं दिखाया गया है, क्योंकि प्रति घंटा दर अभी तय नहीं है।')}</Note>
    </>
  )
}
