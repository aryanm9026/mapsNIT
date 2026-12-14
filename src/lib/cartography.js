import L from 'leaflet'

// Project the survey once. Local vector tiles keep pan and zoom independent
// of a third-party tile server, even when the network is slow.
const reference = 17
const project = ([lng, lat]) => L.CRS.EPSG3857.latLngToPoint(L.latLng(lat, lng), reference)
const palettes = {
  day: {
    haze: 'rgba(235, 240, 244, .42)', block: '#e2e1dd', land: '#eef1e7', park: '#d4e9ce',
    tree: ['#b5dbb5', '#c2dfb7', '#c6e3be', '#add6b2'], verge: '#e0eed9',
    road: '#ffffff', edge: '#dcded8', street: '#fffefa',
    house: '#d4d6dc', wall: '#a8abbd', roof: '#d4d4e1', roofLight: '#dedeea',
    track: '#e7ae95', pitch: '#b9dfb7', court: '#abd8cc', boundary: '#a7b9a2',
  },
  night: {
    haze: 'rgba(124, 150, 180, .35)', block: '#202736', land: '#222e34', park: '#233e3b',
    tree: ['#2f554d','#315c4f','#335f54','#30544c'], verge: '#253834',
    road: '#485466', edge: '#202838', street: '#313c50',
    house: '#394053', wall: '#191e31', roof: '#474c65', roofLight: '#555971',
    track: '#965f56', pitch: '#2d5d4f', court: '#37665c', boundary: '#517164',
  },
}

function shape(points, id = '') {
  const path = new Path2D()
  const bounds = L.bounds(points)
  points.forEach(({ x, y }, i) => i ? path.lineTo(x, y) : path.moveTo(x, y))
  return { path, bounds, id }
}

function scenery(boundary) {
  // These small symbols add texture to open land. They are decorative
  // and are never used for routing, positioning or search.
  let seed = 8965
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const { x, y } = boundary.bounds.min
  const size = boundary.bounds.getSize()
  const trees = []
  for (let i = 0; i < 580; i++) {
    const cx = x + random() * size.x
    const cy = y + random() * size.y
    const count = Math.ceil(random() * 7)
    for (let j = 0; j < count; j++) {
      trees.push([cx + random() * 55, cy + random() * 53, 2.7 + random() * 4.8, Math.floor(random() * 4)])
    }
  }
  return trees
}

export function compileMap({ context, boundary, paths, footprints }) {
  const data = { boundary: shape(boundary.map(project)) }
  data.trees = scenery(data.boundary)
  for (const key of ['buildings','walks','lanes','park']) {
    data[key] = context[key].map(coords => shape(coords.map(project)))
  }
  data.paths = paths.features.map(f => shape(f.geometry.coordinates.map(project)))
  data.sites = footprints.map(({ polygon, place }) => shape(polygon.map(project), place.building))
  return data
}

function sportsField(ctx, site, colors) {
  const { x, y } = site.bounds.getCenter()
  const { x: width, y: height } = site.bounds.getSize()
  ctx.save()
  ctx.clip(site.path)
  ctx.translate(x, y)
  ctx.rotate(0.22)
  ctx.strokeStyle = '#ffffffb0'
  ctx.lineWidth = 1.35
  if (site.id === 'running_ground') {
    ctx.beginPath()
    ctx.roundRect(-width * .39, -height * .325, width * .78, height * .65, height * .32)
    ctx.lineWidth = 10
    ctx.strokeStyle = colors.track
    ctx.stroke()
    ctx.strokeStyle = '#ffffffa0'
    ctx.lineWidth = 1
    ctx.stroke()
  } else if (site.id === 'cricket_ground') {
    ctx.beginPath()
    ctx.ellipse(0, 0, width * .39, height * .32, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#eee2ba'
    ctx.fillRect(-3, -11, 6, 22)
  } else {
    const w = width * .61, h = height * .68
    ctx.strokeRect(-w/2, -h/2, w, h)
    ctx.beginPath()
    ctx.moveTo(-w/2, 0)
    ctx.lineTo(w/2, 0)
    ctx.stroke()
    if (site.id === 'football_ground' || /basketball/.test(site.id)) {
      ctx.beginPath()
      ctx.arc(0, 0, w * .13, 0, Math.PI * 2)
      ctx.stroke()
      for (const side of [-1, 1]) ctx.strokeRect(-w/4, side * h/2, w/2, -side * h/7)
    }
  }
  ctx.restore()
}

function paint(ctx, data, z, bounds, colors, pixelRatio) {
  const scale = 2 ** (z - reference)
  const visible = item => bounds.intersects(item.bounds)
  const fill = (item, color) => {
    ctx.fillStyle = color
    ctx.fill(item.path)
  }
  const lines = (items, color, width) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    for (const item of items) if (visible(item)) ctx.stroke(item.path)
  }
  ctx.lineCap = ctx.lineJoin = 'round'
  const inside = data.boundary
  if (!visible(inside)) return
  // The exterior stays transparent over one continuous CSS vignette. Give
  // the campus a soft edge in screen pixels, independent of the map scale.
  ctx.save()
  ctx.shadowColor = colors.haze
  ctx.shadowBlur = 56 * pixelRatio
  fill(inside, colors.land)
  ctx.restore()

  // Clip every layer in projected space so strokes, shadows and partially
  // intersecting polygons cannot extend beyond the surveyed campus.
  ctx.save()
  ctx.clip(inside.path)
  const sites = data.sites.filter(visible)
  for (const park of data.park.filter(visible)) fill(park, colors.park)
  for (const s of sites) {
    if (/lawn|garden|park$|nursery/.test(s.id)) fill(s, colors.park)
    if (/parking|main_gate/.test(s.id)) fill(s, colors.block)
  }

  lines(data.paths, colors.verge, 31)
  for (const [x, y, r, shade] of data.trees) {
    if (!bounds.contains([x, y])) continue
    ctx.beginPath()
    ctx.fillStyle = colors.tree[shade]
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fill()
  }
  lines(data.walks, colors.street, 3)
  lines(data.lanes, colors.street, 6)
  for (const item of data.buildings.filter(visible)) fill(item, colors.house)

  for (const site of sites) {
    const id = site.id
    if (/ground|court|box_cricket/.test(id)) {
      fill(site, /court/.test(id) ? colors.court : colors.pitch)
      if (!/oat|kho|kabaddi/.test(id)) sportsField(ctx, site, colors)
    } else if (!/lawn|garden|park|main_gate|nursery/.test(id)) {
      ctx.translate(0, 2.8)
      fill(site, colors.wall)
      ctx.translate(0, -2.8)
      fill(site, id.length % 3 ? colors.roof : colors.roofLight)
      lines([site], colors.wall, 1)
    }
  }

  const roadWidth = Math.max(7, Math.min(15, 9.8 / scale ** .32))
  lines(data.paths, colors.edge, roadWidth + 2.4)
  lines(data.paths, colors.road, roadWidth)
  ctx.restore()
  ctx.setLineDash([6 / scale, 5 / scale])
  lines([inside], colors.boundary, 1.4 / scale)
}

export function mapTiles(data, dark) {
  const tileSize = 512
  const layer = L.gridLayer({ tileSize, updateWhenZooming: false, keepBuffer: 2 })
  layer.createTile = ({ x, y, z }) => {
    const tile = document.createElement('canvas')
    const pixelRatio = 2
    tile.width = tile.height = tileSize * pixelRatio
    const ctx = tile.getContext('2d')
    const scale = 2 ** (z - reference)
    const colors = dark ? palettes.night : palettes.day
    ctx.scale(pixelRatio, pixelRatio)
    ctx.translate(-x * tileSize, -y * tileSize)
    ctx.scale(scale, scale)
    const start = L.point(x, y).multiplyBy(tileSize / scale)
    const end = start.add([tileSize / scale, tileSize / scale])
    // Include the blur radius when the campus itself falls just outside a tile.
    const pad = Math.max(30, 112 / scale)
    const bounds = L.bounds(start.subtract([pad, pad]), end.add([pad, pad]))
    paint(ctx, data, z, bounds, colors, pixelRatio)
    return tile
  }
  return layer
}
