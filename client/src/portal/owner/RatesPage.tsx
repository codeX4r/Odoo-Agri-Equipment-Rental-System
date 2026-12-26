import { useState } from 'react'
import { formatRupees } from '../../rates'
import { SampleTag } from '../liveUi'
import { useStaff } from '../staff'
import { DataTable, Facts, Input, Note, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'
import { DistrictsPanel } from './DistrictsPanel'

export function RatesPage() {
  const { data, save, t, label } = useStaff()
  const [service, setService] = useState<string | null>(null)
  const rate = data.rates.find((item) => item.service === service)

  function saveRate({ amount }: Record<string, string>) {
    const rates = data.rates.map((item) => (item === rate ? { ...item, rate: Number(amount), source: 'owner' } : item))
    save({ ...data, rates }, ['Changed standard rate', 'सामान्य दर बदली'], label(rate!.service), `${formatRupees(rate!.rate)} to ${formatRupees(Number(amount))}`)
    setService(null)
  }

  return (
    <>
      <PageHead title={t('Rates & districts', 'दर और ज़िले')} body={t('Changes apply to new bookings and new fields only', 'बदलाव सिर्फ़ नई बुकिंग और नए खेतों पर लागू होंगे')} />
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel index={1}>
          <PanelTitle action={<SampleTag />}>{t('Standard rates', 'सामान्य दरें')}</PanelTitle>
          {rate && (
            <div className="my-4 rounded-card border border-dashed border-ink p-4">
              <StaffForm key={rate.service} submit={t('Save rate', 'दर सहेजें')} onSubmit={saveRate} onCancel={() => setService(null)}>
                <Input name="amount" type="number" label={`${label(rate.service)}, ₹ / ${label(rate.basis)}`} defaultValue={rate.rate} min={1} />
              </StaffForm>
            </div>
          )}
          <DataTable
            rows={data.rates}
            rowKey={(item) => item.service}
            columns={[
              { label: t('Work', 'काम'), value: (item) => label(item.service) },
              { label: t('Rate', 'दर'), value: (item) => item.rate, look: 'money' },
              { label: t('Per', 'प्रति'), value: (item) => label(item.basis) },
              { label: t('Source', 'स्रोत'), value: (item) => (item.source === 'to confirm' ? 'To confirm' : 'OK'), look: 'status' },
            ]}
            actions={(item) => <TextButton onClick={() => setService(item.service)}>{t('Change', 'बदलें')}</TextButton>}
          />
        </Panel>
        <DistrictsPanel />
        <Panel index={3}>
          <PanelTitle action={<SampleTag />}>{t('Other charges', 'दूसरे शुल्क')}</PanelTitle>
          <Facts
            items={[
              [t('Late day, tools (sample)', 'देर का दिन, औज़ार (नमूना)'), `₹300 / ${label('day')}`],
              [t('Operator pay (sample)', 'ऑपरेटर का वेतन (नमूना)'), `${formatRupees(data.wage)} / ${label('hour')}`],
              ...data.groups.map((group) => [group.name, `${label(group.service)} ${formatRupees(group.agreed_rate)}`] as [string, string]),
            ]}
          />
        </Panel>
        <Note>{t('Each booking keeps the rate agreed at the time. The manager can agree a different rate only for a group. District sizes are saved for real. Rates are samples until they are connected.', 'हर बुकिंग में तय समय की दर ही रहती है। मैनेजर सिर्फ़ समूह के लिए अलग दर तय कर सकता है। ज़िलों का नाप सच में सहेजा जाता है। दरें अभी नमूना हैं।')}</Note>
      </div>
    </>
  )
}
