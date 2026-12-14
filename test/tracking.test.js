import { test } from 'node:test'
import assert from 'node:assert/strict'
import { broadcastLocation, subscribeToShuttles } from '../src/lib/tracking.js'

test('rider feed expires fixes using server time and clears the map on disconnect', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 })
  const original = globalThis.EventSource
  let stream, feed
  globalThis.EventSource = class {
    constructor(url) { this.url = url; stream = this }
    close() { this.closed = true }
  }
  t.after(() => { globalThis.EventSource = original })
  const unsubscribe = subscribeToShuttles(next => { feed = next })
  assert.equal(stream.url, '/api/shuttles/stream')
  const snapshot = {
    serverTime: 50_000,
    shuttles: [
      { id: 'expired', updatedAt: 100 },
      { id: 'old', updatedAt: 6_000 },
      { id: 'fresh', updatedAt: 50_000 },
    ],
  }
  stream.onmessage({ data: JSON.stringify(snapshot) })
  assert.equal(feed.connected, true)
  assert.deepEqual(feed.shuttles.map(item => item.id), ['old', 'fresh'])
  t.mock.timers.tick(1001)
  assert.deepEqual(feed.shuttles.map(item => item.id), ['fresh'])
  stream.onerror()
  assert.deepEqual(feed, { connected: false, shuttles: [] })
  unsubscribe()
  assert.equal(stream.closed, true)
})

function mockGps(t) {
  const gps = {
    watchPosition(success, failure) {
      this.success = success
      this.failure = failure
      return ++this.watched
    },
    clearWatch(id) { this.cleared.push(id) },
    cleared: [],
    watched: 0,
  }
  navigator.geolocation = gps
  t.after(() => { delete navigator.geolocation })
  return gps
}

const coords = { latitude: 26.862, longitude: 75.813, heading: 120, speed: 5, altitude: 600 }

test('driver sends only fresh, throttled fixes and stops all sharing on cleanup', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 })
  const gps = mockGps(t)
  const sent = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    sent.push({ url, ...options })
    return Response.json({ shuttle: { id: 'bus-1' } })
  })
  const accepted = []
  const cancel = broadcastLocation('bus-1', shuttle => accepted.push(shuttle), assert.fail)
  t.mock.timers.tick(20_000)
  assert.equal(gps.watched, 1, 'avoid repeating a pending permission prompt')
  await gps.success({ coords, timestamp: Date.now() - 60_000 })
  assert.equal(sent.length, 0)
  await gps.success({ coords, timestamp: Date.now() })
  await gps.success({ coords, timestamp: Date.now() })
  assert.equal(sent.length, 1)
  assert.equal(sent[0].url, '/api/driver/location')
  assert.equal(sent[0].method, 'POST')
  assert.deepEqual(JSON.parse(sent[0].body), { id: 'bus-1', lat: 26.862, lng: 75.813, heading: 120, speed: 5 })
  assert.deepEqual(accepted, [{ id: 'bus-1' }])
  t.mock.timers.tick(15_001)
  assert.equal(gps.watched, 2)
  assert.equal(sent.length, 1)
  cancel()
  t.mock.timers.tick(15_001)
  await gps.success({ coords, timestamp: Date.now() })
  assert.deepEqual(gps.cleared, [1, 2])
  assert.equal(gps.watched, 2)
  assert.equal(sent.length, 1)
})

test('denied GPS permission and expired driver sessions report fatal errors', async t => {
  const gps = mockGps(t)
  const errors = []
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'Session expired' }, { status: 401 }))
  const cancel = broadcastLocation('bus-2', assert.fail, (...args) => errors.push(args))
  t.after(cancel)
  gps.failure({ code: 1 })
  assert.equal(errors[0][1], true)
  await gps.success({ coords, timestamp: Date.now() })
  assert.deepEqual(errors[1], ['Session expired', true, 401])
})

test('a late location response cannot resume sharing after Stop', async t => {
  const gps = mockGps(t)
  const pending = Promise.withResolvers()
  let signal
  t.mock.method(globalThis, 'fetch', (url, options) => {
    signal = options.signal
    return pending.promise
  })
  const events = []
  const cancel = broadcastLocation('bus-3', value => events.push(value), error => events.push(error))
  const publishing = gps.success({ coords, timestamp: Date.now() })
  cancel()
  assert.equal(signal.aborted, true)
  pending.resolve(Response.json({ shuttle: { id: 'bus-3' } }))
  await publishing
  assert.deepEqual(events, [])
})
