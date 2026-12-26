import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyRequest, parseFieldSize, parsePhone, toRequest, validateRequest } from '../src/requestForm.ts'

const today = '2027-06-15'
const validRequest = {
  ...emptyRequest,
  name: 'Demo Farmer 9',
  phone: '90000 00109',
  village: 'Manglia',
  machine: 'seedDrill',
  fieldSize: '5',
  date: '2027-06-16',
}

test('accepts a complete request, including one for today', () => {
  assert.deepEqual(validateRequest(validRequest, today), {})
  assert.deepEqual(validateRequest({ ...validRequest, date: today }, today), {})
})

test('reports every missing answer in an empty form', () => {
  assert.deepEqual(validateRequest(emptyRequest, today), {
    name: 'required',
    phone: 'required',
    village: 'required',
    machine: 'required',
    date: 'required',
    fieldSize: 'fieldSize',
  })
})

test('treats spaces as an empty answer', () => {
  assert.equal(validateRequest({ ...validRequest, name: '   ' }, today).name, 'required')
})

test('rejects a past date', () => {
  assert.equal(validateRequest({ ...validRequest, date: '2027-06-14' }, today).date, 'date')
})

test('does not ask for a field size for small tools', () => {
  assert.deepEqual(validateRequest({ ...validRequest, machine: 'tool', fieldSize: '' }, today), {})
})

test('reads the usual ways to write a mobile number', () => {
  for (const phone of ['9000000109', '90000 00109', '+91 90000-00109', '919000000109', '09000000109', '९०००० ००१०९']) {
    assert.equal(parsePhone(phone), '9000000109', phone)
  }
  for (const phone of ['12345', '5000000109', '90000001090', 'abc']) {
    assert.equal(parsePhone(phone), null, phone)
  }
})

test('accepts only field sizes above zero', () => {
  assert.equal(parseFieldSize('4.8'), 4.8)
  assert.equal(parseFieldSize('१२'), 12)
  for (const size of ['', '0', '-3', '5 acre', '1e3', 'Infinity']) {
    assert.equal(parseFieldSize(size), null, size)
  }
})

test('the request is sent with the names and digits the server uses', () => {
  assert.deepEqual(toRequest({ ...validRequest, fieldSize: '४.८', note: ' ' }), {
    name: 'Demo Farmer 9', phone: '9000000109', village: 'Manglia', district: 'Indore', machine: 'seed_drill',
    wanted_date: '2027-06-16', is_group: false, crop: 'Soybean', input_area: '4.8', unit: 'bigha',
  })
  assert.equal('crop' in toRequest({ ...validRequest, machine: 'tool' }), false) // tools have no field
})
