import { useState } from 'react'
import { formatRupees } from '../../rates'
import { useStaff } from '../staff'
import { DataTable, Facts, Input, Note, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'

export function RatesPage() {
  const { data, save, t, label } = useStaff()
  const [service, setService] = useState<string | null>(null)
  const [district, setDistrict] = useState<string | null>(null)
  const rate = data.rates.find((item) => item.service === service)
  const place = data.districts.find((item) => item.name === district)

  function saveRate({ amount }: Record<string, string>) {
    const rates = data.rates.map((item) => (item === rate ? { ...item, rate: Number(amount), source: 'owner' } : item))
    save({ ...data, rates }, ['Changed standard rate', 'सामान्य दर बदली'], label(rate!.service), `${formatRupees(rate!.rate)} to ${formatRupees(Number(amount))}`)
    setService(null)
  }

  function saveFactor({ factor }: Record<string, string>) {
    const districts = data.districts.map((item) => (item === place ? { ...item, acres_per_bigha: Number(factor) } : item))
    save({ ...data, districts }, ['Changed bigha factor', 'बीघा का हिसाब बदला'], place!.name, `${place!.acres_per_bigha} to ${factor} acre`)
    setDistrict(null)
  }

  return (
    <>
      <PageHead title={t('Rates & districts', 'दर और ज़िले')} body={t('Changes apply to new bookings and new fields only', 'बदलाव सिर्फ़ नई बुकिंग और नए खेतों पर लागू होंगे')} />
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel index={1}>
          <PanelTitle>{t('Standard rates', 'सामान्य दरें')}</PanelTitle>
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
        <Panel index={2}>
          <PanelTitle>{t('Bigha to acres', 'बीघा से एकड़')}</PanelTitle>
          {place && (
            <div className="my-4 rounded-card border border-dashed border-ink p-4">
              <StaffForm key={place.name} submit={t('Save', 'सहेजें')} onSubmit={saveFactor} onCancel={() => setDistrict(null)}>
                <Input name="factor" type="number" label={t(`Acres in 1 bigha, ${place.name}`, `1 बीघा में एकड़, ${place.name}`)} defaultValue={place.acres_per_bigha} min={0.1} max={2} step={0.001} />
              </StaffForm>
            </div>
          )}
          <DataTable
            rows={data.districts}
            rowKey={(item) => item.name}
            columns={[
              { label: t('District', 'ज़िला'), value: (item) => item.name },
              { label: t('1 bigha is', '1 बीघा'), value: (item) => `${item.acres_per_bigha.toFixed(3)} ${label('acre')}`, right: true },
              { label: t('12 bigha becomes', '12 बीघा'), value: (item) => `${(12 * item.acres_per_bigha).toFixed(2)} ${label('acre')}`, right: true },
              { label: t('Status', 'स्थिति'), value: () => 'To confirm', look: 'status' },
            ]}
            actions={(item) => <TextButton onClick={() => setDistrict(item.name)}>{t('Change', 'बदलें')}</TextButton>}
          />
        </Panel>
        <Panel index={3}>
          <PanelTitle>{t('Other charges', 'दूसरे शुल्क')}</PanelTitle>
          <Facts
            items={[
              [t('Late day, tools (sample)', 'देर का दिन, औज़ार (नमूना)'), `₹300 / ${label('day')}`],
              [t('Operator pay (sample)', 'ऑपरेटर का वेतन (नमूना)'), `${formatRupees(data.wage)} / ${label('hour')}`],
              ...data.groups.map((group) => [group.name, `${label(group.service)} ${formatRupees(group.agreed_rate)}`] as [string, string]),
            ]}
          />
        </Panel>
        <Note>{t('Each booking keeps the rate agreed at the time. The manager can agree a different rate only for a group. District values are placeholders until Dharti confirms them.', 'हर बुकिंग में तय समय की दर ही रहती है। मैनेजर सिर्फ़ समूह के लिए अलग दर तय कर सकता है। ज़िलों का हिसाब अभी पक्का नहीं है।')}</Note>
      </div>
    </>
  )
}
