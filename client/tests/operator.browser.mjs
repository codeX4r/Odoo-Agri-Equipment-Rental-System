import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync, existsSync, mkdtempSync, rmSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, extname, join } from 'node:path'
import { chromium } from 'playwright'

// No proxy or database. Exercise the production build against disposable API fixtures.
const fixture = id => ({
  booking: { id, status: 'scheduled', service: 'rotavator', basis: 'hour', start_at: '2026-12-23T08:00:00Z',
    end_at: '2026-12-23T11:00:00Z', farmer: { name: 'Test farmer', village: 'Village', phone: '9999999999' },
    field: { id, name: 'East', crop: 'wheat', area_acres: '3.00' }, meter: { equipment_id: id, equipment: 'T1', last_reading: '10.00' },
    resources: [{ id, name: 'T1', kind: 'tractor' }], rate: '700.00' },
  job: null, broken: false, bill: null,
})
const records = [fixture(1), fixture(2), fixture(3)]
let owner = 7
let role = 'operator'
const repair = {
  id: 11, status: 'reported', machine_code: 'T1', machine_type: 'tractor', kind: 'breakdown', issue: 'Oil leak',
  assigned_to_id: 7, assigned_at: null, reported_at: '2026-01-01T00:00:00Z', plan: { meter_hours: '15', hours_left: '50' },
  events: [{ id: 1, status: 'reported', created_at: '2026-01-01T00:00:00Z' }], parts: [],
}
const inventory = [{ id: 9, name: 'Filter', stock: 10 }]
const rentals = { bookings: [1,2].map(id => ({ ...fixture(id), ahead: [], job: {
  id, booking_id: id, version: 2, status: 'awaiting_approval', pauses: [], meter_start: '10', meter_end: '11',
  idle_hours: '0', earlier_hours: '0', billing: { amount: '700', quantity: '1', basis: 'hour', rate: '700' },
} })), requests: [], invoices: [], harvests: [], tools: [] }
const writes = []
let unavailable = false
let limited = false
let drop = true
let update = 0
let photoError = 0
let expired = false
let hold = false
let csrf = false
const receipts = new Map()
const posts = []
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const path = url.pathname
  if (!path.startsWith('/api/')) {
    const name = path.startsWith('/portal/') || path.startsWith('/sign-in') ? 'index.html' : path.slice(1)
    if (!existsSync(join('dist', name))) return res.writeHead(404).end()
    res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2' })[extname(name)] || 'image/svg+xml')
    const bytes = readFileSync(join('dist', name))
    return res.end(name === 'sw.js' ? bytes.toString().replace('dharti-operator-', 'dharti-operator-' + update) : bytes)
  }
  res.setHeader('Content-Type', 'application/json')
  const reply = (data, status = 200) => res.writeHead(status).end(JSON.stringify(data))
  const fail = (code, status) => reply({ error: { code, message: code } }, status)
  if (expired) return fail('NOT_SIGNED_IN', 401)
  if (unavailable) return fail('DOWN', 503)
  if (path.endsWith('/auth/me')) {
    res.setHeader('X-Session-Expires', new Date(Date.now() + 3600000).toISOString())
    res.setHeader('X-Operator-Sync', '1')
    res.setHeader('X-Portal-Sync', '1')
    return reply({ user: { id: owner, role, name: 'Test', active: true }, csrf_token: 'test-memory-token' })
  }
  if (path.endsWith('/times')) return fail('DOWN', 503)
  if (path.endsWith('/me/farmer')) return reply({ name: 'Test', fields: [{ ...fixture(1).booking.field, unit: 'acre', input_area: '3' }] })
  if (path.endsWith('/me/rentals')) return reply(rentals)
  if (path.endsWith('/mechanic/dashboard')) return reply({ tickets: repair.status === 'fixed' ? [] : [repair], inventory })
  if (path.endsWith('/mechanic/parts')) return reply({ items: inventory })
  if (path.endsWith('/tickets/11')) return reply(repair)
  if (path.endsWith('/bookings')) return reply({ items: owner === 7 ? records.filter(w => w.booking.status === url.searchParams.get('status')) : [] })
  if (owner !== 7 && path.endsWith('/work')) return fail('NOT_FOUND',404)
  if (path.endsWith('/work')) return reply(records[Number(path.split('/').at(-2)) - 1])
  if (req.method === 'GET') return reply({ items: [], weather: null })
  let raw = ''
  for await (const chunk of req) raw += chunk
  const body = JSON.parse(raw)
  const key = req.headers['idempotency-key']
  if (role !== 'operator') {
    assert.equal(req.headers['x-portal-account'], role + ':7')
    assert.ok(key)
    writes.push(path.split('/').at(-1))
    if (path.endsWith('/requests')) {
      assert.equal(body.wanted_date,'2030-05-05')
      assert.deepEqual(body.expected_field, { crop: 'wheat', area_acres: '3.00' })
      const request = { ...body, id: 72 }
      rentals.requests.push(request)
      return reply(request)
    }
    if (role === 'farmer') {
      assert.equal(req.headers['if-match'], '"2"')
      if (path.endsWith('/dispute')) return fail('STALE_VERSION',409)
      return reply(rentals.bookings[0].job = { ...rentals.bookings[0].job, version: 3, status: 'approved' })
    }
    assert.deepEqual(JSON.parse(req.headers['x-ticket-snapshot']), [11, null, repair.status, repair.events.length])
    if (path.endsWith('/photos')) {
      assert.ok(body.content_base64.startsWith('/9j/'))
      return reply({ id: 11, photo_id: key })
    }
    if (body.status === 'fixed') {
      assert.deepEqual(body.parts, [{ part_id: 9, quantity: 2 }])
      assert.equal(body.work_done, 'Replaced two filters')
    }
    repair.status = body.status
    repair.events.push({ id: repair.events.length + 1, status: body.status, created_at: new Date().toISOString() })
    return reply({ ...repair, ...body })
  }
  const snapshot = req.headers['x-work-snapshot']
  const id = JSON.parse(snapshot)[0]
  const w = records[id - 1]
  const action = path.split('/').at(-1)
  posts.push({ action, key, id, raw, snapshot })
  assert.equal(req.headers['x-operator-id'], '7')
  assert.equal(req.headers['x-csrf-token'], 'test-memory-token')
  if (receipts.has(key)) {
    const original = posts.find(p => p.key === key)
    assert.equal(original.raw, raw)
    assert.equal(original.snapshot, snapshot)
    return reply(receipts.get(key))
  }
  if (limited) {
    limited = false
    res.setHeader('Retry-After', '2')
    return fail('RATE_LIMITED', 429)
  }
  if (hold) return
  if (csrf) {
    csrf = false
    return fail('BAD_CSRF_TOKEN', 403)
  }
  if (id === 2) return fail('WORK_CHANGED', 409)
  if (id === 3) return fail('NOT_FOUND', 404)
  let result
  if (action === 'jobs') {
    if (Number(body.meter_start) < 10) return fail('METER_TOO_LOW', 422)
    w.booking.status = 'in_progress'
    w.booking.meter.last_reading = '10.00'
    result = w.job = { id: 42, booking_id: id, version: 1, status: 'running', meter_start: '10.00', photos: [], pauses: [], earlier_hours: '0' }
  } else if (action === 'fuel') {
    assert.equal(body.litres, '6')
    assert.equal(body.job_id, 42)
    result = { id: 87 }
  } else if (action === 'photos') {
    assert.ok(body.content_base64.startsWith('/9j/'))
    if (photoError) return fail('TOO_LARGE', photoError)
    assert.equal(req.headers['if-match'], '"1"')
    w.job.photos.push({ id: 123, filename: body.filename })
    result = { id: 123, job_id: 42, version: ++w.job.version }
  } else if (action === 'finish') {
    assert.equal(body.photo_id, 123)
    assert.equal(req.headers['if-match'], '"2"')
    result = w.job = { ...w.job, version: 3, status: 'awaiting_approval', ...body }
  } else throw Error(action)
  receipts.set(key, structuredClone(result))
  if (drop && action === 'jobs') {
    drop = false
    return req.socket.destroy()
  }
  reply(result)
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const root = 'http://127.0.0.1:' + server.address().port + '/portal/operator'
const temp = realpathSync(tmpdir())
const profile = mkdtempSync(join(temp, 'dharti-offline-test-'))
let context
let page
const errors = []
async function launch(offline = false) {
  context = await chromium.launchPersistentContext(profile, {
    channel: process.env.CHROME_CHANNEL || 'chrome', headless: true, offline, viewport: { width: 360, height: 780 },
  })
  context.setDefaultTimeout(12000)
  context.on('page', p => p.on('pageerror', e => { errors.push(e); console.error(e.message) }))
  await context.addInitScript(() => {
    if ('ServiceWorkerRegistration' in window) Object.defineProperty(ServiceWorkerRegistration.prototype, 'sync', { value: undefined })
  })
  for (const tab of context.pages()) if (tab.url() !== 'about:blank') await tab.close()
  page = await context.newPage()
}
const wait = text => page.getByText(text, { exact: false }).first().waitFor()
const click = name => page.getByRole('button', { name, exact: true }).first().click()
const fill = (name, value) => page.locator('[name="' + name + '"]').first().fill(value)
const start = async (id, value = '10') => {
  await page.goto(root + '/jobs/' + id)
  await fill('meter_start', value)
  await click('Start work')
}
const file = { name: 'field.png', mimeType: 'image/png', buffer: Buffer.alloc(0) }
try {
  await launch()
  role = 'farmer'
  const farmer = root.replace('operator','farmer')
  await page.goto(farmer + '/bookings')
  await page.locator('select').first().selectOption('en')
  await wait('Online')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  await wait('Offline')
  await page.getByRole('button', { name: 'Yes, it is right' }).first().click()
  await wait('1 pending')
  await fill('reason', 'Wrong meter')
  await click('No, it is wrong')
  await wait('2 pending')
  await page.goto(farmer + '/request?machine=tractor')
  await click('Send request')
  await wait('3 pending')
  await page.reload()
  await wait('Request saved')
  const pending = page.locator('main button[aria-expanded]').first()
  await pending.click()
  const requestRow = page.locator('li').filter({ hasText: 'Request a machine' }).filter({ hasText: 'Change details' }).last()
  await requestRow.getByRole('button', { name: 'Change details' }).click()
  const wanted = page.locator('input[name=wanted_date]').first()
  const previous = await wanted.inputValue()
  await wanted.fill('2030-05-05')
  page.once('dialog', dialog => dialog.dismiss())
  await click('Save changes')
  await page.reload()
  await wait(previous)
  await pending.click()
  await requestRow.getByRole('button', { name: 'Change details' }).click()
  await wanted.fill('2030-05-05')
  page.once('dialog', dialog => dialog.accept())
  await click('Save changes')
  await wait('2030-05-05')
  await page.reload()
  await wait('2030-05-05')
  await wait('3 pending')
  assert.deepEqual(writes, [])
  await context.setOffline(false)
  await wait('Conflict')
  assert.deepEqual(writes, ['approve','dispute','requests'])
  console.log('Farmer offline decisions, rental request, stale job and independent sync passed')
  role = 'mechanic'
  await page.goto(root.replace('operator','mechanic') + '/tickets/11')
  await page.locator('select').first().selectOption('en')
  await wait('Online')
  await context.setOffline(true)
  await page.reload()
  await click('Start repair')
  await wait('1 pending')
  await page.locator('input[type=file]').setInputFiles({ name: 'repair.png', mimeType: 'image/png',
    buffer: await page.locator('main').screenshot() })
  await wait('2 pending')
  await page.locator('[name=extra]').selectOption('9')
  await fill('work_done','Replaced filter')
  await fill('hours_spent','2')
  await fill('next_service_hours','100')
  await click('Mark as fixed')
  await wait('3 pending')
  await wait('Replaced filter')
  await pending.click()
  const completion = page.locator('li').filter({ hasText: 'Replaced filter' }).last()
  await completion.getByRole('button', { name: 'Change details' }).click()
  await fill('work_done','Replaced two filters')
  await fill('part-9','2')
  page.once('dialog', dialog => dialog.accept())
  await click('Save changes')
  await wait('Replaced two filters')
  await page.reload()
  await wait('3 pending')
  await context.setOffline(false)
  await wait('Online')
  assert.deepEqual(writes.slice(3), ['status','photos','status'])
  console.log('Mechanic offline status, photo, notes, parts and completion passed')
  role = 'operator'
  await page.goto(root)

  await wait('Online · all work synchronized')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.evaluate(() => localStorage.setItem('staff-language','en'))
  await context.setOffline(true)
  await page.goto(root + '/jobs/2')
  await fill('meter_start', '10')
  await page.getByRole('button', { name: 'Start work', exact: true }).evaluate(button => {
    button.click()
    button.click()
  })
  await wait('1 pending')
  await start(1)
  await fill('litres','2')
  await fill('cost','150')
  await click('Save diesel')
  file.buffer = await page.locator('main').screenshot()
  await page.locator('input[type=file]').setInputFiles(file)
  await fill('meter_end','13')
  await click('Send to farmer for approval')
  await wait('5 pending')
  await page.reload()
  await wait('Waiting for server confirmation')
  assert.equal(posts.length,0)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await context.close()
  await launch(true)
  await page.goto(root)
  await wait('5 pending')
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('test-memory-token')),false)
  const status = page.getByRole('button', { name: /Offline.*5 pending/ })
  await status.press('Enter')
  const diesel = page.locator('li').filter({ hasText: 'Litres' }).last()
  await diesel.getByRole('button', { name: 'Change details' }).click()
  await fill('litres','6')
  page.once('dialog', dialog => dialog.accept())
  await click('Save changes')
  await wait('5 pending')
  await diesel.getByRole('button', { name: 'Change details' }).waitFor()
  assert.equal(await status.getAttribute('aria-expanded'), 'true')
  await status.press('Space')
  assert.equal(await status.getAttribute('aria-expanded'), 'false')
  assert.ok(await page.evaluate(async () => {
    const files = await Promise.all((await caches.keys()).map(async key => (await caches.open(key)).keys()))
    return files.flat().every(r => !new URL(r.url).pathname.startsWith('/api/'))
  }))
  console.log('Offline start, duplicate click, diesel, photo, completion, reload, mobile keyboard and full restart without Background Sync passed')
  const other = await context.newPage()
  await other.goto(root)
  unavailable = true
  await context.setOffline(false)
  await wait('Server unavailable')
  unavailable = false
  await page.getByText('1 pending', { exact: false }).first().waitFor({ timeout: 45000 })
  await wait('Conflict detected')
  assert.deepEqual([...receipts.values()].map(r=>r.id), [42,87,123,42])
  assert.equal(new Set(posts.filter(p => p.id === 1 && p.action === 'jobs').map(p=>p.key)).size,1)
  await other.close()
  console.log('Restore, conflict isolation, competing tabs, lost receipt and ID mapping passed')
  await start(3)
  await wait('2 pending')
  await page.reload()
  await wait('Conflict detected')
  await page.locator('main button[aria-expanded]').first().click()
  await wait('NOT_FOUND')
  await wait('WORK_CHANGED')
  owner = 8
  await page.reload()
  await wait('Online · all work synchronized')
  assert.ok(!(await page.locator('body').innerText()).includes('Test farmer'))
  owner = 7
  expired = true
  await page.reload()
  await page.waitForURL(/sign-in|signin|login/)
  expired = false
  await page.goto(root)
  await wait('2 pending')
  await page.evaluate(() => localStorage.setItem('staff-language','hi'))
  await page.reload()
  await wait('जाँचें')
  await page.evaluate(() => localStorage.setItem('staff-language','en'))
  await page.goto(root)
  await wait('2 pending')
  update++
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    await reg.update()
  })
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting)
  await page.close()
  page = await context.newPage()
  await page.goto(root)
  await wait('2 pending')
  assert.ok(await page.evaluate(async () => (await caches.keys()).some(k => k.startsWith('dharti-operator-1'))))
  console.log('Service worker upgrade preserved work')
  records.push(fixture(4), fixture(5), fixture(6))
  await page.locator('main button[aria-expanded]').first().click()
  await click('Retry now')
  await page.locator('a[href="/portal/operator/jobs/4"]').waitFor()
  await start(4, '9')
  await wait('3 pending')
  await page.locator('main button[aria-expanded]').first().click()
  await wait('METER_TOO_LOW')
  await fill('meter_start', '10')
  limited = true
  const before = Date.now()
  page.once('dialog', dialog => dialog.accept())
  await click('Save correction')
  await wait('RATE_LIMITED')
  await page.waitForFunction(() => document.body.innerText.includes('2 pending'), undefined, { timeout: 14000 })
  assert.ok(Date.now() - before >= 2000)
  const corrected = posts.filter(p => p.id === 4)
  assert.notEqual(corrected[0].key, corrected[1].key)
  assert.equal(corrected[1].key, corrected[2].key)
  console.log('Invalid meter, correction with fresh key and HTTP 429 backoff passed')
  photoError = 413
  await page.locator('input[type=file]').last().setInputFiles(file)
  await wait('TOO_LARGE')
  await page.locator('img[src^="blob:"]').first().waitFor()
  photoError = 0
  csrf = true
  await page.locator('input[name=photo]').setInputFiles(file)
  page.once('dialog', dialog => dialog.accept())
  await click('Save correction')
  await wait('2 pending')
  assert.equal(records[3].job.photos.length, 1)
  console.log('Rejected attachment, retained preview, replacement and CSRF renewal passed')
  hold = true
  await start(5)
  await wait('3 pending')
  await page.waitForTimeout(350)
  assert.ok(posts.some(p => p.id === 5))
  await page.close()
  hold = false
  page = await context.newPage()
  await page.goto(root)
  await wait('2 pending')
  assert.equal(records[4].job.id,42)
  assert.equal(new Set(posts.filter(p => p.id === 5).map(p => p.key)).size,1)
  console.log('Closing a tab during transfer recovered the abandoned claim')
  await page.addInitScript(() => {
    const original = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function(...args) {
      if (this.name === 'queue') throw new DOMException('No space', 'QuotaExceededError')
      return original.apply(this,args)
    }
  })
  await start(6)
  await wait('Storage full')
  assert.equal(posts.some(p => p.id===6),false)
  await page.close()
  page = await context.newPage()
  await page.addInitScript(() => { Object.defineProperty(window,'indexedDB',{value:undefined}) })
  await page.goto(root)
  await wait('Device storage unavailable')
  console.log('Quota exhaustion and IndexedDB unavailable passed')
  assert.deepEqual(errors, [])
  console.log('Removed assignment, account isolation, session expiry, sign-in and Hindi passed')
} catch (error) {
  if (page && !page.isClosed()) console.error(page.url(), (await page.locator('body').innerText()).slice(0,1500), posts.map(p=>p.action))
  throw error
} finally {
  await context?.close()
  server.close()
  if (dirname(realpathSync(profile)) === temp && profile.startsWith(join(temp, 'dharti-offline-test-'))) {
    rmSync(profile, { recursive: true, maxRetries: 5 })
  }
}
