import assert from 'node:assert/strict'
import test from 'node:test'
import { isOneTimeCode, validateStaff } from '../src/signInForm.ts'

test('staff can use a mobile number or an email', () => {
  for (const login of ['90000 00100', 'manager@dharti.example', ' manager@dharti.example ']) {
    assert.deepEqual(validateStaff({ login, password: 'secret' }), {}, login)
  }
})

test('staff form reports missing and wrong answers', () => {
  assert.deepEqual(validateStaff({ login: ' ', password: '' }), { login: 'required', password: 'required' })
  for (const login of ['manager', 'manager@dharti', '12345']) {
    assert.deepEqual(validateStaff({ login, password: 'secret' }), { login: 'login' }, login)
  }
})

test('a one-time code has exactly four digits', () => {
  for (const code of ['4277', '४२७७', ' 4277 ']) assert.equal(isOneTimeCode(code), true, code)
  for (const code of ['', '427', '42777', '42a7']) assert.equal(isOneTimeCode(code), false, code)
})
