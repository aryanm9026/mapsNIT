// December 2026 directory updates. Keep the source survey and existing
// bookmark IDs intact. These are place pins, not surveyed building outlines.
const entrance = {
  name: 'MNIT Main Gate',
  coords: [26.8646553, 75.8079858],
  aliases: 'New MNIT Gate · New Main Gate · MNIT New Gate · New MNIT Main Gate · Entry Plaza · Main Gate',
  detail: 'Entrance Plaza on JLN Marg, about 50 m south of the former gate.',
  source: 'https://www.google.com/maps?cid=1394445587470017918',
}

const additions = [
  {
    id: 'spice-square', name: 'Spice Square', category: 'food',
    coords: [26.8609757, 75.8153885],
    aliases: 'Spice Square Food Court · MNIT Food Court · Spice Square Food Corner · Restaurant',
    detail: 'Food court just north of the tennis courts, near the hostel road junction.',
    source: 'https://www.google.com/maps?cid=8359142759011604465',
  },
  {
    id: 'ashok-vatika', name: 'Ashok Vatika', category: 'garden',
    coords: [26.8633404, 75.8096097],
    aliases: 'Ashoka Vatika · Garden · Park',
    detail: 'Garden west of Central Canteen.',
    source: 'https://www.google.com/maps?cid=5790798188855186322',
  },
  {
    id: 'aurobindo-garden', name: 'Aurobindo Garden', category: 'garden',
    coords: [26.8622837, 75.8205168],
    aliases: 'Aurobindo Park · H9 Garden',
    detail: 'Garden on Aurobindo Hostel Road.',
    source: 'https://www.google.com/maps?cid=16467832171934181303',
  },
]

export function updateDirectory(places, byBuilding) {
  const mainGate = byBuilding.get('main_gate_area_under_construction')
  if (mainGate) Object.assign(mainGate, entrance)
  places.push(...additions.map(place => ({ ...place })))
  return mainGate
}

export function currentPaths(survey) {
  // Retire only the old entry spur. The rest of the line begins at the
  // first junction inside campus. Show the gap from the new plaza to this
  // junction as a dashed connection until an updated walk is surveyed.
  const features = survey.features.map(feature => {
    const { geometry } = feature
    const [lng, lat] = geometry.coordinates[0]
    if (lng !== 75.8076724 || lat !== 26.865089) return feature
    return { ...feature, geometry: { ...geometry, coordinates: geometry.coordinates.slice(1) } }
  })
  return { ...survey, features }
}
