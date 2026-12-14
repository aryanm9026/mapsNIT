import { createRouter, distanceMeters } from './routing.js'
import { currentPaths, updateDirectory } from './updates.js'

const normalize = text => text.toLowerCase().replace(/[^a-z0-9]/g, '')

// Only list exceptions where the survey uses different names for a footprint
// and its POI. Never use the array position to decide which entrance to use.
const entrances = {
  hostel_5_varun: 'H-5 (Brihaspati Hostel)',
  departmental_store: 'Uphaar Departmental Store',
  mnit_temple: 'MNIT Mandir',
  aurobindo_h10: 'H-9 (Aurobindo Hostel)',
  metallurgy_department: 'Metallurgical and Materials Engineering Department',
  aurobindo_basketball_court: 'Basketball Court (Aurobindo)',
  mechanical_departmentworkshop: 'Mechanical Workshop',
  dispencery__medical_help: 'Dispensary',
  guard_headquaters__icci_atm: 'ICICI ATM',
  badminton_court_1_: 'Badminton Court',
  baasketball_court: 'Basketball Court',
  vollyball_court: 'Volleyball Court',
  kho_kho__kushti_ground: 'Kho-Kho Ground',
  mnit_cycle_repair: 'Cycle Repair',
  new_chemical_department: 'Chemical Department New',
  men_hair_parlour: 'Hair Cutting Salon',
  miicincubation_cell: 'MIIC',
  acharya_bhavan: 'Acharya Bhawan',
  disaster_managementnational_earthquake_detection_facility: 'Earthquake Detection Center',
  industrial_tribology_lab: 'Tribology Lab',
  central_store_and_vehical_garage: 'Central Store and Garage',
  alumini_association__center_for_energy_sustainibility: 'Alumini Association',
  cse_department: 'Computer Science Department',
  hostel_office: 'Hostel Office (Boys)',
  indradhanush_guest_house: 'MNIT Guest House',
  main_gate_area_under_construction: 'Main Gate',
  hostel_16_new__under_construction: 'H-16',
}

const names = {
  'Library': 'Central Library', 'H-16': 'Hostel 16',
  'H-10 (Kailash Hostel for PG)': 'Kailash Hostel (H-10)',
  'Vinodhini hostel': 'Vinodini Hostel (H-14)',
  'MNIT TEMPLE': 'MNIT Mandir', 'Loondry': 'Laundry', 'Alumini Association': 'Alumni Association',
  'OAT': 'Open Air Theatre', 'EEEC LAB': 'EEEC Lab',
  'ECE department': 'ECE Department', 'FootBall Ground': 'Football Ground',
  'KHO-KHO Ground': 'Kho-Kho Ground', 'Tennis court': 'Tennis Court',
  'Basketball court': 'Basketball Court', 'Table tennis court': 'Table Tennis Court',
  'Badminton Mega court': 'Badminton Mega Court', 'Mathematics department': 'Mathematics Department',
  'VLTC back porch': 'VLTC Back Porch', 'Vinodini gate': 'Vinodini Gate', 'Thadi gate': 'Thadi Gate',
  'Chemical Department New': 'New Chemical Department',
  'Modern Physics Lab --I': 'Modern Physics Lab I', 'Physics Lab -- 2': 'Physics Lab II',
  'Prabha Bhawan (DIRECTORATE)': 'Prabha Bhawan (Directorate)',
  'Electronics Lab (ECE LAB)': 'Electronics Lab (ECE Lab)',
  'State Bank Of India (SBI BANK)': 'State Bank of India (SBI)', 'ICICI BANK': 'ICICI Bank',
  'Product Realization through Manufacturing (PRTM LAB)': 'Product Realization through Manufacturing (PRTM Lab)',
  'Mechnical 2.0': 'Mechanical 2.0', 'Physics Faculity Offices': 'Physics Faculty Offices',
  'VLTC Back Porche Parking': 'VLTC Back Porch Parking', 'Foundary Technology': 'Foundry Technology',
  'Night canteen (boys)': 'Boys’ Night Canteen', 'Girls Parlour': 'Girls’ Parlour',
  'Deans Gate Parking': 'Dean’s Gate Parking',
  'Kuch to haiiii': 'Unlabeled point', 'Kuch toh hai :)': 'Unlabeled building',
}

const directory = {
  'VLTC': 'Vivekananda Lecture Theatre Complex',
  'Prabha Bhawan': 'Administration · Neeti Sabhaghar',
  'Computer Centre (CC)': 'Programming with Python Lab 22CSP102 · Engineering Drawing and Sketching Lab 22CET112 · Communication Skills Lab 22HSP107',
  'VLTC back porch': 'Gym and Chess Room · SAC ground floor',
  'Physics Department': 'Classical Physics Lab 22PHP103',
  'Department of Metallurgy and Physics': 'Classical Physics Lab 22PHP103',
  'Electrical Department': 'Electrical Engineering Lab (ELE Lab) 22EEP102 · Makers Lab 26ICP101 (MKL-EE)',
  'Electronics Lab (ECE LAB)': 'Electronics Lab 22ECP101 · Makers Lab 26ICP101 (MKL-ECE)',
  'Mechanical Workshop': 'Makers Lab 26ICP101 (MKL-ME)',
  'Computer Science Department': 'CSE · Computer Science and Engineering',
  'Sports Complex Gate': 'Entrance to sports facilities',
  'State Bank Of India (SBI BANK)': 'MNIT branch', 'ICICI BANK': 'MNIT branch',
}

export const categories = {
  academic: 'Academics', hostel: 'Hostels', food: 'Food', sport: 'Sports',
  service: 'Services', garden: 'Outdoors', gate: 'Gates', event: 'Event archive',
}

function categorize(name) {
  if (/parking|store|unlabeled/i.test(name)) return 'service'
  if (/gate/i.test(name)) return 'gate'
  if (/canteen|mess|^thadi$|cafe/i.test(name)) return 'food'
  if (/hostel|^h-\d|guest house|acharya bhaw/i.test(name)) return 'hostel'
  if (/ground|sports|cricket|court|tennis|kho|volley|basketball|football/i.test(name)) return 'sport'
  if (/lawn|garden|park|nursery|theatre|^oat$/i.test(name)) return 'garden'
  if (/department|lab|workshop|library|vltc|centre|research|physics|materials|miic|chemical|mechanical|technician|technology|earthquake/i.test(name)) return 'academic'
  return 'service'
}

function clean(name) {
  return names[name] || name.replace(/^H-(\d+)\s*\(\s*(.+?)\s*\)$/, '$2 (H-$1)')
}

function makePlace(name, coords, id, description) {
  name = name.trim()
  const display = clean(name)
  const category = categorize(display)
  const detail = directory[name] || description || ''
  return { id, name: display, coords, category, detail, aliases: name }
}

function centerOf(polygon) {
  return [1, 0].map(axis => {
    const values = polygon.map(p => p[axis])
    return (Math.min(...values) + Math.max(...values)) / 2
  })
}

export function makeCampus({ buildings, paths: surveyPaths, campus_boundary, pois, context, events }) {
  const paths = currentPaths(surveyPaths)
  const bySurveyName = new Map()
  const places = pois.features.map(({ geometry, properties }, index) => {
    const [lng, lat] = geometry.coordinates
    const place = makePlace(properties.name, [lat, lng], 'poi-' + index, properties.description)
    const key = normalize(properties.name)
    if (!bySurveyName.has(key)) bySurveyName.set(key, [])
    bySurveyName.get(key).push(place)
    return place
  })

  const byBuilding = new Map()
  const footprints = buildings.features.map(({ properties, geometry }) => {
    const { name, id } = properties
    const polygon = geometry.coordinates[0]
    const center = centerOf(polygon)
    // Chemistry, Civil and Box Cricket each have two POIs with the same name.
    const matches = bySurveyName.get(normalize(entrances[id] || name)) || []
    let place = matches.filter(p => !p.building)
      .sort((a, b) => distanceMeters(a.coords, center) - distanceMeters(b.coords, center))[0]
    if (place) {
      place.aliases += ' ' + name
    } else {
      place = makePlace(name, center, id, properties.description)
      places.push(place)
    }
    if (id === 'chemistry_department') place.detail = 'Engineering Chemistry Lab 22CYP102 · 26CYP101'
    place.building = id
    byBuilding.set(id, place)
    return { polygon, place }
  })
  const mainGate = updateDirectory(places, byBuilding)
  const archive = events.map(({ name, venue, coords, timings }, i) => ({
    name, coords, detail: venue, timings, category: 'event', id: 'event-' + i, aliases: 'Sphinx',
  }))
  const all = [...places, ...archive]
  const byId = new Map(all.map(p => [p.id, p]))
  const popular = [
    byBuilding.get('vltc'), byBuilding.get('library'), byBuilding.get('central_canteen'),
    bySurveyName.get(normalize('Prabha Bhawan'))?.[0],
  ].filter(Boolean)
  return {
    places, all, byId, popular, context, footprints, paths, mainGate,
    boundary: campus_boundary.features[0].geometry.coordinates[0],
    route: createRouter(paths),
  }
}

export async function loadCampus() {
  const files = ['campus_boundary.geojson', 'buildings.geojson', 'paths.geojson',
    'pois.geojson', 'events.json', 'context.json']
  const records = await Promise.all(files.map(async file => {
    const response = await fetch('/data/' + file)
    if (!response.ok) throw new Error('Unable to load ' + file)
    return [file.split('.')[0], await response.json()]
  }))
  return makeCampus(Object.fromEntries(records))
}

export function searchPlaces(places, query) {
  const token = normalize(query)
  // Keep text fields separate so "PMC" + "Services" cannot match "CSE".
  return places.filter(place => [place.name, place.aliases, place.detail, categories[place.category]]
    .some(field => field && normalize(field).includes(token)))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'en', { numeric: true }))

  function rank(place) {
    const label = normalize(place.name)
    if (label === token) return 0
    if (label.startsWith(token)) return 1
    if (label.includes(token)) return 2
    return 3
  }
}
