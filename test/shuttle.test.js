import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import express from 'express'
import { createDriver } from '../server/drivers.js'
import { createShuttleRouter } from '../server/shuttles.js'

const credentials = { username: 'driver1', password: randomUUID() }
const account = await createDriver(credentials.username, 'Campus bus', credentials.password)
const { username, name, id } = account
const position = { lat: 26.862, lng: 75.814, speed: 4, heading: 91 }

async function setup(t, drivers = [account]) {
  let time = 1_000_000
  const app = express()
  app.use('/api', createShuttleRouter(drivers, () => time))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const origin = 'http://127.0.0.1:' + server.address().port
  const get = (path, cookie = '') => fetch(origin + '/api/' + path, { headers: { cookie } })
  const post = (path, data = {}, cookie = '', headers = {}) => fetch(origin + '/api/driver/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie, origin, ...headers },
    body: JSON.stringify(data),
  })
  async function login(driver = account) {
    const { username, name, id } = driver
    const response = await post('login', { username, password: credentials.password })
    assert.deepEqual(await response.json(), { driver: { username, name, id } })
    const cookie = response.headers.get('set-cookie')
    assert.match(cookie, /HttpOnly/)
    assert.match(cookie, /SameSite=Strict/)
    return cookie.split(';')[0]
  }
  return { get, post, login, advance: ms => { time += ms } }
}

test('no built-in accounts and no unauthenticated publishing', async t => {
  const { get, post } = await setup(t, [])
  assert.equal((await post('login', credentials)).status, 503)
  assert.deepEqual(await (await get('driver/session')).json(), { driver: null })
  for (const path of ['location', 'stop', 'logout']) {
    assert.equal((await post(path, position)).status, 401)
  }
  assert.deepEqual((await (await get('shuttles')).json()).shuttles, [])
})

test('driver sign-in rejects cross-origin, invalid and rate-limited attempts', async t => {
  const { post, advance, login } = await setup(t)
  assert.equal((await post('login', credentials, '', { origin: 'https://example.com' })).status, 403)
  assert.equal((await post('login', credentials, '', { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await post('login', { ...credentials, password: randomUUID() })).status, 401)
  for (let n = 1; n < 8; n++) assert.equal((await post('login')).status, 401)
  assert.equal((await post('login', credentials)).status, 429)
  advance(15 * 60_000)
  await login()
})

test('the server assigns the shuttle and timestamps, validates fixes and revokes old sessions', async t => {
  const { get, post, login, advance } = await setup(t)
  const cookie = await login()
  assert.deepEqual(await (await get('driver/session', cookie)).json(), { driver: { username, name, id } })
  assert.equal((await post('location', { ...position, id: randomUUID() }, cookie)).status, 401)
  for (const invalid of [{ lng: 0 }, { lat: '26.862' }, { speed: -1 }, { heading: 400 }]) {
    assert.equal((await post('location', { ...position, ...invalid }, cookie)).status, 400)
  }
  const fix = await post('location', { ...position, name: 'Other', updatedAt: 0 }, cookie)
  assert.deepEqual(await fix.json(), { shuttle: { id, name, ...position, updatedAt: 1_000_000 } })
  assert.equal((await post('location', position, cookie)).status, 429)
  const replacement = await login()
  assert.equal((await post('location', position, cookie)).status, 401)
  assert.deepEqual((await (await get('shuttles')).json()).shuttles, [])
  assert.equal((await post('location', position, replacement)).status, 200)
  advance(8 * 60 * 60_000)
  assert.equal((await post('location', position, replacement)).status, 401)
})

test('two drivers can publish independently and cannot stop each other', async t => {
  const second = await createDriver('driver2', 'Second bus', credentials.password)
  const { post, get, login } = await setup(t, [account, second])
  const firstSession = await login()
  const secondSession = await login(second)
  await post('location', position, firstSession)
  await post('location', { ...position, lat: 26.86 }, secondSession)
  const ids = async () => (await (await get('shuttles')).json()).shuttles.map(bus => bus.id)
  assert.deepEqual(await ids(), [id, second.id])
  assert.equal((await post('stop', { id: second.id }, firstSession)).status, 401)
  assert.deepEqual(await ids(), [id, second.id])
  await post('logout', {}, firstSession)
  assert.deepEqual(await ids(), [second.id])
})

test('riders see an initial snapshot, updates, expiry, stop and logout over SSE', { timeout: 10_000 }, async t => {
  const { get, post, login, advance } = await setup(t)
  const cookie = await login()
  const stream = await get('shuttles/stream')
  assert.match(stream.headers.get('content-type'), /text\/event-stream/)
  const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader()
  t.after(() => reader.cancel())
  let buffer = ''
  async function nextSnapshot() {
    while (!buffer.includes('\n\n')) {
      const { done, value } = await reader.read()
      assert.equal(done, false)
      buffer += value
    }
    const end = buffer.indexOf('\n\n')
    const data = JSON.parse(buffer.slice('data: '.length, end))
    buffer = buffer.slice(end + 2)
    return data
  }
  assert.deepEqual(await nextSnapshot(), { shuttles: [], serverTime: 1_000_000 })
  await post('location', { ...position, id }, cookie)
  assert.deepEqual((await nextSnapshot()).shuttles, [{ id, name, ...position, updatedAt: 1_000_000 }])
  advance(45_000)
  assert.deepEqual(await nextSnapshot(), { shuttles: [], serverTime: 1_045_000 })
  for (const path of ['stop', 'logout']) {
    await post('location', position, cookie)
    assert.equal((await nextSnapshot()).shuttles.length, 1)
    assert.equal((await post(path, { id }, cookie)).status, 200)
    assert.deepEqual((await nextSnapshot()).shuttles, [])
  }
  assert.equal((await post('location', position, cookie)).status, 401)
})
