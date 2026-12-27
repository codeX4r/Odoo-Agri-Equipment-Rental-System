import assert from 'node:assert/strict'
import test from 'node:test'
import { toCsv } from '../src/portal/csv.ts'
import { readFarmers } from '../src/portal/manager/farmerCsv.ts'
import { bookingMessage, billMessage, toolMessage } from '../src/portal/farmerMessages.ts'
import type { Invoice } from '../src/portal/manager/office.ts'
import type { Booking } from '../src/portal/operator/work.ts'
import type { Loan } from '../src/portal/manager/tools.ts'
import { seasonOf, startOf } from '../src/portal/owner/period.ts'

test('CSV keeps commas and quotes inside a value', () => {
  assert.equal(toCsv([{ label: 'Name', value: (row: string) => row }], ['a, "b"']), '"Name"\r\n"a, ""b"""')
})

test('real messages follow the booking and list every job on the bill', () => {
  const booking = { status: 'scheduled', service: 'seed_drill', start_at: '2027-06-15T00:30:00.000Z', rate: '900.00', basis: 'acre', wait_reason: null, farmer: { name: 'Ramesh' }, resources: [{ id: 1, kind: 'operator', name: 'Suresh' }] } as unknown as Booking
  assert.equal(bookingMessage(booking, null), 'नमस्ते Ramesh जी,\nसीड ड्रिल की बुकिंग 15 जून को सुबह 6 बजे के लिए पक्की है। दर ₹900 प्रति एकड़ है। ऑपरेटर: Suresh।\n- धरती एग्री रेंटल्स')
  assert.match(bookingMessage({ ...booking, status: 'queued', start_at: null, wait_reason: 'Rain' }, 2), /आगे बढ़ानी पड़ी है। .*नंबर 2 है/)

  const line = { service: 'seed_drill', basis: 'acre', quantity: '3.00', rate: '900.00', amount: '2700.00' }
  const invoice = { id: 71, farmer: { name: 'Ramesh' }, total: '3150.50', paid: '1000.00', balance: '2150.50', status: 'partial', lines: [line, { ...line, quantity: '0.50', amount: '450.50' }], tools: [] } as unknown as Invoice
  assert.match(billMessage(invoice), /3 एकड़ × ₹900 = ₹2,700\nसीड ड्रिल: 0\.5 एकड़.*₹450\.50\nकुल ₹3,150\.50। मिले ₹1,000, बाकी ₹2,150\.50।/)
  const tool = { loan_id: 1, code: 'BS-03', kind: 'battery_sprayer', hire: '300.00', late_days: 3, late_charge: '900.00', extra_damage: '0.00', amount: '1200.00' }
  assert.match(billMessage({ ...invoice, tools: [tool] } as unknown as Invoice), /बैटरी स्प्रेयर BS-03: किराया ₹300 \+ 3 दिन देर ₹900 = ₹1,200/)
  assert.match(billMessage({ ...invoice, status: 'paid' }), /पूरा भुगतान मिल गया/)
})

test('a tool reminder says how late it is', () => {
  const loan = { tool: { code: 'BS-03', kind: 'battery_sprayer' }, farmer: { name: 'Sunita' }, due_on: '2027-06-10', late_days: 3, status: 'overdue', late_rate: '300.00' } as Loan
  assert.match(toolMessage(loan), /BS-03 10 जून को लौटाना था। 3 दिन की देर .* ₹300 प्रति दिन/)
  assert.match(toolMessage({ ...loan, status: 'out' }), /लौटाने की तारीख़ 10 जून है/)
})

test('seasons and weeks start on the right day', () => {
  assert.deepEqual(['2026-12-26', '2027-05-31', '2027-06-01', '2027-10-31'].map((day) => seasonOf(day).from), ['2026-11-01', '2026-11-01', '2027-06-01', '2027-06-01'])
  assert.equal(seasonOf('2027-03-15').name[0], 'Rabi season (from November)')
  assert.equal(startOf('week', '2026-12-26'), '2026-12-21') // Saturday back to Monday
  assert.equal(startOf('week', '2026-12-27'), '2026-12-21') // Sunday belongs to the same week
})

test('a farmer list is read from CSV with any column order, quotes and Hindi', () => {
  const file = '\uFEFFPhone,Name,Village,District,Old Due,Unit,Extra\r\n9000000101,"Patel, Ramesh ""Bhai""",सांवेर,Indore,500,Bigha,x\r\n\r\n'
  assert.deepEqual(readFarmers(file), { rows: [{ name: 'Patel, Ramesh "Bhai"', phone: '9000000101', village: 'सांवेर', district: 'Indore', unit: 'bigha', old_due: '500' }], missing: [] })
  assert.deepEqual(readFarmers('name,phone\nA,1').missing, ['village', 'district'])
})
