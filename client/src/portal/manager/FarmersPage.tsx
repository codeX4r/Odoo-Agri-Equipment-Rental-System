import { useState } from 'react'
import { useNavigate } from 'react-router'
import { parsePhone } from '../../requestForm'
import { addFarmer, nextId } from '../actions'
import type { Farmer } from '../data'
import { dueOf, farmerByPhone, sum } from '../rules'
import { acres, managerPath, useStaff } from '../staff'
import { Button, DataTable, Input, PageHead, Panel, PanelTitle, StaffForm, TextLink } from '../ui'

function AddFarmer({ onCancel }: { onCancel: () => void }) {
  const { data, save, t } = useStaff()
  const navigate = useNavigate()
  const [problem, setProblem] = useState('')

  function add({ name, phone, village, district }: Record<string, string>) {
    const saved = farmerByPhone(data, phone)
    if (!parsePhone(phone)) return setProblem(t('Enter a 10-digit mobile number.', '10 अंकों का मोबाइल नंबर लिखें।'))
    if (saved) return setProblem(t(`This number belongs to ${saved.name}.`, `यह नंबर ${saved.name} का है।`))

    const id = nextId(data.farmers)
    save(addFarmer(data, { name, phone, village, district }), ['Added farmer', 'किसान जोड़ा'], name, village)
    navigate(managerPath(`farmers/${id}`))
  }

  return (
    <Panel>
      <PanelTitle>{t('Add farmer', 'किसान जोड़ें')}</PanelTitle>
      <StaffForm submit={t('Save farmer', 'किसान सहेजें')} onSubmit={add} onCancel={onCancel}>
        <Input name="name" label={t('Name', 'नाम')} />
        <Input name="phone" type="tel" label={t('Phone', 'फ़ोन')} onChange={() => setProblem('')} />
        <Input name="village" label={t('Village', 'गाँव')} />
        <Input name="district" label={t('District', 'ज़िला')} options={data.districts.map(({ name }) => ({ value: name, label: name }))} />
        <p role="alert" className="font-semibold text-error @md:col-span-2">
          {problem}
        </p>
      </StaffForm>
    </Panel>
  )
}

export function FarmersPage() {
  const { data, t } = useStaff()
  const [adding, setAdding] = useState(false)
  const fieldsOf = (farmer: Farmer) => data.fields.filter((field) => field.farmer_id === farmer.id)
  const owes = (farmer: Farmer) =>
    sum(
      data.invoices.filter((invoice) => invoice.farmer_id === farmer.id),
      dueOf,
    )

  return (
    <>
      <PageHead title={t('Farmers & fields', 'किसान और खेत')} body={t(`${data.farmers.length} demo farmers. The phone number identifies each one.`, `${data.farmers.length} डेमो किसान। हर किसान की पहचान फ़ोन नंबर से।`)}>
        <Button onClick={() => setAdding(true)}>{t('Add farmer', 'किसान जोड़ें')}</Button>
      </PageHead>
      {adding && <AddFarmer onCancel={() => setAdding(false)} />}
      <Panel index={1}>
        <DataTable
          rows={data.farmers}
          rowKey={(farmer) => farmer.id}
          search={t('Search name or phone', 'नाम या फ़ोन खोजें')}
          filters={[t('Village', 'गाँव'), t('District', 'ज़िला')]}
          exportName="farmers"
          columns={[
            { label: t('Farmer', 'किसान'), value: (farmer) => farmer.name },
            { label: t('Phone', 'फ़ोन'), value: (farmer) => farmer.phone },
            { label: t('Village', 'गाँव'), value: (farmer) => farmer.village },
            { label: t('District', 'ज़िला'), value: (farmer) => farmer.district },
            { label: t('Fields', 'खेत'), value: (farmer) => fieldsOf(farmer).length, right: true },
            { label: t('Acres', 'एकड़'), value: (farmer) => acres(sum(fieldsOf(farmer), (field) => field.area_acres)), right: true },
            { label: t('Bookings', 'बुकिंग'), value: (farmer) => data.bookings.filter((booking) => booking.farmer_id === farmer.id).length, right: true },
            { label: t('Owes', 'बाकी'), value: owes, look: 'money' },
          ]}
          actions={(farmer) => (
            <>
              <TextLink to={managerPath(`farmers/${farmer.id}`)}>{t('View', 'देखें')}</TextLink>
              <TextLink to={managerPath(`bookings/new?farmer=${farmer.id}`)}>{t('Book', 'बुक करें')}</TextLink>
            </>
          )}
        />
      </Panel>
    </>
  )
}
