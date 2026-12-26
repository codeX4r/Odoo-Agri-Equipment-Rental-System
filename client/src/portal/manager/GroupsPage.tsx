import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../../api'
import { PillLink } from '../../components/PillLink'
import { formatMoney } from '../../rates'
import type { FarmerSummary } from '../farmer/farmer'
import { named, useDates, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import type { Page } from '../operator/work'
import { managerPath, useStaff } from '../staff'
import { Button, DataTable, Facts, Input, Note, PageHead, Panel, PanelTitle, StaffForm, Tabs, TextLink } from '../ui'
import { GroupMembers } from './GroupMembers'
import { services, type Group, type Rate, type Request } from './office'

/** The contact is a saved farmer, found by the number they called from. */
function NewGroup({ requestId, onSaved, onCancel }: { requestId: string | null; onSaved: (group: Group) => void; onCancel: () => void }) {
  const { t, label } = useStaff()
  const { send, busy, failure } = useSend()
  const [missing, setMissing] = useState(false)
  const request = useLoad(`group request ${requestId}`, () => (requestId ? api<Request>('GET', `/requests/${requestId}`) : Promise.resolve(null)))
  if (request.data === undefined) return <Waiting error={request.error} reload={request.reload} />

  async function add({ name, phone, families, service, rate }: Record<string, string>) {
    const digits = phone.replace(/\D/g, '').slice(-10)
    const { items } = await api<Page<FarmerSummary>>('GET', `/farmers?search=${digits}&limit=5`).catch(() => ({ items: [] as FarmerSummary[] }))
    const contact = digits.length === 10 && items.find((farmer) => farmer.phone === digits)
    setMissing(!contact)
    if (!contact) return
    const group = await send<Group>('/groups', { name, contact_id: contact.id, families: Number(families), service, agreed_rate: rate, ...(requestId && { request_id: Number(requestId) }) })
    if (group) onSaved(group)
  }

  return (
    <Panel>
      <PanelTitle>{requestId ? t(`New group from request RQ-${requestId}`, `अनुरोध RQ-${requestId} से नया समूह`) : t('New group', 'नया समूह')}</PanelTitle>
      <StaffForm submit={t('Save group', 'समूह सहेजें')} busy={busy} onSubmit={add} onCancel={onCancel}>
        <Input name="name" label={t('Group name', 'समूह का नाम')} defaultValue={request.data?.village ? `${request.data.village} village group` : undefined} maxLength={100} />
        <Input name="phone" type="tel" label={t('Phone of the contact farmer', 'संपर्क किसान का फ़ोन')} defaultValue={request.data?.phone} />
        <Input name="families" type="number" label={t('Families', 'परिवार')} min={2} max={500} step={1} defaultValue={20} />
        <Input name="service" label={t('Work', 'काम')} defaultValue={services.find((name) => name === request.data?.machine) ?? 'seed_drill'} options={services.map((value) => ({ value, label: label(value) }))} />
        <Input name="rate" type="number" label={t('Agreed rate (₹)', 'तय दर (₹)')} min={1} step={0.01} />
      </StaffForm>
      <div className="mt-4">
        {missing && (
          <Note>
            {t('This number is not saved yet. Add the farmer first.', 'यह नंबर अभी सहेजा नहीं है। पहले किसान जोड़ें।')} <TextLink to={managerPath('farmers')}>{t('Farmers & fields', 'किसान और खेत')}</TextLink>
          </Note>
        )}
        <Problem error={failure} />
      </div>
    </Panel>
  )
}

export function GroupsPage() {
  const { t, label } = useStaff()
  const { when, date } = useDates()
  const [params, setParams] = useSearchParams()
  const groups = useLoad<{ items: Group[] }>('/groups')
  const rates = useLoad<{ items: Rate[] }>('/rates')
  const requestId = params.get('request')
  const [adding, setAdding] = useState(false)
  const [booking, setBooking] = useState<number | null>(null) // the group whose families are being typed
  if (!groups.data || !rates.data) return <Waiting error={groups.error ?? rates.error} reload={() => [groups, rates].forEach(({ reload }) => reload())} />

  const { items } = groups.data
  const group = items.find(({ id }) => String(id) === params.get('id')) ?? items[0]
  const standard = group && rates.data.items.find(({ service }) => service === group.service)!
  const missing = group ? group.families - group.bookings.length : 0
  const show = (id: number) => setParams({ id: String(id) }, { replace: true, preventScrollReset: true })

  return (
    <>
      <PageHead title={t('Groups', 'समूह')} body={t('One request for many families, with one agreed rate', 'कई परिवारों का एक अनुरोध, एक तय दर')}>
        <Button onClick={() => setAdding(true)}>{t('New group', 'नया समूह')}</Button>
      </PageHead>
      {(adding || requestId) && (
        <NewGroup
          requestId={requestId}
          onCancel={() => {
            setAdding(false)
            setParams({}, { replace: true })
          }}
          onSaved={({ id }) => {
            setAdding(false)
            show(id)
            groups.reload()
          }}
        />
      )}
      {items.length > 1 && <Tabs value={String(group.id)} onChange={(id) => show(Number(id))} options={items.map(({ id, name }) => ({ value: String(id), label: name }))} />}
      {!group ? (
        <Panel>{t('No groups yet.', 'अभी कोई समूह नहीं है।')}</Panel>
      ) : (
        <>
          <Panel key={group.id} index={1}>
            <PanelTitle>{group.name}</PanelTitle>
            <Facts
              items={[
                [t('Contact', 'संपर्क'), `${group.contact.name}, ${group.contact.phone}`],
                [t('Families', 'परिवार'), group.families],
                [t('Work', 'काम'), label(group.service)],
                [t('Received', 'कब आया'), when(group.received_at)],
                [t('Agreed rate', 'तय दर'), `${formatMoney(group.agreed_rate)} / ${label(standard!.basis)} (${t('standard', 'सामान्य')} ${formatMoney(standard!.rate)})`],
              ]}
            />
          </Panel>
          {booking === group.id && (
            <GroupMembers
              group={group}
              onCancel={() => setBooking(null)}
              onSaved={() => {
                setBooking(null)
                groups.reload()
              }}
            />
          )}
          <Panel key={`members-${group.id}`} index={2}>
            <PanelTitle
              action={
                <span className="flex flex-wrap gap-3">
                  {booking !== group.id && <Button onClick={() => setBooking(group.id)}>{t('Book many families', 'कई परिवार बुक करें')}</Button>}
                  <PillLink href={managerPath(`bookings/new?group=${group.id}`)} style="dashed">
                    {t('Add one farmer', 'एक किसान जोड़ें')}
                  </PillLink>
                </span>
              }
            >
              {t(`Bookings made: ${group.bookings.length} of ${group.families}`, `बनी बुकिंग: ${group.families} में से ${group.bookings.length}`)}
            </PanelTitle>
            {group.bookings.length > 0 && (
              <DataTable
                rows={group.bookings}
                rowKey={(booking) => booking.id}
                columns={[
                  { label: t('Farmer', 'किसान'), value: (booking) => booking.farmer },
                  { label: t('Booking', 'बुकिंग'), value: (booking) => `BK-${booking.id}` },
                  { label: t('Acres', 'एकड़'), value: (booking) => booking.area_acres, right: true },
                  { label: t('Date', 'तारीख़'), value: (booking) => (booking.start_at ? when(booking.start_at) : date(booking.requested_date)) },
                  { label: t('Status', 'स्थिति'), value: (booking) => named(booking.status), look: 'status' },
                ]}
                actions={(booking) => <TextLink to={managerPath(`bookings/${booking.id}`)}>{t('View', 'देखें')}</TextLink>}
              />
            )}
            {missing > 0 && (
              <div className="mt-4">
                <Note>{t(`${missing} families still need a name, phone and field before they can be booked.`, `${missing} परिवारों का नाम, फ़ोन और खेत अभी बाकी है।`)}</Note>
              </div>
            )}
          </Panel>
        </>
      )}
    </>
  )
}
