import assert from 'node:assert/strict'
import test from 'node:test'
import { addBooking, addFarmer, addField, assignBooking, billJob, finishJob, giveOutTool, payInvoice, remindAll, requeueBookings, startJob, takeBackTool } from '../src/portal/actions.ts'
import { toCsv } from '../src/portal/csv.ts'
import { breakdownsOf, decisionsFor, jobsToday, searchFarmers } from '../src/portal/dashboard.ts'
import { addDays, daysBetween, demoData, fromInputDate, toInputDate } from '../src/portal/data.ts'
import { messageText } from '../src/portal/messages.ts'
import { billOf, bookingOf, dueOf, duesByVillage, findConflicts, freeOptions, invoiceStatus, leftOver, owing, queueOf, settleTool, sum, toAcres, toolsInStore, totalOf } from '../src/portal/rules.ts'

const ids = (items: { id: number }[]) => items.map((item) => item.id)
const slot = { date: '16 Jun', start: 6, end: 10, tractor: 'T-08', drill: 'SD-4', operator: 'OP-6' }

test('dashboard figures match the demo records', () => {
  assert.deepEqual(ids(queueOf(demoData)), [49, 50, 51, 52])
  assert.deepEqual(ids(jobsToday(demoData)), [42, 43, 45, 44, 47])
  assert.deepEqual(breakdownsOf(demoData), [{ code: 'T-05', bookings: ['BK-51', 'BK-52'] }])
  assert.deepEqual(
    decisionsFor(demoData).map(({ kind, ref, amount }) => [kind, ref, amount]),
    [['downtime', 'J-57', 1], ['lateTool', 'WP-02', 7], ['skipQueue', 'RQ-60', undefined], ['fuel', 'T-01', 40]],
  )
})

test('money owed leaves out paid bills and adds up by village', () => {
  assert.equal(sum(owing(demoData), dueOf), 29200)
  assert.equal(owing(demoData).length, 6)
  assert.deepEqual(duesByVillage(demoData), [
    { label: 'Depalpur', value: 16000 },
    { label: 'Hatod', value: 5000 },
    { label: 'Kampel', value: 4000 },
    { label: 'Tonk Khurd', value: 2500 },
    { label: 'Sanwer', value: 1700 },
  ])
})

test('search finds farmers by name, phone and booking number', () => {
  const names = (query: string) => searchFarmers(demoData, query).map((farmer) => farmer.name)
  assert.deepEqual(names('patidar'), ['Mohan Lal Patidar', 'Nirmala Patidar'])
  assert.deepEqual(names('9000000108'), ['Harish Verma'])
  assert.deepEqual(names('bk-42'), ['Ramesh Patel'])
  for (const query of ['BK-4', ' ', '+ ', 'nobody']) assert.deepEqual(names(query), [], query)
})

test('days convert to input dates and back, across months', () => {
  assert.equal(toInputDate('05 Jul'), '2027-07-05')
  assert.equal(fromInputDate('2027-07-05'), '05 Jul')
  assert.equal(addDays('30 Jun', 1), '01 Jul')
  assert.equal(daysBetween('22 Mar', '06 Apr'), 15)
})

test('bigha uses the district factor and rejects an unknown district', () => {
  assert.equal(toAcres(demoData, 'Indore', 4.8, 'bigha'), 3)
  assert.equal(toAcres(demoData, 'Dewas', 10, 'bigha'), 5)
  assert.equal(toAcres(demoData, 'Nowhere', 4, 'acre'), 4)
  assert.throws(() => toAcres(demoData, 'Nowhere', 4, 'bigha'))
})

test('a new farmer, field and booking are saved together', () => {
  let data = addFarmer(demoData, { name: 'Test', phone: '90000 00199', village: 'Dewas', district: 'Dewas' })
  data = addField(data, 13, { crop: 'Wheat', input_area: 4, unit: 'bigha' })
  data = addBooking(data, { farmer_id: 13, field_id: 14, service: 'seed_drill', date: '18 Jun', request_id: 57 })

  assert.equal(data.fields.at(-1)!.area_acres, 2)
  assert.deepEqual(data.bookings.at(-1), { id: 53, farmer_id: 13, field_id: 14, service: 'seed_drill', date: '18 Jun', rate: 900, received_at: '15 Jun 08:30', status: 'Queued' })
  assert.equal(data.requests.find(({ id }) => id === 57)!.status, 'Converted')
  assert.equal(demoData.bookings.length, 12)
})

test('a group booking gets the group rate and the group place in the queue', () => {
  const data = addBooking(demoData, { farmer_id: 1, field_id: 1, service: 'seed_drill', date: '18 Jun', group: 7 })
  assert.equal(data.bookings.at(-1)!.rate, 850)
  assert.equal(queueOf(data)[0].id, 53)
})

test('a busy machine, drill or operator blocks the slot, including travel', () => {
  assert.deepEqual(ids(findConflicts(demoData, 50, slot)), [48])
  assert.throws(() => assignBooking(demoData, 50, slot))

  const others = { tractor: 'T-01', drill: 'SD-2', operator: 'OP-1' }
  assert.deepEqual(findConflicts(demoData, 50, { ...slot, ...others }), [])
  assert.deepEqual(ids(findConflicts(demoData, 50, { ...slot, ...others, operator: 'OP-6' })), [48])
  // BK-48 ends at 10:00, so the next job cannot start before the travel time has passed.
  assert.deepEqual(ids(findConflicts(demoData, 50, { ...slot, start: 10, end: 12 })), [48])
  assert.deepEqual(findConflicts(demoData, 50, { ...slot, start: 11, end: 12 }), [])
})

test('free options leave out busy, broken and absent resources', () => {
  const options = freeOptions(demoData, bookingOf(demoData, 50), slot)
  assert.ok(options.length > 0)
  for (const option of options) assert.deepEqual(findConflicts(demoData, 50, option), [])
  assert.ok(!options.some(({ tractor }) => ['T-05', 'T-08', 'T-03'].includes(tractor)))
  assert.ok(!options.some(({ operator }) => ['OP-9', 'OP-10', 'OP-6', 'OP-3'].includes(operator)))
})

test('rain returns bookings to their original place and frees the machines', () => {
  const data = requeueBookings(demoData, [46, 48], 'Rain')
  assert.deepEqual(ids(queueOf(data)), [46, 48, 49, 50, 51, 52])
  assert.deepEqual(findConflicts(data, 50, slot), [])
  assert.deepEqual(data.messages.slice(0, 2).map(({ ref, kind }) => [ref, kind]), [['BK-48', 'rain'], ['BK-46', 'rain']])
})

test('one approved idle hour is taken off the bill', () => {
  const data = billJob(demoData, 57, { idle_hours: 1, reason: 'Stuck in mud', approved_by: 'farmer' })
  const invoice = data.invoices.at(-1)!
  assert.deepEqual([invoice.id, invoice.quantity, totalOf(invoice), invoice.job_id], [72, 3, 3000, 57])
  assert.equal(bookingOf(data, 43).status, 'Completed')
  assert.throws(() => billJob(data, 57, { idle_hours: 1, reason: '', approved_by: 'farmer' }), 'a job has one bill')
  assert.throws(() => billJob(demoData, 57, { idle_hours: 5, reason: '', approved_by: 'manager' }))
})

test('a booking goes from the queue to a paid bill', () => {
  let data = assignBooking(demoData, 50, { ...slot, tractor: 'T-02', drill: 'SD-2', operator: 'OP-2' })
  data = startJob(data, 50, 2213.5)
  assert.equal(data.machines.find(({ code }) => code === 'T-02')!.status, 'Working')
  assert.throws(() => finishJob(data, 60, { meter_end: 2210, idle_hours: 0, actual_acres: 5 }))
  data = finishJob(data, 60, { meter_end: 2217, idle_hours: 0, actual_acres: 5 })
  assert.equal(data.machines.find(({ code }) => code === 'T-02')!.meter, 2217)
  assert.equal(data.operators.find(({ code }) => code === 'OP-2')!.status, 'Free')
  assert.equal(billOf(data, data.jobs.at(-1)!).total, 4500)
  data = billJob(data, 60, { idle_hours: 0, reason: 'Done', approved_by: 'farmer' })
  data = payInvoice(data, 72, 4500, 'Cash', '')
  assert.equal(invoiceStatus(data.invoices.at(-1)!), 'Paid')
})

test('a payment cannot be more than the balance, and a paid bill loses its reminder', () => {
  for (const amount of [0, -1, 1701, Number.NaN]) assert.throws(() => payInvoice(demoData, 71, amount, 'Cash', ''), String(amount))

  const reminded = remindAll(demoData)
  const has = (data: typeof demoData) => data.messages.some(({ ref, kind }) => ref === 'INV-71' && kind === 'reminder')
  assert.equal(has(reminded), true)
  assert.equal(has(payInvoice(reminded, 71, 700, 'Cash', '')), true)
  assert.equal(has(payInvoice(reminded, 71, 1700, 'Cash', '')), false)
})

test('late days and damage are settled separately', () => {
  const loan = demoData.toolLoans[0]
  assert.deepEqual(settleTool(loan, 250), { days: 1, late: 3, hire: 300, lateCharge: 900, collect: 1200, refund: 750 })
  assert.deepEqual([settleTool(loan, 1400).collect, settleTool(loan, 1400).refund], [1600, 0])

  const data = takeBackTool(demoData, 12, 0, '')
  assert.equal(data.toolLoans.find(({ id }) => id === 12)!.late_days, 7)
  assert.ok(toolsInStore(data).includes('WP-02'))
  assert.ok(!toolsInStore(giveOutTool(data, 'WP-02', 1, '17 Jun')).includes('WP-02'))
  assert.ok(takeBackTool(demoData, 12, 100, 'Cracked').toolsInRepair.includes('WP-02'))
})

test('season totals add up', () => {
  assert.equal(sum(demoData.machines, ({ season }) => season.income), 3964000)
  assert.equal(leftOver(demoData.machines.find(({ code }) => code === 'T-05')!), 36320)
})

test('messages use the farmer, time and balance', () => {
  assert.match(messageText(demoData, { farmer_id: 1, kind: 'confirmed', ref: 'BK-42' }), /^नमस्ते रमेश जी,\nसीड ड्रिल की बुकिंग 15 जून को सुबह 6 बजे .* ₹900 प्रति एकड़/)
  assert.match(messageText(demoData, { farmer_id: 1, kind: 'bill', ref: 'INV-71' }), /₹2,700.*बाकी ₹1,700/)
  assert.match(messageText(demoData, { farmer_id: 8, kind: 'queue', ref: 'BK-49' }), /नंबर 1 है/)
})

test('CSV keeps commas and quotes inside a value', () => {
  assert.equal(toCsv([{ label: 'Name', value: (row: string) => row }], ['a, "b"']), '"Name"\r\n"a, ""b"""')
})
