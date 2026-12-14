// Regenerate the local background from an OpenStreetMap v0.6 JSON map export.
// The output is a separate, simplified ODbL extract. Never used for routing.
// bbox=75.794,26.851,75.833,26.875
import { readFileSync, writeFileSync } from 'node:fs'

const { elements } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const nodes = new Map(elements.filter(e => e.type === 'node')
  .map(n => [n.id, [+n.lon.toFixed(6), +n.lat.toFixed(6)]]))
const boundary = JSON.parse(readFileSync(new URL('../public/data/campus_boundary.geojson', import.meta.url)))
  .features[0].geometry.coordinates[0]
const layers = { buildings: [], walks: [], lanes: [], park: [] }

function inside([x, y]) {
  let result = false
  for (let i = 1; i < boundary.length; i++) {
    const [a, b] = boundary[i - 1]
    const [c, d] = boundary[i]
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) result = !result
  }
  return result
}

for (const way of elements) {
  if (way.type !== 'way' || !way.tags) continue
  // This OSM spur still runs to the pre-December 2026 entrance.
  if (way.id === 1545021958) continue
  const { building, highway, leisure, landuse, natural } = way.tags
  let type
  if (building) type = 'buildings'
  else if (/footway|pedestrian|steps|track/.test(highway)) type = 'walks'
  else if (highway === 'service') type = 'lanes'
  else if (/park|garden|playground|pitch/.test(leisure) || /grass|forest/.test(landuse)
      || /scrub|wood|grassland/.test(natural)) type = 'park'
  else continue
  const line = way.nodes.map(id => nodes.get(id))
  // Keep overlapping green areas for clipping. Discard off-campus streets
  // and structures entirely, including those that straddle the boundary.
  if (type === 'park' ? line.some(inside) : line.every(inside)) layers[type].push(line)
}
writeFileSync(new URL('../public/data/context.json', import.meta.url), JSON.stringify({
  attribution: '© OpenStreetMap contributors, https://www.openstreetmap.org/copyright',
  license: 'https://opendatacommons.org/licenses/odbl/1-0/', ...layers,
}))
