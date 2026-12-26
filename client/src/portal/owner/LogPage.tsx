import { useStaff } from '../staff'
import { DataTable, PageHead, Panel } from '../ui'

export function LogPage() {
  const { data, t, day } = useStaff()

  return (
    <>
      <PageHead title={t('Activity log', 'गतिविधि लॉग')} body={t('Who changed what, and why. Entries cannot be edited.', 'किसने क्या बदला और क्यों। इसे बदला नहीं जा सकता।')} />
      <Panel index={1}>
        <DataTable
          rows={data.log}
          rowKey={(entry) => data.log.length - data.log.indexOf(entry)}
          search={t('Search booking or bill', 'बुकिंग या बिल खोजें')}
          filters={[t('User', 'किसने'), t('Action', 'क्या किया')]}
          exportName="activity-log"
          columns={[
            { label: t('Action', 'क्या किया'), value: (entry) => t(...entry.action) },
            { label: t('Time', 'समय'), value: (entry) => day(entry.time) },
            { label: t('User', 'किसने'), value: (entry) => entry.user },
            { label: t('Record', 'रिकॉर्ड'), value: (entry) => entry.record },
            { label: t('Details', 'विवरण'), value: (entry) => entry.details || '-', wrap: true },
          ]}
        />
      </Panel>
    </>
  )
}
