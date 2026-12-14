import { randomBytes } from 'node:crypto'
import express from 'express'
import { authenticate, loadDrivers } from './drivers.js'

const sessionLifetime = 8 * 60 * 60 * 1000
const positionLifetime = 45_000
const cookieName = 'mapsnit_driver'

function cookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure || req.get('origin')?.startsWith('https://') || process.env.NODE_ENV === 'production',
    path: '/api/driver',
  }
}

function tokenFrom(req) {
  return req.headers.cookie?.match(/(?:^|;\s*)mapsnit_driver=([a-f0-9]{64})(?:;|$)/)?.[1]
}

function sameOrigin(req) {
  const site = req.get('sec-fetch-site')
  if (site && site !== 'same-origin') return false
  const origin = req.get('origin')
  return !origin || origin === 'https://' + req.get('host') || origin === 'http://' + req.get('host')
}

function inRange(number, min, max) {
  return Number.isFinite(number) && number >= min && number <= max
}

export function createShuttleRouter(drivers = loadDrivers(), now = Date.now) {
  const router = express.Router()
  const sessions = new Map()
  const attempts = new Map()
  const listeners = new Set()
  let lastBroadcast = 0
  let timer

  function snapshot() {
    const shuttles = [...sessions.values()].map(s => s.shuttle).filter(Boolean)
    return { shuttles, serverTime: now() }
  }

  function broadcast() {
    lastBroadcast = now()
    if (!listeners.size) return
    const message = 'data: ' + JSON.stringify(snapshot()) + '\n\n'
    for (const res of listeners) {
      // Let a slow EventSource reconnect instead of queueing old GPS fixes.
      if (res.writableNeedDrain) res.destroy()
      else res.write(message)
    }
  }

  function expire() {
    const time = now()
    let changed = false
    for (const [token, session] of sessions) {
      if (time >= session.expiresAt) sessions.delete(token)
      if (session.shuttle && (time >= session.expiresAt || time - session.shuttle.updatedAt >= positionLifetime)) {
        session.shuttle = null
        changed = true
      }
    }
    if (changed || (listeners.size && time - lastBroadcast >= 15_000)) broadcast()
  }

  function monitor() {
    if (timer) return
    timer = setInterval(() => {
      expire()
      for (const [ip, limit] of attempts) {
        if (now() >= limit.reset) attempts.delete(ip)
      }
      if (!sessions.size && !listeners.size && !attempts.size) {
        clearInterval(timer)
        timer = undefined
      }
    }, 1000).unref()
  }

  router.use(['/shuttles', '/driver'], (req, res, next) => {
    res.set('Cache-Control', 'no-store, no-transform')
    expire()
    next()
  })

  router.get('/shuttles', (req, res) => res.json(snapshot()))
  router.get('/shuttles/stream', (req, res) => {
    res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' })
    res.write('data: ' + JSON.stringify(snapshot()) + '\n\n')
    if (!listeners.size) lastBroadcast = now()
    listeners.add(res)
    res.on('close', () => listeners.delete(res))
    monitor()
  })

  router.get('/driver/session', (req, res) => {
    res.json({ driver: sessions.get(tokenFrom(req))?.driver ?? null })
  })

  router.use('/driver', (req, res, next) => {
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Use MapsNIT to manage your shuttle.' })
    if (!req.is('application/json')) return res.status(415).json({ error: 'A JSON request is required.' })
    next()
  }, express.json({ limit: '4kb' }))

  router.post('/driver/login', async (req, res) => {
    if (!drivers.length) return res.status(503).json({ error: 'Driver accounts have not been set up yet.' })
    let limit = attempts.get(req.ip)
    if (!limit || now() >= limit.reset) {
      limit = { count: 0, reset: now() + 15 * 60_000 }
      attempts.set(req.ip, limit)
      monitor()
    }
    if (limit.count >= 8) {
      res.set('Retry-After', String(Math.ceil((limit.reset - now()) / 1000)))
      return res.status(429).json({ error: 'Too many login attempts. Try again later.' })
    }
    limit.count++
    const driver = await authenticate(drivers, req.body?.username, req.body?.password)
    if (!driver) return res.status(401).json({ error: 'Incorrect driver username or password.' })
    limit.count--

    // A new sign-in transfers publishing control and removes the previous fix.
    for (const [token, session] of sessions) {
      if (session.driver.id === driver.id || token === tokenFrom(req)) {
        sessions.delete(token)
        if (session.shuttle) broadcast()
      }
    }
    const token = randomBytes(32).toString('hex')
    sessions.set(token, { driver, expiresAt: now() + sessionLifetime })
    res.cookie(cookieName, token, { ...cookieOptions(req), maxAge: sessionLifetime })
    res.json({ driver })
  })

  router.use('/driver', (req, res, next) => {
    const session = sessions.get(tokenFrom(req))
    if (!session || (req.body?.id !== undefined && req.body.id !== session.driver.id)) {
      return res.status(401).json({ error: 'Sign in again to manage your shuttle.' })
    }
    res.locals.session = session
    next()
  })

  router.post('/driver/location', (req, res) => {
    const { session } = res.locals
    const { id, name } = session.driver
    const { lat, lng, heading = null, speed = null } = req.body ?? {}
    // Campus boundary with a small margin for GPS drift near the gates.
    if (!inRange(lat, 26.855, 26.87) || !inRange(lng, 75.805, 75.825)) {
      return res.status(400).json({ error: 'Share your location from the MNIT campus.' })
    }
    if ((heading !== null && !inRange(heading, 0, 360)) || (speed !== null && !inRange(speed, 0, 60))) {
      return res.status(400).json({ error: 'Invalid heading or speed.' })
    }
    if (session.shuttle && now() - session.shuttle.updatedAt < 1000) {
      return res.status(429).json({ error: 'Wait a second before sharing another position.' })
    }
    session.shuttle = { id, name, lat, lng, heading, speed, updatedAt: now() }
    broadcast()
    res.json({ shuttle: session.shuttle })
  })

  router.post('/driver/stop', (req, res) => {
    if (res.locals.session.shuttle) {
      res.locals.session.shuttle = null
      broadcast()
    }
    res.json({ ok: true })
  })

  router.post('/driver/logout', (req, res) => {
    sessions.delete(tokenFrom(req))
    res.clearCookie(cookieName, cookieOptions(req))
    if (res.locals.session.shuttle) broadcast()
    res.json({ ok: true })
  })

  router.use('/driver', (error, req, res, next) => {
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ error: 'Invalid driver request.' })
    }
    next(error)
  })
  return router
}

export default createShuttleRouter()
