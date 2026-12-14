import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createRouter, distanceMeters } from '../src/lib/routing.js'

const data = name => JSON.parse(readFileSync(new URL(`../public/data/${name}.geojson`, import.meta.url)))
const campus = createRouter(data('paths'))
const gate = [26.8650752, 75.8077545]
const library = [26.8621619, 75.8086806]

function routeFor(...lines) {
  return createRouter({
    features: lines.map(coordinates => ({ geometry: { type: 'LineString', coordinates } }))
  })
}

test('the original survey route to Library follows the paths in either direction', () => {
  const route = campus(gate, library)
  assert.ok(route.meters > 420 && route.meters < 440)
  assert.ok(route.points.length > 10)
  assert.deepEqual(route.points[0], gate)
  assert.deepEqual(route.points.at(-1), library)
  assert.deepEqual(campus(library, gate).points, route.points.toReversed())
  assert.equal(route.startOffset, distanceMeters(gate, route.points[1]))
  assert.equal(route.endOffset, distanceMeters(library, route.points.at(-2)))
})

test('every original POI and building center is reachable in the source survey', () => {
  for (const { geometry, properties } of data('pois').features) {
    const [lng, lat] = geometry.coordinates
    assert.ok(campus(gate, [lat, lng]), properties.name)
  }
  for (const { geometry, properties } of data('buildings').features) {
    const center = [1, 0].map(axis => {
      const values = geometry.coordinates[0].map(point => point[axis])
      return (Math.min(...values) + Math.max(...values)) / 2
    })
    assert.ok(campus(gate, center), properties.name)
  }
})

test('positions along the same segment do not detour to a vertex', () => {
  const route = routeFor([[0, 0], [0.003, 0]])
  const from = [0.0001, 0.001], to = [0.0001, 0.002]
  const result = route(from, to)
  assert.equal(result.points.length, 4)
  assert.ok(Math.abs(result.meters - 133.43) < 0.1)
  assert.equal(route(from, from).meters, 0)
})

test('crossings and slightly misaligned T junctions allow turns', () => {
  for (const lat of [-0.001, 0.0000003]) {
    const route = routeFor([[0, 0], [0.002, 0]], [[0.001, lat], [0.001, 0.001]])
    const result = route([0, 0], [0.001, 0.001])
    assert.ok(Math.abs(result.meters - 222.39) < 0.1)
    assert.equal(result.points.length, 3)
  }
})

test('takes the shortest mapped walk even if it uses more segments', () => {
  const route = routeFor(
    [[0, 0], [0.001, 0.001], [0.002, 0]],
    [[0, 0], [0.0005, 0], [0.0015, 0], [0.002, 0]]
  )
  const result = route([0, 0], [0, 0.002])
  assert.deepEqual(result.points, [[0, 0], [0, 0.0005], [0, 0.0015], [0, 0.002]])
  assert.ok(Math.abs(result.meters - 222.39) < 0.1)
})

test('disconnected paths, invalid coordinates and distant locations yield no route', () => {
  const route = routeFor([[0, 0], [0.001, 0]], [[0, 0.001], [0.001, 0.001]])
  assert.equal(route([0, 0], [0.001, 0]), null)
  assert.equal(campus(null, gate), null)
  assert.equal(campus([NaN, 0], gate), null)
  assert.equal(campus([0, 0], gate), null)
})
