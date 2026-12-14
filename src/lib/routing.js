// Local equirectangular distances in metres, with Leaflet's [latitude, longitude] order.
const RAD = Math.PI / 180
const METERS_PER_DEGREE = 6371000 * RAD
const JOIN_TOLERANCE = 0.1 // Small digitization gaps at campus junctions, in metres.
const MAX_OFFSET = 350 // Service Gate, the most remote POI, is 310 m from a mapped path.

export function distanceMeters(a, b) {
  const east = (b[1] - a[1]) * Math.cos((a[0] + b[0]) * RAD / 2)
  return METERS_PER_DEGREE * Math.hypot(b[0] - a[0], east)
}

const valid = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
  && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180
const interpolate = (a, b, t) => [
  a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])
]

// Split both paths at a crossing. Some T junctions stop a few cm short of the
// adjoining segment, so allow that tolerance on each end of the two lines.
function splitCrossing(first, second) {
  const { a, b } = first
  const { a: c, b: d } = second
  const x = b[0] - a[0], y = b[1] - a[1]
  const u = d[0] - c[0], v = d[1] - c[1]
  const det = x * v - y * u
  if (!det) return
  const dx = c[0] - a[0], dy = c[1] - a[1]
  const t = (dx * v - dy * u) / det
  const s = (dx * y - dy * x) / det
  if (t < -first.margin || t > 1 + first.margin ||
      s < -second.margin || s > 1 + second.margin) return
  if (t > first.margin && t < 1 - first.margin) first.cuts.push(t)
  if (s > second.margin && s < 1 - second.margin) second.cuts.push(s)
}

function buildGraph(geojson) {
  const segments = []
  for (const { geometry } of geojson.features) {
    if (geometry?.type !== 'LineString') continue
    const points = geometry.coordinates.map(([lng, lat]) => [lat, lng])
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      if (!valid(a) || !valid(b)) continue
      const length = distanceMeters(a, b)
      if (length <= JOIN_TOLERANCE) continue
      const segment = { a, b, cuts: [0, 1], margin: JOIN_TOLERANCE / length }
      for (const other of segments) splitCrossing(segment, other)
      segments.push(segment)
    }
  }

  const graph = new Map()
  const edges = []
  function vertex(point) {
    for (const known of graph.keys()) {
      if (distanceMeters(known, point) < JOIN_TOLERANCE) return known
    }
    graph.set(point, new Map())
    return point
  }
  for (const { a, b, cuts } of segments) {
    let start = vertex(a)
    for (const t of cuts.sort((x, y) => x - y).slice(1)) {
      const end = vertex(t === 1 ? b : interpolate(a, b, t))
      if (start === end) continue
      const length = distanceMeters(start, end)
      graph.get(start).set(end, length)
      graph.get(end).set(start, length)
      edges.push([start, end])
      start = end
    }
  }
  return { edges, graph }
}

function nearest(point, edges) {
  const scale = Math.cos(point[0] * RAD)
  let best = null
  for (const edge of edges) {
    const [a, b] = edge
    const x = b[0] - a[0], y = (b[1] - a[1]) * scale
    const t = ((point[0] - a[0]) * x + (point[1] - a[1]) * scale * y) / (x * x + y * y)
    const snap = t <= 0 ? a : t >= 1 ? b : interpolate(a, b, t)
    const offset = distanceMeters(point, snap)
    if (offset <= MAX_OFFSET && (!best || offset < best.offset)) best = { snap, edge, offset }
  }
  return best
}

// Dijkstra with temporary edges from the two snapped positions to either end
// of their path segments. Repeated searches never modify the original graph.
function shortestPath(graph, start, end) {
  if (start.edge === end.edge) return [start.snap, end.snap]
  const costs = new Map([[start.snap, 0]])
  const previous = new Map()
  const frontier = new Set([start.snap])
  while (frontier.size) {
    let current
    for (const node of frontier) {
      if (!current || costs.get(node) < costs.get(current)) current = node
    }
    if (current === end.snap) {
      const path = []
      for (let node = current; node; node = previous.get(node)) path.push(node)
      return path.reverse()
    }
    frontier.delete(current)
    const visit = (next, length) => {
      const cost = costs.get(current) + length
      if (cost >= (costs.get(next) ?? Infinity)) return
      costs.set(next, cost)
      previous.set(next, current)
      frontier.add(next)
    }
    if (current === start.snap) {
      for (const node of start.edge) visit(node, distanceMeters(current, node))
    }
    for (const [node, length] of graph.get(current) ?? []) visit(node, length)
    if (end.edge.includes(current)) visit(end.snap, distanceMeters(current, end.snap))
  }
  return null
}

/** Build once from paths.geojson. Input and output points are [lat, lng].
 * Offsets are the straight-line links from each endpoint to a mapped path.
 */
export function createRouter(geojson) {
  const { graph, edges } = buildGraph(geojson)
  return (from, to) => {
    if (!valid(from) || !valid(to)) return null
    const start = nearest(from, edges), end = nearest(to, edges)
    if (!start || !end) return null
    if (distanceMeters(from, to) === 0) {
      return { points: [from, to], meters: 0, startOffset: 0, endOffset: 0 }
    }
    const path = shortestPath(graph, start, end)
    if (!path) return null
    const points = [from, ...path, to].filter((p, i, all) => !i || distanceMeters(p, all[i - 1]) > 0)
    const meters = points.reduce((sum, p, i) => i ? sum + distanceMeters(points[i - 1], p) : 0, 0)
    return { points, meters, startOffset: start.offset, endOffset: end.offset }
  }
}
