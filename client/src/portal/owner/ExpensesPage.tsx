import { useState } from 'react'
import { formatRupees } from '../../rates'
import { nextId } from '../actions'
import { today, type Fuel } from '../data'
import { bookingOf, farmerOf, runningCost, sum } from '../rules'
import { useStaff } from '../staff'
import { Button, DataTable, Figures, Input, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'

/** Season totals are for the owner only, so the Manager portal leaves them out. */
export function ExpensesPage({ showSeason = false }: { showSeason?: boolean }) {
  const { data, save, t, day } = useStaff()
  const [adding, setAdding] = useState(false)
  const [linking, setLinking] = useState<Fuel | null>(null)
  const [machine, setMachine] = useState('T-01')
  const { fuel, machines } = data
  const withoutJob = fuel.filter((entry) => !entry.job)

  const jobsOf = (code: string) =>
    data.jobs
      .filter((job) => bookingOf(data, job.booking_id).tractor === code)
      .map((job) => ({ value: `J-${job.id}`, label: `J-${job.id} ${farmerOf(data, bookingOf(data, job.booking_id).farmer_id).name}` }))

  const costs = [
    { name: t('Diesel', 'डीज़ल'), amount: sum(machines, ({ season }) => season.diesel) },
    { name: t('Repairs and parts', 'मरम्मत और पुर्ज़े'), amount: sum(machines, ({ season }) => season.repairs) },
    { name: t('Operator wages', 'ऑपरेटर का वेतन'), amount: sum(machines, ({ season }) => season.wages) },
  ]

  function add({ job, litres, cost }: Record<string, string>) {
    const entry = { id: nextId(fuel), date: today, machine, job: job || null, litres: Number(litres), cost: Number(cost) }
    save({ ...data, fuel: [...fuel, entry] }, ['Added diesel', 'डीज़ल जोड़ा'], machine, `${litres} litres, ${formatRupees(entry.cost)}`)
    setAdding(false)
  }

  function link({ job }: Record<string, string>) {
    save({ ...data, fuel: fuel.map((entry) => (entry === linking ? { ...entry, job } : entry)) }, ['Linked diesel to job', 'डीज़ल को काम से जोड़ा'], job, `${linking!.machine}, ${linking!.litres} litres`)
    setLinking(null)
  }

  return (
    <>
      <PageHead title={showSeason ? t('Diesel & expenses', 'डीज़ल और ख़र्च') : t('Diesel', 'डीज़ल')} body={t('Every fill is noted against a machine and a job', 'हर बार का डीज़ल मशीन और काम के साथ दर्ज')}>
        <Button onClick={() => setAdding(true)}>{t('Add diesel', 'डीज़ल जोड़ें')}</Button>
      </PageHead>
      <Figures
        items={[
          { label: t('Diesel this week', 'इस हफ़्ते का डीज़ल'), value: `${sum(fuel, (entry) => entry.litres)} L`, note: formatRupees(sum(fuel, (entry) => entry.cost)) },
          { label: t('Fills with a job', 'काम के साथ दर्ज'), value: fuel.length - withoutJob.length, note: t(`of ${fuel.length}`, `कुल ${fuel.length} में से`) },
          { label: t('No job noted', 'काम दर्ज नहीं'), value: `${sum(withoutJob, (entry) => entry.litres)} L`, note: withoutJob.map((entry) => entry.machine).join(', '), color: withoutJob.length ? 'bg-peach' : undefined },
        ]}
      />
      {adding && (
        <Panel>
          <PanelTitle>{t('Add diesel', 'डीज़ल जोड़ें')}</PanelTitle>
          <StaffForm submit={t('Save', 'सहेजें')} onSubmit={add} onCancel={() => setAdding(false)}>
            <Input name="machine" label={t('Machine', 'मशीन')} value={machine} onChange={setMachine} options={machines.map(({ code }) => ({ value: code, label: code }))} />
            <Input name="job" label={t('Job', 'काम')} optional options={[...jobsOf(machine), { value: '', label: t('No job', 'कोई काम नहीं') }]} />
            <Input name="litres" type="number" label={t('Litres', 'लीटर')} min={0.1} />
            <Input name="cost" type="number" label={t('Cost (₹)', 'क़ीमत (₹)')} min={1} />
          </StaffForm>
        </Panel>
      )}
      {linking && (
        <Panel key={linking.id}>
          <PanelTitle>{t(`Which job used ${linking.litres} litres in ${linking.machine}?`, `${linking.machine} का ${linking.litres} लीटर डीज़ल किस काम में लगा?`)}</PanelTitle>
          <StaffForm submit={t('Link to job', 'काम से जोड़ें')} onSubmit={link} onCancel={() => setLinking(null)}>
            <Input name="job" label={t('Job', 'काम')} options={jobsOf(linking.machine)} />
          </StaffForm>
        </Panel>
      )}
      <Panel index={2}>
        <DataTable
          rows={fuel.toReversed()}
          rowKey={(entry) => entry.id}
          highlight={(entry) => !entry.job}
          exportName="diesel"
          columns={[
            { label: t('Machine', 'मशीन'), value: (entry) => entry.machine },
            { label: t('Date', 'तारीख़'), value: (entry) => day(entry.date) },
            { label: t('Job', 'काम'), value: (entry) => entry.job ?? '-' },
            { label: t('Litres', 'लीटर'), value: (entry) => entry.litres, right: true },
            { label: t('Cost', 'क़ीमत'), value: (entry) => entry.cost, look: 'money' },
            { label: t('Check', 'जाँच'), value: (entry) => (entry.job ? 'OK' : 'No job'), look: 'status' },
          ]}
          actions={(entry) => !entry.job && <TextButton onClick={() => setLinking(entry)}>{t('Link to job', 'काम से जोड़ें')}</TextButton>}
        />
      </Panel>
      {showSeason && (
        <Panel index={3}>
          <PanelTitle>{t('Season cost by type', 'सीज़न का ख़र्च')}</PanelTitle>
          <DataTable
            rows={costs}
            rowKey={(cost) => cost.name}
            columns={[
              { label: t('Type', 'प्रकार'), value: (cost) => cost.name },
              { label: t('Amount', 'रकम'), value: (cost) => cost.amount, look: 'money' },
              { label: t('Share', 'हिस्सा'), value: (cost) => `${Math.round((100 * cost.amount) / sum(machines, runningCost))}%`, right: true },
            ]}
          />
        </Panel>
      )}
    </>
  )
}
