import { useState } from 'react'
import { useParams } from 'react-router'
import { parsePhone } from '../../requestForm'
import { districtOptions, type District, type FarmerField, type FarmerProfile } from '../farmer/farmer'
import { FieldForm } from '../farmer/FieldForm'
import { isCode, useLoad, useSend } from '../live'
import { Problem, Waiting } from '../liveUi'
import { managerPath, useStaff } from '../staff'
import { Button, DataTable, Facts, Input, Note, PageHead, Panel, PanelTitle, StaffForm, TextButton, TextLink } from '../ui'

type FormProps = { farmer: FarmerProfile; onSaved: () => void; onCancel: () => void }

function ChangeDetails({ farmer, onSaved, onCancel }: FormProps) {
  const { t } = useStaff()
  const districts = useLoad<{ items: District[] }>('/districts')
  const { send, busy, failure } = useSend()
  if (!districts.data) return <Waiting error={districts.error} reload={districts.reload} />

  return (
    <Panel>
      <PanelTitle>{t('Change details', 'जानकारी बदलें')}</PanelTitle>
      <StaffForm
        submit={t('Save', 'सहेजें')}
        busy={busy}
        onCancel={onCancel}
        onSubmit={async ({ name, phone, village, district }) => {
          if (await send(`/farmers/${farmer.id}`, { name, phone: parsePhone(phone) ?? phone, village, district_id: Number(district) }, { method: 'PATCH' })) onSaved()
        }}
      >
        <Input name="name" label={t('Name', 'नाम')} defaultValue={farmer.name} maxLength={100} />
        <Input name="phone" type="tel" label={t('Phone', 'फ़ोन')} defaultValue={farmer.phone} />
        <Input name="village" label={t('Village', 'गाँव')} defaultValue={farmer.village} maxLength={100} />
        <Input name="district" label={t('District', 'ज़िला')} defaultValue={farmer.district.id} options={districtOptions(districts.data.items)} hint={t('Saved fields keep their acres.', 'सहेजे खेतों के एकड़ नहीं बदलेंगे।')} />
      </StaffForm>
      <div className="mt-4">
        <Problem error={failure} />
      </div>
    </Panel>
  )
}

/** Joins a farmer's own sign-in to this record, after staff confirm on the phone that it is theirs. */
function ConnectAccount({ farmer, onSaved, onCancel }: FormProps) {
  const { t } = useStaff()
  const { send, busy, failure } = useSend()

  return (
    <Panel>
      <PanelTitle>{t('Connect their account', 'उनका खाता जोड़ें')}</PanelTitle>
      <StaffForm
        submit={t('Connect', 'जोड़ें')}
        busy={busy}
        onCancel={onCancel}
        onSubmit={async ({ email }) => {
          if (await send(`/farmers/${farmer.id}/account`, { email })) onSaved()
        }}
      >
        <Input name="email" type="email" label={t('Email they sign in with', 'जिस ईमेल से साइन इन करते हैं')} hint={t('Call the farmer first and check that it is theirs.', 'पहले किसान को फ़ोन करके पक्का करें कि यह उन्हीं का है।')} />
      </StaffForm>
      <div className="mt-4">
        {isCode(failure, 'NOT_FOUND') ? (
          <p role="alert" className="text-sm font-semibold text-error">
            {t('No farmer account uses this email. Check the spelling.', 'इस ईमेल से किसी किसान का खाता नहीं है। स्पेलिंग जाँचें।')}
          </p>
        ) : (
          <Problem error={failure} />
        )}
      </div>
    </Panel>
  )
}

/** `key` closes an open form when the search in the header leads to another farmer. */
export function FarmerPage() {
  const { id } = useParams()
  return <FarmerDetails key={id} id={id!} />
}

function FarmerDetails({ id }: { id: string }) {
  const { t, label } = useStaff()
  const { data: farmer, error, reload } = useLoad<FarmerProfile>(`/farmers/${id}`)
  const [open, setOpen] = useState<'details' | 'account' | 'new field' | FarmerField | null>(null)
  if (!farmer) return <Waiting error={error} reload={reload} />

  const close = () => setOpen(null)
  const form = {
    farmer,
    onCancel: close,
    onSaved: () => {
      close()
      reload()
    },
  }
  const field = typeof open === 'object' ? open : null

  return (
    <>
      <TextLink to={managerPath('farmers')}>{t('All farmers', 'सभी किसान')}</TextLink>
      <PageHead title={farmer.name} body={`${farmer.village}, ${farmer.district.name} · ${farmer.phone}`}>
        <Button look="plain" onClick={() => setOpen('details')}>
          {t('Change details', 'जानकारी बदलें')}
        </Button>
      </PageHead>
      {open === 'details' && <ChangeDetails {...form} />}
      {open === 'account' && <ConnectAccount {...form} />}
      {(open === 'new field' || field) && <FieldForm key={field?.id ?? 'new'} path={`/farmers/${farmer.id}/fields`} district={farmer.district} field={field ?? undefined} onSaved={form.onSaved} onCancel={close} />}
      <Panel index={1}>
        <Facts
          items={[
            [t('Total land', 'कुल ज़मीन'), `${farmer.total_acres} ${t('acres', 'एकड़')}`],
            [
              t('Website account', 'वेबसाइट खाता'),
              farmer.has_account ? t('Connected', 'जुड़ा हुआ') : <TextButton key="connect" onClick={() => setOpen('account')}>{t('Connect their account', 'उनका खाता जोड़ें')}</TextButton>,
            ],
          ]}
        />
      </Panel>
      <Panel index={2}>
        <PanelTitle
          action={
            <Button look="plain" onClick={() => setOpen('new field')}>
              {t('Add field', 'खेत जोड़ें')}
            </Button>
          }
        >
          {t('Fields', 'खेत')}
        </PanelTitle>
        <DataTable
          rows={farmer.fields}
          rowKey={(row) => row.id}
          columns={[
            { label: t('Crop', 'फ़सल'), value: (row) => label(row.crop) },
            { label: t('As told by the farmer', 'किसान ने बताया'), value: (row) => `${row.input_area} ${label(row.unit)}` },
            { label: t('Conversion saved', 'सहेजा हिसाब'), value: (row) => (row.unit === 'acre' ? '-' : `1 ${label('bigha')} = ${Number(row.acres_per_unit)} ${label('acre')}`) },
            { label: t('Acres', 'एकड़'), value: (row) => row.area_acres, right: true },
          ]}
          actions={(row) => <TextButton onClick={() => setOpen(row)}>{t('Change', 'बदलें')}</TextButton>}
        />
      </Panel>
      <Note>{t('Bookings and bills are not connected yet, so they are not shown here.', 'बुकिंग और बिल अभी जुड़े नहीं हैं, इसलिए यहाँ नहीं दिखते।')}</Note>
    </>
  )
}
