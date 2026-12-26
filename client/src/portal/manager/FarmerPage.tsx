import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { PillLink } from '../../components/PillLink'
import { formatRupees } from '../../rates'
import { addField } from '../actions'
import { toTime } from '../data'
import { bookingOf, dueOf, invoiceStatus, sum, totalOf } from '../rules'
import { acres, managerPath, plural, useStaff } from '../staff'
import { Button, DataTable, Figures, Input, PageHead, Panel, PanelTitle, StaffForm, TextLink } from '../ui'

export function FarmerPage() {
  const { data, save, t, label, day } = useStaff()
  const [adding, setAdding] = useState(false)
  const { id } = useParams()
  const farmer = data.farmers.find((item) => item.id === Number(id))
  if (!farmer) return <Navigate to={managerPath('farmers')} replace />

  const mine = <Item extends { farmer_id: number }>(items: Item[]) => items.filter((item) => item.farmer_id === farmer.id)
  const fields = mine(data.fields)
  const bookings = mine(data.bookings)
  const invoices = mine(data.invoices)

  const history = [
    ...data.payments
      .filter((payment) => invoices.some((invoice) => invoice.id === payment.invoice_id))
      .map((payment) => ({ date: payment.date, what: t(`Payment received, ${payment.method}`, `भुगतान मिला, ${label(payment.method)}`), ref: `INV-${payment.invoice_id}`, amount: formatRupees(payment.amount), result: 'OK', to: `invoices/${payment.invoice_id}` })),
    ...invoices.map((invoice) => ({ date: invoice.date, what: t(`Bill, ${label(invoice.service)}`, `बिल, ${label(invoice.service)}`), ref: `INV-${invoice.id}`, amount: formatRupees(totalOf(invoice)), result: invoiceStatus(invoice), to: `invoices/${invoice.id}` })),
    ...data.jobs
      .filter((job) => bookings.includes(bookingOf(data, job.booking_id)))
      .map((job) => ({ date: bookingOf(data, job.booking_id).date, what: t('Work on the field', 'खेत पर काम'), ref: `J-${job.id}`, amount: '-', result: job.status, to: 'jobs' })),
    ...bookings.map((booking) => ({ date: booking.received_at.slice(0, 6), what: t(`Asked for ${label(booking.service).toLowerCase()}`, `${label(booking.service)} माँगा`), ref: `BK-${booking.id}`, amount: '-', result: booking.status, to: `bookings/${booking.id}` })),
  ].sort((a, b) => toTime(b.date) - toTime(a.date))

  function add({ crop, size, unit }: Record<string, string>) {
    save(addField(data, farmer!.id, { crop, input_area: Number(size), unit }), ['Added field', 'खेत जोड़ा'], farmer!.name, `${crop}, ${size} ${unit}`)
    setAdding(false)
  }

  return (
    <>
      <PageHead title={farmer.name} body={`${farmer.village}, ${farmer.district} · ${farmer.phone}`}>
        <PillLink href={managerPath(`bookings/new?farmer=${farmer.id}`)}>{t('New booking', 'नई बुकिंग')}</PillLink>
      </PageHead>
      <Figures
        items={[
          { label: t('Fields', 'खेत'), value: fields.length, note: `${acres(sum(fields, (field) => field.area_acres))} ${t('acres in total', 'एकड़ कुल')}` },
          { label: t('Bookings', 'बुकिंग'), value: bookings.length, note: bookings.at(-1) && `BK-${bookings.at(-1)!.id}` },
          { label: t('Billed', 'कुल बिल'), value: formatRupees(sum(invoices, totalOf)), note: t(plural(invoices.length, 'bill'), `${invoices.length} बिल`) },
          { label: t('Owes', 'बाकी'), value: formatRupees(sum(invoices, dueOf)), note: invoices.find((invoice) => dueOf(invoice) > 0)?.promise, color: sum(invoices, dueOf) > 0 ? 'bg-peach' : 'bg-cream' },
        ]}
      />
      <Panel index={2}>
        <PanelTitle
          action={
            <Button look="plain" onClick={() => setAdding(true)}>
              {t('Add field', 'खेत जोड़ें')}
            </Button>
          }
        >
          {t('Fields', 'खेत')}
        </PanelTitle>
        {adding && (
          <div className="my-4 rounded-card border border-dashed border-ink p-4">
            <StaffForm submit={t('Save field', 'खेत सहेजें')} onSubmit={add} onCancel={() => setAdding(false)}>
              <Input name="crop" label={t('Crop', 'फ़सल')} options={['Soybean', 'Wheat', 'Other'].map((value) => ({ value, label: label(value) }))} />
              <Input name="size" type="number" label={t('Field size', 'खेत का आकार')} min={0.1} />
              <Input name="unit" label={t('Unit', 'इकाई')} options={['bigha', 'acre'].map((value) => ({ value, label: label(value) }))} />
            </StaffForm>
          </div>
        )}
        <DataTable
          rows={fields}
          rowKey={(field) => field.id}
          columns={[
            { label: t('Crop', 'फ़सल'), value: (field) => label(field.crop) },
            { label: t('As told by the farmer', 'किसान ने बताया'), value: (field) => `${field.input_area} ${label(field.unit)}` },
            {
              label: t('Conversion saved', 'सहेजा हिसाब'),
              value: (field) => (field.unit === 'acre' ? '-' : `1 ${label('bigha')} = ${Number((field.area_acres / field.input_area).toFixed(3))} ${label('acre')}`),
            },
            { label: t('Acres', 'एकड़'), value: (field) => acres(field.area_acres), right: true },
          ]}
          actions={(field) => <TextLink to={managerPath(`bookings/new?farmer=${farmer.id}&field=${field.id}`)}>{t('Book', 'बुक करें')}</TextLink>}
        />
      </Panel>
      <Panel index={3}>
        <PanelTitle>{t('History', 'इतिहास')}</PanelTitle>
        <DataTable
          rows={history}
          rowKey={(entry) => `${entry.ref}-${entry.what}-${history.indexOf(entry)}`}
          columns={[
            { label: t('What', 'क्या हुआ'), value: (entry) => entry.what },
            { label: t('Date', 'तारीख़'), value: (entry) => day(entry.date) },
            { label: t('Amount', 'रकम'), value: (entry) => entry.amount, right: true },
            { label: t('Result', 'नतीजा'), value: (entry) => entry.result, look: 'status' },
          ]}
          actions={(entry) => <TextLink to={managerPath(entry.to)}>{entry.ref}</TextLink>}
        />
      </Panel>
    </>
  )
}
