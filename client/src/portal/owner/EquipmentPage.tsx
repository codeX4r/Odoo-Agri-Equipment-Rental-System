import { useState } from 'react'
import type { Machine } from '../data'
import { toolKind, toolsInStore } from '../rules'
import { useStaff } from '../staff'
import { Button, DataTable, Input, PageHead, Panel, PanelTitle, StaffForm, Tabs, TextButton } from '../ui'

const emptySeason = { jobs: 0, worked: 0, available: 0, income: 0, diesel: 0, repairs: 0, wages: 0 }

export function EquipmentPage() {
  const { data, save, t, label } = useStaff()
  const [tab, setTab] = useState<'machines' | 'drills' | 'tools'>('machines')
  const [adding, setAdding] = useState(false)
  const [problem, setProblem] = useState('')
  const { machines, drills } = data
  const tools = [...data.tools.battery_sprayers, ...data.tools.water_pumps]
  const inStore = toolsInStore(data)
  const drillsInUse = data.bookings.filter((booking) => booking.status === 'In progress').map((booking) => booking.drill)
  const bookingsAhead = (machine: Machine) => data.bookings.filter((booking) => booking.tractor === machine.code && booking.status === 'Scheduled').map((booking) => `BK-${booking.id}`)

  function setStatus(machine: Machine, newStatus: string) {
    const ahead = bookingsAhead(machine)
    const next = machines.map((item) => (item === machine ? { ...item, status: newStatus } : item))
    const action: [string, string] = newStatus === 'Available' ? ['Returned to use', 'फिर से उपयोग में'] : ['Took out of use', 'उपयोग से हटाया']
    save({ ...data, machines: next }, action, machine.code, ahead.length ? `Booked ahead: ${ahead.join(', ')}` : '')
  }

  function add({ code, kind, meter, service }: Record<string, string>) {
    const name = code.toUpperCase()
    if (machines.some((machine) => machine.code === name)) return setProblem(t(`${name} already exists.`, `${name} पहले से है।`))
    const machine = { code: name, kind, meter: Number(meter), next_service: Number(service), status: 'Available', season: emptySeason }
    save({ ...data, machines: [...machines, machine] }, ['Added machine', 'मशीन जोड़ी'], name, kind)
    setAdding(false)
  }

  return (
    <>
      <PageHead title={t('Equipment', 'मशीनें')} body={t('Machines, seed drills and small tools', 'मशीनें, सीड ड्रिल और छोटे औज़ार')}>
        <Button onClick={() => setAdding(true)}>{t('Add machine', 'मशीन जोड़ें')}</Button>
      </PageHead>
      {adding && (
        <Panel>
          <PanelTitle>{t('Add machine', 'मशीन जोड़ें')}</PanelTitle>
          <StaffForm submit={t('Save machine', 'मशीन सहेजें')} onSubmit={add} onCancel={() => setAdding(false)}>
            <Input name="code" label={t('Code, for example T-09', 'कोड, जैसे T-09')} onChange={() => setProblem('')} />
            <Input name="kind" label={t('Type', 'प्रकार')} options={['tractor', 'harvester', 'straw reaper'].map((value) => ({ value, label: label(value) }))} />
            <Input name="meter" type="number" label={t('Engine hours', 'इंजन के घंटे')} min={0} defaultValue={0} />
            <Input name="service" type="number" label={t('Next service at (hours)', 'अगली सर्विस (घंटे)')} min={1} defaultValue={250} />
            <p role="alert" className="font-semibold text-error">
              {problem}
            </p>
          </StaffForm>
        </Panel>
      )}
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'machines', label: t('Machines', 'मशीनें'), count: machines.length },
          { value: 'drills', label: t('Seed drills', 'सीड ड्रिल'), count: drills.length },
          { value: 'tools', label: t('Tools', 'औज़ार'), count: tools.length },
        ]}
      />
      <Panel key={tab} index={1}>
        {tab === 'machines' && (
          <DataTable
            rows={machines}
            rowKey={(machine) => machine.code}
            filters={[t('Type', 'प्रकार'), t('Status', 'स्थिति')]}
            exportName="equipment"
            columns={[
              { label: t('Machine', 'मशीन'), value: (machine) => machine.code },
              { label: t('Type', 'प्रकार'), value: (machine) => label(machine.kind) },
              { label: t('Engine hours', 'इंजन के घंटे'), value: (machine) => machine.meter.toLocaleString('en-IN'), right: true },
              {
                label: t('Until service', 'सर्विस में बाकी'),
                value: (machine) => Math.round((machine.next_service - machine.meter) * 10) / 10,
                show: ({ next_service, meter }) =>
                  meter > next_service ? (
                    <span className="font-semibold text-error">{t(`${Math.round(meter - next_service)} h late`, `${Math.round(meter - next_service)} घंटे देर`)}</span>
                  ) : (
                    `${(next_service - meter).toFixed(1)} ${t('h', 'घंटे')}`
                  ),
                right: true,
              },
              { label: t('Status', 'स्थिति'), value: (machine) => machine.status, look: 'status' },
              { label: t('Loan', 'क़र्ज़'), value: (machine) => (data.loans.some((loan) => loan.machine === machine.code) ? t('Yes', 'हाँ') : '-') },
              { label: t('Booked ahead', 'आगे की बुकिंग'), value: (machine) => bookingsAhead(machine).join(', ') || '-' },
            ]}
            actions={(machine) => {
              if (machine.status === 'Out of use') return <TextButton onClick={() => setStatus(machine, 'Available')}>{t('Return to use', 'उपयोग में लाएँ')}</TextButton>
              return machine.status === 'Available' && <TextButton onClick={() => setStatus(machine, 'Out of use')}>{t('Take out of use', 'उपयोग से हटाएँ')}</TextButton>
            }}
          />
        )}
        {tab === 'drills' && (
          <DataTable
            rows={drills}
            rowKey={(drill) => drill}
            columns={[
              { label: t('Seed drill', 'सीड ड्रिल'), value: (drill) => drill },
              { label: t('Status', 'स्थिति'), value: (drill) => (drillsInUse.includes(drill) ? 'In progress' : 'Free'), look: 'status' },
            ]}
          />
        )}
        {tab === 'tools' && (
          <DataTable
            rows={tools}
            rowKey={(tool) => tool}
            columns={[
              { label: t('Tool', 'औज़ार'), value: (tool) => tool },
              { label: t('Type', 'प्रकार'), value: (tool) => label(toolKind(tool)) },
              { label: t('Status', 'स्थिति'), value: (tool) => (data.toolsInRepair.includes(tool) ? 'In repair' : inStore.includes(tool) ? 'In store' : 'Out'), look: 'status' },
            ]}
          />
        )}
      </Panel>
    </>
  )
}
