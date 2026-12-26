import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../../api'
import { parsePhone } from '../../requestForm'
import { districtOptions, type District, type FarmerProfile, type FarmerSummary } from '../farmer/farmer'
import { useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Page } from '../operator/work'
import { managerPath, useStaff } from '../staff'
import { Button, DataTable, Input, PageHead, Panel, PanelTitle, StaffForm, TextLink } from '../ui'

function AddFarmer({ onCancel }: { onCancel: () => void }) {
  const { t } = useStaff()
  const navigate = useNavigate()
  const districts = useLoad<{ items: District[] }>('/districts')
  const { send, busy, failure } = useSend()
  if (!districts.data) return <Waiting error={districts.error} reload={districts.reload} />

  return (
    <Panel>
      <PanelTitle>{t('Add farmer', 'किसान जोड़ें')}</PanelTitle>
      <StaffForm
        submit={t('Save farmer', 'किसान सहेजें')}
        busy={busy}
        onCancel={onCancel}
        onSubmit={async ({ name, phone, village, district }) => {
          const saved = await send<FarmerProfile>('/farmers', { name, phone: parsePhone(phone) ?? phone, village, district_id: Number(district) })
          if (saved) navigate(managerPath(`farmers/${saved.id}`))
        }}
      >
        <Input name="name" label={t('Name', 'नाम')} maxLength={100} />
        <Input name="phone" type="tel" label={t('Phone', 'फ़ोन')} hint={t('10 digits. It identifies the farmer.', '10 अंक। इसी से किसान की पहचान होती है।')} />
        <Input name="village" label={t('Village', 'गाँव')} maxLength={100} />
        <Input name="district" label={t('District', 'ज़िला')} options={[{ value: '', label: t('Choose a district', 'ज़िला चुनें') }, ...districtOptions(districts.data.items)]} />
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}

/** The server searches, because there can be more farmers than one answer holds. */
function FarmerList({ search }: { search: string }) {
  const { t } = useStaff()
  const [pages, setPages] = useState(1)
  const { data, error, reload } = useLoad(`farmers ${pages} ${search}`, async () => {
    const items: FarmerSummary[] = []
    let next: number | null = null
    for (let page = 0; page < pages; page++) {
      const query = new URLSearchParams({ limit: '50', ...(search && { search }), ...(next && { cursor: String(next) }) })
      const answer: Page<FarmerSummary> = await api('GET', `/farmers?${query}`)
      items.push(...answer.items)
      next = answer.next_cursor
      if (!next) break
    }
    return { items, next }
  })
  if (!data) return <Waiting error={error} reload={reload} />
  if (data.items.length === 0) return <p role="status" className="py-4 text-sm">{t('No farmer found.', 'कोई किसान नहीं मिला।')}</p>

  return (
    <>
      <DataTable
        rows={data.items}
        rowKey={(farmer) => farmer.id}
        columns={[
          { label: t('Farmer', 'किसान'), value: (farmer) => farmer.name },
          { label: t('Phone', 'फ़ोन'), value: (farmer) => farmer.phone },
          { label: t('Village', 'गाँव'), value: (farmer) => farmer.village },
          { label: t('District', 'ज़िला'), value: (farmer) => farmer.district.name },
          { label: t('Fields', 'खेत'), value: (farmer) => farmer.field_count, right: true },
          { label: t('Acres', 'एकड़'), value: (farmer) => farmer.total_acres, right: true },
        ]}
        actions={(farmer) => <TextLink to={managerPath(`farmers/${farmer.id}`)}>{t('View', 'देखें')}</TextLink>}
      />
      {data.next && (
        <Button look="plain" onClick={() => setPages(pages + 1)}>
          {t('Show more', 'और दिखाएँ')}
        </Button>
      )}
    </>
  )
}

export function FarmersPage() {
  const { t } = useStaff()
  const [adding, setAdding] = useState(false)
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), 300) // wait until the typing stops
    return () => clearTimeout(timer)
  }, [typed])
  const label = t('Search name, phone or village', 'नाम, फ़ोन या गाँव खोजें')

  return (
    <>
      <PageHead title={t('Farmers & fields', 'किसान और खेत')} body={t('The phone number identifies each farmer.', 'हर किसान की पहचान फ़ोन नंबर से।')}>
        {!adding && <Button onClick={() => setAdding(true)}>{t('Add farmer', 'किसान जोड़ें')}</Button>}
      </PageHead>
      {adding && <AddFarmer onCancel={() => setAdding(false)} />}
      <Panel index={1}>
        <input
          type="search"
          aria-label={label}
          placeholder={label}
          value={typed}
          maxLength={100}
          onChange={(event) => setTyped(event.target.value)}
          className="mb-4 min-h-11 w-full rounded-lg border border-ink bg-white px-3 text-base placeholder:text-muted sm:w-72"
        />
        <FarmerList key={search} search={search} />
      </Panel>
    </>
  )
}
