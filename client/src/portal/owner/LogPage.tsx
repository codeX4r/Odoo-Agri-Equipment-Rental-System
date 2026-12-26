import { useState } from 'react'
import { api } from '../../api'
import { useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import type { Page } from '../operator/work'
import { useStaff } from '../staff'
import { Button, DataTable, PageHead, Panel, SearchBox } from '../ui'
import { nameActivity } from './activityNames'

type Entry = { id: number; action: string; record_id: number | null; detail: string | null; user: string; role: string; at: string }

function Entries({ search }: { search: string }) {
  const { t, label } = useStaff()
  const { when } = useDates()
  const [pages, setPages] = useState(1)
  const { data, error, reload } = useLoad(`activity ${pages} ${search}`, async () => {
    const items: Entry[] = []
    let next: number | null = null
    for (let page = 0; page < pages; page++) {
      const query = new URLSearchParams({ limit: '100', ...(search && { search }), ...(next && { cursor: String(next) }) })
      const answer: Page<Entry> = await api('GET', `/activity?${query}`)
      items.push(...answer.items)
      next = answer.next_cursor
      if (!next) break
    }
    return { items, next }
  })
  if (!data) return <Waiting error={error} reload={reload} />
  if (data.items.length === 0) return <p className="py-4 text-sm">{t('Nothing found.', 'कुछ नहीं मिला।')}</p>

  return (
    <>
      <DataTable
        rows={data.items}
        rowKey={(entry) => entry.id}
        filters={[t('Who', 'किसने')]}
        exportName="activity-log"
        columns={[
          { label: t('What', 'क्या किया'), value: (entry) => t(...nameActivity(entry.action, entry.record_id).words) },
          { label: t('Record', 'रिकॉर्ड'), value: (entry) => nameActivity(entry.action, entry.record_id).record },
          { label: t('Details', 'विवरण'), value: (entry) => entry.detail ?? '-', wrap: true },
          { label: t('Who', 'किसने'), value: (entry) => entry.user },
          { label: t('Role', 'भूमिका'), value: (entry) => label(entry.role[0].toUpperCase() + entry.role.slice(1)) },
          { label: t('Time', 'समय'), value: (entry) => when(entry.at) },
        ]}
      />
      {data.next && (
        <Button look="plain" onClick={() => setPages(pages + 1)}>
          {t('Show more', 'और दिखाएँ')}
        </Button>
      )}
    </>
  )
}

export function LogPage() {
  const { t } = useStaff()
  const [search, setSearch] = useState('')

  return (
    <>
      <PageHead title={t('Activity log', 'गतिविधि लॉग')} body={t('Who changed what, and why. Entries cannot be edited.', 'किसने क्या बदला और क्यों। इसे बदला नहीं जा सकता।')} />
      <Panel index={1}>
        <SearchBox label={t('Search a name, reason or number', 'नाम, कारण या नंबर खोजें')} onSearch={setSearch} />
        <Entries key={search} search={search} />
      </Panel>
    </>
  )
}
