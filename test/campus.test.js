import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { makeCampus, searchPlaces } from '../src/lib/campus.js'

const data = file => JSON.parse(readFileSync(new URL(`../public/data/${file}`, import.meta.url)))
const records = {
  buildings: data('buildings.geojson'),
  campus_boundary: data('campus_boundary.geojson'),
  paths: data('paths.geojson'),
  pois: data('pois.geojson'),
  events: data('events.json'),
  context: data('context.json'),
}
const campus = makeCampus(records)

test('survey coordinates stay intact except for the relocated main entrance', () => {
  records.pois.features.forEach(({ geometry, properties }, i) => {
    if (properties.name === 'Main Gate') return
    const [lng, lat] = geometry.coordinates
    assert.deepEqual(campus.byId.get('poi-' + i).coords, [lat, lng])
  })
  records.buildings.features.forEach(({ geometry, properties }, i) => {
    assert.deepEqual(campus.footprints[i].polygon, geometry.coordinates[0])
    assert.equal(campus.footprints[i].place.building, properties.id)
  })
  records.events.forEach(({ coords }, i) => {
    assert.deepEqual(campus.byId.get('event-' + i).coords, coords)
  })
  assert.equal(campus.all.length, campus.byId.size)
})

test('the new plaza replaces the old gate including its saved ID and approach', () => {
  const gate = campus.mainGate
  assert.equal(gate.id, 'poi-46')
  assert.equal(gate.category, 'gate')
  assert.deepEqual(gate.coords, [26.8646553, 75.8079858])
  assert.doesNotMatch(gate.detail + gate.aliases, /construction/i)
  for (const query of ['main gate', 'new MNIT gate', 'new main gate', 'Entrance Plaza']) {
    assert.deepEqual(searchPlaces(campus.places, query), [gate])
  }
  const hasOldSpur = paths => paths.features.some(f => f.geometry.coordinates[0][0] === 75.8076724)
  assert.ok(hasOldSpur(records.paths))
  assert.equal(hasOldSpur(campus.paths), false)
  for (const destination of campus.places) {
    const route = campus.route(gate.coords, destination.coords)
    assert.ok(route, destination.name)
    assert.deepEqual(route.points[0], gate.coords)
    assert.deepEqual(route.points.at(-1), destination.coords)
  }
  const trip = campus.route(gate.coords, campus.byId.get('spice-square').coords)
  assert.ok(trip.startOffset > 50 && trip.startOffset < 60)
  assert.ok(trip.endOffset < 20)
})

test('updated points are searchable in the right categories and inside campus', () => {
  const pins = [
    ['Spice Square', 'food', [26.8609757, 75.8153885]],
    ['Ashok Vatika', 'garden', [26.8633404, 75.8096097]],
    ['Aurobindo Garden', 'garden', [26.8622837, 75.8205168]],
  ]
  for (const [name, category, coords] of pins) {
    const results = searchPlaces(campus.places, name)
    assert.equal(results.length, 1)
    assert.equal(results[0].category, category)
    assert.deepEqual(results[0].coords, coords)
    assert.ok(inside(coords.toReversed()))
  }
  assert.ok(inside(campus.mainGate.coords.toReversed()))
  assert.equal(searchPlaces(campus.places, 'food court')[0].id, 'spice-square')
})

function inside([x, y]) {
  let crossings = 0
  for (let i = 1; i < campus.boundary.length; i++) {
    const [left, bottom] = campus.boundary[i-1]
    const [right, top] = campus.boundary[i]
    if ((left > x) === (right > x)) continue
    if (bottom + (top-bottom) * (x-left) / (right-left) > y) crossings++
  }
  return crossings % 2 === 1
}

test('background has no surrounding city roads or buildings', () => {
  const { context } = campus
  assert.equal(context.avenues, undefined)
  assert.equal(context.streets, undefined)
  for (const layer of ['buildings', 'lanes', 'walks']) {
    assert.ok(context[layer].length)
    for (const shape of context[layer]) assert.ok(shape.every(inside), layer)
  }
})

test('landmarks and entrances agree with the original zero-based POI directory', () => {
  assert.deepEqual(campus.popular.map(p => [p.id, p.name]), [
    ['vltc', 'VLTC'], ['poi-60', 'Central Library'],
    ['poi-31', 'Central Canteen'], ['poi-69', 'Prabha Bhawan'],
  ])
  const entrances = {
    hostel_5_varun: 55, ece_department: 30, physics_department: 66, oat: 42,
    central_canteen: 31, departmental_store: 110, mnit_temple: 109,
    aurobindo_h10: 68, metallurgy_department: 29, aurobindo_basketball_court: 81,
    electrical_department: 40, library: 60, chemistry_department: 37,
    mechanical_departmentworkshop: 35, dispencery__medical_help: 84,
    guard_headquaters__icci_atm: 13, badminton_court_1_: 12, oat_back_ground: 0,
    cricket_ground: 79, baasketball_court: 43, vollyball_court: 15, sports_complex: 14,
    kho_kho__kushti_ground: 9, pmc: 6, mnit_cycle_repair: 8, new_chemical_department: 89,
    men_hair_parlour: 80, girls_parlour: 107, h15aravali_hostel: 52,
    h8_varun_hostel: 51, h4_lohit_hostel: 54, night_canteen: 76,
    loondry: 74, h3_satpura_hostel: 56, tennis_court: 16, football_ground: 77,
    running_ground: 20, management_department: 61, miicincubation_cell: 23, central_lawn: 88,
    chemical_department: 28, acharya_bhavan: 85, disaster_managementnational_earthquake_detection_facility: 22,
    civil_department: 59, industrial_tribology_lab: 87, central_store_and_vehical_garage: 34,
    alumini_association__center_for_energy_sustainibility: 26, h6kabir_hostel: 48, cpwd_building: 86,
    waste_to_resource__sustainable_construction_lab: 7, h2_chaitanya_hostel_: 64,
    architecture_department: 27, cse_department: 24, metallurgy_workshop: 50, material_research_center: 33,
    h10_kailash_hostel_for_pg: 65, h1_parijat_hostel_: 63, rose_garden: 82, nursery: 62,
    hostel_office: 58, indradhanush_guest_house: 108, main_gate_area_under_construction: 46,
    kabaddi_ground: 57, hostel_16_new__under_construction: 5, box_cricket_: 17,
  }
  for (const [id, index] of Object.entries(entrances)) {
    assert.equal(campus.byId.get('poi-' + index).building, id)
  }
})

test('reordering the survey does not change entrances, details or popular destinations', () => {
  const reversed = makeCampus({
    ...records, pois: { ...records.pois, features: records.pois.features.toReversed() },
  })
  const entrances = c => c.footprints.map(({ place: p }) => [p.building, p.name, p.coords, p.detail])
  assert.deepEqual(entrances(reversed), entrances(campus))
  assert.deepEqual(reversed.popular.map(p => p.name), campus.popular.map(p => p.name))
})

test('course codes, lab descriptions, department abbreviations and aliases are searchable', () => {
  const queries = {
    '22 cyp-102': [37], 'Engineering Chemistry Lab': [37], '22EEP102': [40],
    '22PHP103': [66, 90], '22PHP104': [93, 94], '22ECP101': [96], '22MEP102': [100],
    '22CSP102': [103], 'Programming with Python': [103], '22CET112': [103], '22HSP107': [103],
    'CSE': [24], 'OAT': [0, 42], 'Laundry': [74], 'Loondry': [74],
    'Makers Lab': [35, 40, 96], '26ICP101': [35, 40, 96], '26CYP101': [37],
    'MKL-EE': [40], 'MKL-ME': [35], 'MKL-ECE': [96],
  }
  for (const [query, ids] of Object.entries(queries)) {
    const matches = searchPlaces(campus.places, query).map(p => p.id)
    assert.deepEqual(matches.sort(), ids.map(i => 'poi-' + i).sort(), query)
  }
})
