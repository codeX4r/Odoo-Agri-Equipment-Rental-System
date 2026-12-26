import { useState } from 'react'
import { daysBetween, type Harvest } from '../data'
import { messageText } from '../messages'
import { farmerOf } from '../rules'
import { acres, useStaff } from '../staff'
import { Button, DataTable, Figures, FarmerMessage, Input, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'

/** The wheat harvest ends in April, so this page shows the season as it looked then. */
const viewedOn = '06 Apr'
const isOpen = (harvest: Harvest) => ['Not contacted', 'Callback'].includes(harvest.status)

export function HarvestPage() {
  const { data, save, t, label, day } = useStaff()
  const [farmerId, setFarmerId] = useState(data.harvests.find(isOpen)?.farmer_id)
  const [form, setForm] = useState<'book' | 'add' | null>(null)
  const { harvests } = data
  const count = (status: string) => harvests.filter((harvest) => harvest.status === status).length
  const selected = harvests.find((harvest) => harvest.farmer_id === farmerId)

  function update(farmer_id: number, change: Partial<Harvest>, words: [string, string]) {
    const next = harvests.map((harvest) => (harvest.farmer_id === farmer_id ? { ...harvest, ...change } : harvest))
    save({ ...data, harvests: next }, words, farmerOf(data, farmer_id).name, change.next)
    setForm(null)
  }

  return (
    <>
      <PageHead title={t('Harvest follow-up', 'कटाई के बाद संपर्क')} body={t(`Offer a straw reaper after every harvest. Season shown as on ${day(viewedOn)}.`, `हर कटाई के बाद स्ट्रॉ रीपर का प्रस्ताव दें। ${day(viewedOn)} की स्थिति।`)}>
        <Button look="plain" onClick={() => setForm('add')}>
          {t('Add harvest', 'कटाई जोड़ें')}
        </Button>
      </PageHead>
      <Figures
        items={[
          { label: t('Harvests', 'कटाई'), value: harvests.length, note: t('this season', 'इस सीज़न') },
          { label: t('Straw reaper done', 'रीपर का काम पूरा'), value: count('Completed') },
          { label: t('Booked', 'बुक'), value: count('Booked') },
          { label: t('Still to call', 'कॉल बाकी'), value: harvests.filter(isOpen).length, note: t('stubble at risk', 'पराली जलने का ख़तरा'), color: 'bg-peach' },
        ]}
      />
      {form === 'add' && (
        <Panel>
          <PanelTitle>{t('Add harvest', 'कटाई जोड़ें')}</PanelTitle>
          <StaffForm
            submit={t('Save harvest', 'कटाई सहेजें')}
            onCancel={() => setForm(null)}
            onSubmit={({ farmer, acres: area }) => {
              const harvest = { farmer_id: Number(farmer), harvested: viewedOn, acres: Number(area), status: 'Not contacted', next: 'Call today' }
              save({ ...data, harvests: [...harvests, harvest] }, ['Added harvest', 'कटाई जोड़ी'], farmerOf(data, harvest.farmer_id).name, `${area} acres`)
              setForm(null)
            }}
          >
            <Input
              name="farmer"
              label={t('Farmer', 'किसान')}
              options={data.farmers.filter(({ id }) => !harvests.some((harvest) => harvest.farmer_id === id)).map(({ id, name }) => ({ value: String(id), label: name }))}
            />
            <Input name="acres" type="number" label={t('Acres', 'एकड़')} min={0.1} />
          </StaffForm>
        </Panel>
      )}
      <Panel index={2}>
        <DataTable
          rows={harvests}
          rowKey={(harvest) => harvest.farmer_id}
          highlight={(harvest) => harvest === selected}
          columns={[
            { label: t('Farmer', 'किसान'), value: (harvest) => farmerOf(data, harvest.farmer_id).name },
            { label: t('Village', 'गाँव'), value: (harvest) => farmerOf(data, harvest.farmer_id).village },
            { label: t('Harvested', 'कटाई'), value: (harvest) => day(harvest.harvested) },
            { label: t('Acres', 'एकड़'), value: (harvest) => acres(harvest.acres), right: true },
            { label: t('Days since', 'कितने दिन'), value: (harvest) => daysBetween(harvest.harvested, viewedOn), right: true },
            { label: t('Straw reaper', 'स्ट्रॉ रीपर'), value: (harvest) => harvest.status, look: 'status' },
            { label: t('Next step', 'अगला कदम'), value: (harvest) => label(harvest.next) },
          ]}
          actions={(harvest) => isOpen(harvest) && <TextButton onClick={() => setFarmerId(harvest.farmer_id)}>{t('Contact', 'संपर्क')}</TextButton>}
        />
      </Panel>
      {selected && isOpen(selected) && (
        <Panel key={selected.farmer_id} index={3}>
          <PanelTitle>{t(`Contact ${farmerOf(data, selected.farmer_id).name}`, `${farmerOf(data, selected.farmer_id).name} से संपर्क`)}</PanelTitle>
          <FarmerMessage text={messageText(data, { farmer_id: selected.farmer_id, kind: 'straw', ref: '' })} />
          <div className="mt-3 flex flex-wrap gap-3">
            <Button onClick={() => setForm('book')}>{t('Book straw reaper', 'स्ट्रॉ रीपर बुक करें')}</Button>
            <Button look="plain" onClick={() => update(selected.farmer_id, { status: 'Callback', next: 'Call after 5 PM' }, ['Asked to call later', 'बाद में कॉल करना है'])}>
              {t('Call later', 'बाद में कॉल')}
            </Button>
            <Button look="plain" onClick={() => update(selected.farmer_id, { status: 'Declined', next: 'Clearing by hand' }, ['Declined straw reaper', 'स्ट्रॉ रीपर से मना किया'])}>
              {t('Declined', 'मना किया')}
            </Button>
          </div>
          {form === 'book' && (
            <div className="mt-5">
              <StaffForm
                submit={t('Save booking', 'बुकिंग सहेजें')}
                onCancel={() => setForm(null)}
                onSubmit={({ date, machine }) => update(selected.farmer_id, { status: 'Booked', next: `${date.slice(8)} Apr, ${machine}` }, ['Booked straw reaper', 'स्ट्रॉ रीपर बुक किया'])}
              >
                <Input name="date" type="date" label={t('Date', 'तारीख़')} defaultValue="2027-04-08" min="2027-04-06" max="2027-04-30" />
                <Input name="machine" label={t('Machine', 'मशीन')} options={data.machines.filter(({ kind }) => kind === 'straw reaper').map(({ code }) => ({ value: code, label: code }))} />
              </StaffForm>
            </div>
          )}
        </Panel>
      )}
    </>
  )
}
