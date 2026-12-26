import { useState } from 'react'
import { todayInIndia, useLoad } from '../live'
import { Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { DataTable, Panel, PanelTitle } from '../ui'
import { startOf, type Period } from './period'
import { PeriodTabs } from './PeriodTabs'

type Row = { code: string; kind: string; hours: string; litres: string; litres_per_hour: string | null; expected_litres: string; no_job_litres: string; extra_litres: string; high: boolean }

/** Where did the diesel go? Litres filled against the hours each machine worked. */
export function DieselCheck() {
  const { t } = useStaff()
  const [period, setPeriod] = useState<Period>('week')
  const { data, error, reload } = useLoad<{ machines: Row[] }>(`/reports/diesel?from=${startOf(period, todayInIndia())}`)

  return (
    <Panel index={3}>
      <PanelTitle>{t('Diesel check', 'डीज़ल की जाँच')}</PanelTitle>
      <PeriodTabs value={period} onChange={setPeriod} />
      <div className="mt-4">
        {!data ? (
          <Waiting error={error} reload={reload} />
        ) : data.machines.length === 0 ? (
          <p className="text-sm">{t('No diesel or work in this period.', 'इस समय में न डीज़ल है, न काम।')}</p>
        ) : (
          <DataTable
            rows={data.machines.toSorted((a, b) => Number(b.high) - Number(a.high) || Number(b.extra_litres) - Number(a.extra_litres))}
            rowKey={(row) => row.code}
            highlight={(row) => row.high}
            exportName="diesel-check"
            columns={[
              { label: t('Machine', 'मशीन'), value: (row) => row.code },
              { label: t('Hours worked', 'काम के घंटे'), value: (row) => row.hours, right: true },
              { label: t('Litres filled', 'भरे लीटर'), value: (row) => Number(row.litres), right: true },
              { label: t('Litres an hour', 'लीटर प्रति घंटा'), value: (row) => row.litres_per_hour ?? '-', right: true },
              { label: t('Normal litres', 'सामान्य लीटर'), value: (row) => row.expected_litres, right: true },
              { label: t('Without a job', 'बिना काम दर्ज'), value: (row) => Number(row.no_job_litres), right: true },
              { label: t('Check', 'जाँच'), value: (row) => (row.high ? 'Too much' : 'OK'), look: 'status' },
            ]}
          />
        )}
      </div>
      <p className="mt-3 text-sm text-muted">
        {t('"Too much" means more than 25% above normal. A tank filled for later work can cause it, so look at the week or the season. The owner sets what is normal under Rates & districts.', '"ज़्यादा" मतलब सामान्य से 25% से ऊपर। आगे के काम के लिए भरी टंकी से भी ऐसा दिख सकता है, इसलिए हफ़्ता या सीज़न देखें। सामान्य कितना है, यह मालिक "दर और ज़िले" में तय करते हैं।')}
      </p>
    </Panel>
  )
}
