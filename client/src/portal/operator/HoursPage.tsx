import { useState } from 'react'
import { formatMoney } from '../../rates'
import { named, todayInIndia, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import type { Pay } from '../owner/PayPage'
import { useStaff } from '../staff'
import { DataTable, Facts, Figures, Input, Note, PageHead, Panel, PanelTitle, StaffForm } from '../ui'

type Hours = {
  from: string
  to: string
  meter_hours: string
  idle_hours: string
  items: { job_id: number; finished_at: string; status: string; service: string; farmer: string; equipment: string; meter_hours: string; idle_hours: string }[]
}

function MyPay() {
  const { t } = useStaff()
  const { date } = useDates()
  const { data, error, reload } = useLoad<Pay>('/pay')
  if (!data) return <Waiting error={error} reload={reload} />
  const [mine] = data.items

  return (
    <Panel>
      <PanelTitle>{t('My pay', 'मेरा वेतन')}</PanelTitle>
      <Facts
        items={[
          [t('To receive', 'मिलना बाकी'), <strong key="due" className="text-xl">{formatMoney(mine?.amount ?? '0')}</strong>],
          [t('Hours not paid yet', 'जिन घंटों का वेतन बाकी है'), `${mine?.hours ?? 0} × ${formatMoney(data.wage)}`],
          ...data.payouts.slice(0, 5).map((payout) => [t(`Paid on ${date(payout.paid_at)}`, `${date(payout.paid_at)} को मिला`), formatMoney(payout.amount)] as [string, string]),
        ]}
      />
      <Note>{t('Work counts once the farmer agrees or the manager settles it. Hours when the machine was stuck are paid too.', 'किसान की हाँ या मैनेजर के फ़ैसले के बाद काम जुड़ता है। मशीन फँसी रही, उसका भी वेतन है।')}</Note>
    </Panel>
  )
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
      <MyPay />
      <Panel index={1}>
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
    </>
  )
}
