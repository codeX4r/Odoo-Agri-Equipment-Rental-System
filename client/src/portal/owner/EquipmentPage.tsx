import { motion } from 'motion/react'
import { useState } from 'react'
import { panelIn, panelStagger } from '../../motion'
import { named, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { MachineName, PhotoCard } from '../MachinePhoto'
import type { Machine } from '../manager/office'
import type { Tool } from '../manager/tools'
import { managerPath, useStaff } from '../staff'
import { Button, DataTable, Input, PageHead, Panel, PanelTitle, StaffForm, Tabs, TextButton, TextLink } from '../ui'

const statusLabels = { available: 'Available', working: 'Working', returning: 'Returning', maintenance: 'Maintenance', breakdown: 'Breakdown', in_repair: 'In workshop', out_of_use: 'Out of use' }

/** One picture for each type, with how many are ready to use. */
function Types({ items }: { items: { kind: string; ready: boolean }[] }) {
  const { t, label } = useStaff()
  const kinds = [...new Set(items.map(({ kind }) => kind))]

  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {kinds.map((kind, index) => {
        const all = items.filter((item) => item.kind === kind)
        const ready = all.filter((item) => item.ready).length
        return (
          <motion.li key={kind} variants={panelIn} custom={index * panelStagger} initial="hidden" animate="shown">
            <PhotoCard kind={kind} title={label(kind)} value={`${ready} / ${all.length}`} note={t('ready to use', 'काम के लिए तैयार')} />
          </motion.li>
        )
      })}
    </ul>
  )
}

function AddMachine({ onSaved, onCancel }: { onSaved: () => void; onCancel: () => void }) {
  const { t, label } = useStaff()
  const { send, busy, failure } = useSend()
  const [kind, setKind] = useState('tractor')
  const hasEngine = kind !== 'seed_drill'

  return (
    <Panel>
      <PanelTitle>{t('Add machine', 'मशीन जोड़ें')}</PanelTitle>
      <StaffForm
        submit={t('Save machine', 'मशीन सहेजें')}
        busy={busy}
        onCancel={onCancel}
        onSubmit={async (values) => {
          if (await send('/equipment', values)) onSaved()
        }}
      >
        <Input name="code" label={t('Code', 'कोड')} hint={t('Letters, numbers and dashes, such as T-09.', 'अंग्रेज़ी अक्षर, अंक और डैश, जैसे T-09।')} maxLength={40} />
        <Input name="kind" label={t('Type', 'प्रकार')} value={kind} onChange={setKind} options={['tractor', 'seed_drill', 'harvester', 'straw_reaper'].map((value) => ({ value, label: label(value) }))} />
        {hasEngine && <Input name="meter_hours" type="number" label={t('Engine hours', 'इंजन के घंटे')} min={0} step={0.1} defaultValue={0} />}
        {hasEngine && <Input name="next_service_hours" type="number" label={t('Next service at (hours)', 'अगली सर्विस (घंटे)')} min={1} step={0.1} defaultValue={250} />}
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}

function Tools() {
  const { t, label } = useStaff()
  const { data, error, reload } = useLoad<{ items: Tool[] }>('/tools')
  const { send, busy, failure } = useSend()
  const [adding, setAdding] = useState(false)
  if (!data) return <Waiting error={error} reload={reload} />

  return (
    <>
      <PanelTitle
        action={
          <Button look="plain" onClick={() => setAdding(true)}>
            {t('Add tool', 'औज़ार जोड़ें')}
          </Button>
        }
      >
        {t('Tools', 'औज़ार')}
      </PanelTitle>
      {adding && (
        <div className="my-4 rounded-card border border-ink/25 bg-cream/60 p-4">
          <StaffForm
            submit={t('Save tool', 'औज़ार सहेजें')}
            busy={busy}
            onCancel={() => setAdding(false)}
            onSubmit={async (values) => {
              if (await send('/tools', values)) setAdding(false)
              reload()
            }}
          >
            <Input name="code" label={t('Code', 'कोड')} hint={t('Such as BS-07.', 'जैसे BS-07।')} maxLength={40} />
            <Input name="kind" label={t('Type', 'प्रकार')} options={['battery_sprayer', 'water_pump'].map((value) => ({ value, label: label(value) }))} />
          </StaffForm>
        </div>
      )}
      <Problem error={failure} />
      <DataTable
        rows={data.items}
        rowKey={(tool) => tool.id}
        columns={[
          { label: t('Tool', 'औज़ार'), value: (tool) => tool.code, show: ({ code, kind }) => <MachineName code={code} kind={kind} /> },
          { label: t('Type', 'प्रकार'), value: (tool) => label(tool.kind) },
          { label: t('With', 'किसके पास'), value: (tool) => tool.loan?.farmer.name ?? '-' },
          { label: t('Status', 'स्थिति'), value: (tool) => named(tool.status), look: 'status' },
        ]}
      />
    </>
  )
}

export function EquipmentPage() {
  const { t, label } = useStaff()
  const { data, error, reload } = useLoad<{ items: Machine[] }>('/equipment')
  const { send, busy, failure } = useSend()
  const [metering, setMetering] = useState<Machine | null>(null)
  const [tab, setTab] = useState<'machines' | 'tools'>('machines')
  const [adding, setAdding] = useState(false)
  if (!data) return <Waiting error={error} reload={reload} />

  async function setInUse(machine: Machine, in_use: boolean) {
    await send(`/equipment/${machine.id}`, { in_use }, { method: 'PATCH' })
    reload()
  }
  const hoursLeft = ({ meter_hours, next_service_hours }: Machine) => (meter_hours && next_service_hours ? Math.round((Number(next_service_hours) - Number(meter_hours)) * 10) / 10 : null)

  return (
    <>
      <PageHead title={t('Equipment', 'मशीनें')} body={t('The machines that can be booked. The mechanic sees the same list.', 'जो मशीनें बुक हो सकती हैं। मैकेनिक को भी यही सूची दिखती है।')}>
        {!adding && <Button onClick={() => setAdding(true)}>{t('Add machine', 'मशीन जोड़ें')}</Button>}
      </PageHead>
      {adding && (
        <AddMachine
          onCancel={() => setAdding(false)}
          onSaved={() => {
            setAdding(false)
            reload()
          }}
        />
      )}
      {metering && (
        <Panel key={metering.id}>
          <PanelTitle>{t(`Correct the meter of ${metering.code}`, `${metering.code} का मीटर सुधारें`)}</PanelTitle>
          <p className="mb-4 text-sm text-muted">{t('Was the reading of a job wrong? Correct it on the booking instead, so the pay is right too.', 'क्या किसी काम की रीडिंग ग़लत थी? उसे बुकिंग पर सुधारें, ताकि वेतन भी सही रहे।')}</p>
          <StaffForm
            submit={t('Save reading', 'रीडिंग सहेजें')}
            busy={busy}
            onCancel={() => setMetering(null)}
            onSubmit={async (values) => {
              if (await send(`/equipment/${metering.id}/meter`, values)) setMetering(null)
              reload()
            }}
          >
            <Input name="meter_hours" type="number" label={t('Hours on the meter', 'मीटर पर घंटे')} defaultValue={Number(metering.meter_hours)} min={0} step={0.01} />
            <Input name="reason" label={t('Reason', 'कारण')} hint={t('Such as a new meter.', 'जैसे नया मीटर लगा।')} maxLength={500} />
          </StaffForm>
        </Panel>
      )}
      <Problem error={failure} />
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'machines', label: t('Machines', 'मशीनें'), count: data.items.length },
          { value: 'tools', label: t('Tools', 'औज़ार') },
        ]}
      />
      {tab === 'machines' && <Types items={data.items.map(({ kind, status }) => ({ kind, ready: status === 'available' }))} />}
      <Panel key={tab} index={1}>
        {tab === 'tools' ? (
          <Tools />
        ) : (
          <DataTable
            rows={data.items}
            rowKey={(machine) => machine.id}
            filters={[t('Type', 'प्रकार'), t('Status', 'स्थिति')]}
            exportName="equipment"
            columns={[
              { label: t('Machine', 'मशीन'), value: (machine) => machine.code, show: ({ code, kind }) => <MachineName code={code} kind={kind} /> },
              { label: t('Type', 'प्रकार'), value: (machine) => label(machine.kind) },
              { label: t('Engine hours', 'इंजन के घंटे'), value: (machine) => (machine.meter_hours ? Number(machine.meter_hours).toLocaleString('en-IN') : '-'), right: true },
              {
                label: t('Until service', 'सर्विस में बाकी'),
                value: (machine) => hoursLeft(machine) ?? '-',
                show: (machine) => {
                  const left = hoursLeft(machine)
                  if (left === null) return '-'
                  return left < 0 ? <span className="font-semibold text-error">{t(`${-left} h late`, `${-left} घंटे देर`)}</span> : `${left} ${t('h', 'घंटे')}`
                },
                right: true,
              },
              { label: t('Status', 'स्थिति'), value: (machine) => statusLabels[machine.status], look: 'status' },
              { label: t('Problem', 'समस्या'), value: (machine) => machine.issue ?? '-', wrap: true },
              {
                label: t('Booked ahead', 'आगे की बुकिंग'),
                value: (machine) => machine.booking_ids.map((id) => `BK-${id}`).join(', ') || '-',
                show: (machine) => (machine.booking_ids.length ? <span className="flex flex-wrap gap-x-3">{machine.booking_ids.map((id) => <TextLink key={id} to={managerPath(`bookings/${id}`)}>BK-{id}</TextLink>)}</span> : '-'),
                wrap: true,
              },
            ]}
            actions={(machine) => (
              <>
                {machine.meter_hours && <TextButton onClick={() => setMetering(machine)}>{t('Correct meter', 'मीटर सुधारें')}</TextButton>}
                {machine.status === 'out_of_use' ? (
                  <TextButton onClick={() => setInUse(machine, true)}>{t('Return to use', 'उपयोग में लाएँ')}</TextButton>
                ) : (
                  <TextButton onClick={() => setInUse(machine, false)}>{t('Take out of use', 'उपयोग से हटाएँ')}</TextButton>
                )}
              </>
            )}
          />
        )}
      </Panel>
    </>
  )
}
