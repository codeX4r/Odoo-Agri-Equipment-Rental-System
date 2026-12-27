import assert from 'node:assert/strict'
import test from 'node:test'
import { problemFor, validateAccount } from '../src/signInForm.ts'

test('sign-in needs an email and a password of any length', () => {
  for (const email of ['manager@dharti.example', ' manager@dharti.example ']) assert.deepEqual(validateAccount({ email, password: '12345' }), {}, email)
  assert.deepEqual(validateAccount({ email: ' ', password: '' }), { email: 'required', password: 'required' })
  for (const email of ['manager', 'manager@dharti', '90000 00100']) assert.deepEqual(validateAccount({ email, password: 'x' }), { email: 'email' }, email)
})

test('a new farmer account needs a name, mobile number, place and long password', () => {
  const form = { name: 'Demo Farmer', email: 'new@dharti.example', phone: '9000000101', state: 'Madhya Pradesh', district: '1', village: 'Sanwer', password: '1234567890' }
  assert.deepEqual(validateAccount(form, true), {})
  assert.deepEqual(validateAccount({ ...form, phone: '९०००० ००१०१' }, true), {})
  assert.deepEqual(validateAccount({ ...form, name: ' ', phone: '123', password: '123456789' }, true), { name: 'required', phone: 'phone', password: 'short' })
  assert.deepEqual(validateAccount({ ...form, phone: ' ', state: '', district: '', village: ' ' }, true), { phone: 'required', state: 'required', district: 'required', village: 'required' })
})

test('a changed password must be long and different', () => {
  assert.deepEqual(validateAccount({ password: '12345', newPassword: '1234567890' }), {})
  assert.deepEqual(validateAccount({ password: '12345', newPassword: '12345' }), { newPassword: 'short' })
  assert.deepEqual(validateAccount({ password: '1234567890', newPassword: '1234567890' }), { newPassword: 'same' })
})

test('unknown server errors never look like a wrong password', () => {
  assert.equal(problemFor('WRONG_LOGIN'), 'wrongLogin')
  for (const code of ['UNREACHABLE', 'SERVICE_UNAVAILABLE', 'SERVER_ERROR']) assert.equal(problemFor(code), 'unavailable')
})
