import { useEffect, useRef, useState } from 'react'

const offline = { shuttles: [], connected: false }
const expiryMs = 45_000

// Convert server time to local expiry delays. Riders' clocks may differ from
// the server, and an open connection can go silent when a phone loses signal.
export function subscribeToShuttles(update) {
  let closed = false
  let heartbeat, retry, source

  function disconnect() {
    clearTimeout(heartbeat)
    if (!closed) update(offline)
  }

  function receive({ shuttles, serverTime }) {
    if (closed) return
    clearTimeout(heartbeat)
    const received = Date.now()
    function refresh() {
      const elapsed = Date.now() - received
      // The server sends a fresh snapshot at least every 15 seconds.
      if (elapsed >= 35_000) return disconnect()
      const remaining = shuttle => shuttle.updatedAt + expiryMs - serverTime - elapsed
      const fresh = shuttles.filter(shuttle => remaining(shuttle) > 0)
      update({ shuttles: fresh, connected: true })
      heartbeat = setTimeout(refresh, Math.min(35_000 - elapsed, ...fresh.map(remaining)))
    }
    refresh()
  }

  async function poll() {
    try {
      const response = await fetch('/api/shuttles', { cache: 'no-store', signal: AbortSignal.timeout(8000) })
      if (!response.ok) throw new Error()
      receive(await response.json())
    } catch {
      disconnect()
    }
    if (!closed) retry = setTimeout(poll, 10_000)
  }

  if (typeof EventSource === 'undefined') {
    poll()
  } else {
    source = new EventSource('/api/shuttles/stream')
    source.onmessage = event => receive(JSON.parse(event.data))
    source.onerror = () => {
      disconnect()
      // EventSource automatically reconnects unless the stream has closed permanently.
      if (!closed && source.readyState === EventSource.CLOSED) poll()
    }
  }

  return () => {
    closed = true
    source?.close()
    clearTimeout(heartbeat)
    clearTimeout(retry)
  }
}

export function useShuttles() {
  const [feed, setFeed] = useState(offline)
  useEffect(() => subscribeToShuttles(setFeed), [])
  return feed
}

async function request(action, body, options) {
  const response = await fetch('/api/driver/' + action, {
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
    ...(body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    ...options,
  })
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status })
  return data
}

// Called only on an explicit Start action. Returning a cleanup function also
// lets pagehide revoke the watch immediately, including while a fix is pending.
export function broadcastLocation(id, onFix, onError) {
  const gps = navigator.geolocation
  const controller = new AbortController()
  const { signal } = controller
  let watchId, refresh, pending = false, sentAt = -Infinity

  function scheduleRefresh() {
    // Wait for the first fix or timeout before scheduling. A driver may still
    // be reading the permission prompt when the page first requests GPS.
    clearTimeout(refresh)
    refresh = setTimeout(watch, 15_000)
  }

  async function send({ coords, timestamp }) {
    const now = Date.now()
    if (signal.aborted || pending || now - sentAt < 2500) return
    scheduleRefresh()
    if (now - timestamp > 10_000) return
    sentAt = now
    pending = true
    try {
      const { latitude: lat, longitude: lng, heading, speed } = coords
      const data = await request('location', { id, lat, lng, heading, speed }, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]),
      })
      if (!signal.aborted) onFix(data.shuttle)
    } catch (error) {
      if (signal.aborted) return
      const fatal = error.status === 401 || error.status === 400
      onError(fatal ? error.message : 'Unable to send location. Retrying…', fatal, error.status)
    } finally {
      pending = false
    }
  }

  function gpsError(error) {
    if (signal.aborted) return
    if (error.code === 1) return onError('Allow location access in your browser to share this shuttle.', true)
    scheduleRefresh()
    onError('Waiting for a GPS signal. Retrying…', false)
  }

  function watch() {
    if (signal.aborted) return
    // A stationary device may stop emitting changes. Request another fresh
    // position in that case instead of repeatedly sending cached coordinates.
    if (watchId != null) gps.clearWatch(watchId)
    watchId = gps.watchPosition(send, gpsError, { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 })
  }

  watch()
  return () => {
    controller.abort()
    clearTimeout(refresh)
    gps.clearWatch(watchId)
  }
}

export function useDriver() {
  const [driver, setDriver] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sharing, setSharing] = useState(false)
  const [lastFix, setLastFix] = useState(null)
  const [error, setError] = useState('')
  const active = useRef(null)

  function detach() {
    active.current?.cancel()
    active.current = null
    setSharing(false)
    setLastFix(null)
  }

  useEffect(() => {
    let mounted = true
    request('session')
      .then(data => { if (mounted) setDriver(data.driver) })
      .catch(() => { if (mounted) setError('Could not check your driver session. Try signing in.') })
      .finally(() => { if (mounted) setLoading(false) })

    function leave() {
      if (!active.current) return
      const { id } = active.current
      detach()
      request('stop', { id }, { keepalive: true }).catch(() => {})
    }
    window.addEventListener('pagehide', leave)
    return () => {
      mounted = false
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [])

  async function action(name, body) {
    setLoading(true)
    setError('')
    try {
      const data = await request(name, body)
      if (name === 'login') setDriver(data.driver)
      if (name === 'logout') setDriver(null)
      return true
    } catch (err) {
      if (err.status === 401) setDriver(null)
      setError(err.status ? err.message : name === 'stop'
        ? 'GPS stopped. Your last location may remain visible for up to 45 seconds.'
        : 'Could not reach the shuttle service. Please try again.')
      return false
    } finally {
      setLoading(false)
    }
  }

  function start() {
    if (!driver || loading || active.current) return
    if (!window.isSecureContext || !navigator.geolocation) {
      setError('Location sharing needs HTTPS or localhost and a browser with GPS support.')
      return
    }
    setError('')
    setSharing(true)
    const { id } = driver
    const cancel = broadcastLocation(id, shuttle => {
      setLastFix(shuttle)
      setError('')
    }, (message, fatal, status) => {
      setLastFix(null)
      setError(message)
      if (!fatal) return
      detach()
      if (status === 401) setDriver(null)
      else request('stop', { id }).catch(() => {})
    })
    active.current = { id, cancel }
  }

  return {
    driver, loading, sharing, error, lastFix, start,
    clearError: () => setError(''),
    login: (username, password) => action('login', { username: username.trim(), password }),
    stop: () => { detach(); return action('stop', { id: driver?.id }) },
    logout: () => { detach(); return action('logout', { id: driver?.id }) },
  }
}
