import { useState } from 'react'
import { useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { DataTable, Input, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'

type Village = { name: string; farmers: number; travel_minutes: number | null }

type Drive = { from: string; to: string; minutes: number }

/** The drive from the yard to each village. A machine is held for it before and after the work. */
export function VillagesPage() {
  const { t } = useStaff()
  const { data, error, reload } = useLoad<{ default_minutes: number; items: Village[]; drives: Drive[] }>('/villages')
  const { send, busy, failure } = useSend()
  const [editing, setEditing] = useState<Village | null>(null)
  if (!data) return <Waiting error={error} reload={reload} />

  return (
    <>
      <PageHead title={t('Villages & travel', 'गाँव और सफ़र')} body={t(`How long the drive from the yard takes, one way. A village without a time counts as ${data.default_minutes} minutes.`, `यार्ड से एक तरफ़ का सफ़र कितना है। जिस गाँव का समय नहीं लिखा, वहाँ ${data.default_minutes} मिनट माने जाते हैं।`)} />
      {editing && (
        <Panel key={editing.name}>
          <PanelTitle>{editing.name}</PanelTitle>
          <StaffForm
            submit={t('Save time', 'समय सहेजें')}
            busy={busy}
            onCancel={() => setEditing(null)}
            onSubmit={async ({ minutes }) => {
              if (await send('/villages', { name: editing.name, travel_minutes: Number(minutes) }, { method: 'PUT' })) setEditing(null)
              reload()
            }}
          >
            <Input name="minutes" type="number" label={t('Minutes, one way', 'मिनट, एक तरफ़')} defaultValue={editing.travel_minutes ?? data.default_minutes} min={0} max={240} step={1} hint={t('Used for new schedules only.', 'सिर्फ़ नई समय-सारणी में लगेगा।')} />
          </StaffForm>
          <div className="mt-4">
            <Problem error={failure} />
          </div>
        </Panel>
      )}
      <Panel index={1}>
        {data.items.length === 0 ? (
          <p className="text-sm">{t('Villages appear here when farmers are saved.', 'किसान सहेजने पर गाँव यहाँ दिखेंगे।')}</p>
        ) : (
          <DataTable
            rows={data.items}
            rowKey={(village) => village.name}
            highlight={(village) => village.travel_minutes === null}
            search={t('Search village', 'गाँव खोजें')}
            columns={[
              { label: t('Village', 'गाँव'), value: (village) => village.name },
              { label: t('Farmers', 'किसान'), value: (village) => village.farmers, right: true },
              { label: t('Minutes, one way', 'मिनट, एक तरफ़'), value: (village) => village.travel_minutes ?? t('Not saved yet', 'अभी नहीं लिखा'), right: true },
            ]}
            actions={(village) => <TextButton onClick={() => setEditing(village)}>{t('Change', 'बदलें')}</TextButton>}
          />
        )}
      </Panel>
      {data.items.length > 1 && (
        <Panel index={2}>
          <PanelTitle>{t('Between two villages', 'दो गाँवों के बीच')}</PanelTitle>
          <p className="mb-4 text-sm">{t('A machine can go straight from one job to the next. Jobs in the same village need no drive. Without a time here, the drive is planned through the yard.', 'मशीन एक काम से सीधे दूसरे पर जा सकती है। एक ही गाँव में सफ़र नहीं गिना जाता। यहाँ समय न हो तो सफ़र यार्ड होकर गिना जाता है।')}</p>
          <StaffForm
            submit={t('Save drive', 'सफ़र सहेजें')}
            busy={busy}
            onSubmit={async ({ from, to, between }) => {
              await send('/villages/drive', { from, to, minutes: Number(between) }, { method: 'PUT' })
              reload()
            }}
          >
            <Input name="from" label={t('From', 'कहाँ से')} options={data.items.map(({ name }) => ({ value: name, label: name }))} />
            <Input name="to" label={t('To', 'कहाँ तक')} defaultValue={data.items[1].name} options={data.items.map(({ name }) => ({ value: name, label: name }))} />
            <Input name="between" type="number" label={t('Minutes', 'मिनट')} min={0} max={240} step={1} />
          </StaffForm>
          {!editing && (
            <div className="mt-4">
              <Problem error={failure} />
            </div>
          )}
          {data.drives.length > 0 && (
            <DataTable
              rows={data.drives}
              rowKey={(drive) => `${drive.from} ${drive.to}`}
              columns={[
                { label: t('Villages', 'गाँव'), value: (drive) => `${drive.from} - ${drive.to}` },
                { label: t('Minutes', 'मिनट'), value: (drive) => drive.minutes, right: true },
              ]}
              actions={(drive) => (
                <TextButton
                  onClick={async () => {
                    await send('/villages/drive', { from: drive.from, to: drive.to, minutes: null }, { method: 'PUT' })
                    reload()
                  }}
                >
                  {t('Remove', 'हटाएँ')}
                </TextButton>
              )}
            />
          )}
        </Panel>
      )}
    </>
  )
}
