import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import L from 'leaflet'
import { BusFront, Crosshair, Layers, Maximize, Minus, Plus, LocateFixed } from 'lucide-react'
import { compileMap, mapTiles } from './lib/cartography'
import { PlaceIcon } from './Artwork'

const center = [26.86217, 75.81491]
const labels = {
  'poi-46': 'MNIT Main Gate', 'spice-square': 'Spice Square',
  'poi-69': 'Prabha Bhawan', vltc: 'VLTC', 'poi-60': 'Central Library', 'poi-31': 'Central Canteen',
  'poi-14': 'Sports Complex', 'poi-68': 'Aurobindo Hostel',
  'poi-44': 'Dean’s Gate', 'poi-108': 'Guest House', 'poi-77': 'Football Ground',
  'poi-52': 'Aravali Hostel', 'poi-42': 'OAT', 'poi-47': 'Staff Gate',
  vinodhini_hostel: 'Vinodini Hostel', 'poi-23': 'MIIC', 'poi-109': 'MNIT Mandir',
  'poi-56': 'Satpura Hostel', 'poi-76': 'Night Canteen', 'poi-85': 'Acharya Bhawan',
  'poi-45': 'Back Gate', 'poi-41': 'Service Gate', 'poi-84': 'Dispensary', 'poi-24': 'CSE Dept.',
  'poi-83': 'Children’s Park', 'poi-25': 'Gargi Gate', 'poi-6': 'PMC', 'poi-82': 'Rose Garden',
  'poi-59': 'Civil Dept.', 'poi-63': 'Parijat Hostel', 'poi-53': 'Drona Hostel',
  'poi-79': 'Cricket Ground', 'poi-88': 'Central Lawn', 'poi-40': 'Electrical Dept.',
  'poi-5': 'Hostel 16', 'poi-110': 'Uphaar Store', 'poi-71': 'Vinodini Gate',
  'ashok-vatika': 'Ashok Vatika', 'aurobindo-garden': 'Aurobindo Garden',
}
const highlights = Object.keys(labels)

function visiblePlaces(places, zoom, selected, filtered) {
  // Reserve space for each label at the current scale in priority order.
  const boxes = []
  const featured = new Set(highlights)
  const candidates = [...places].sort((a,b) => priority(a) - priority(b))
  function priority(p) {
    if (p === selected) return -1
    return featured.has(p.id) ? highlights.indexOf(p.id) : 100
  }
  return candidates.filter(p => {
    const rank = priority(p)
    if (!filtered && (rank >= 100 && zoom < 17.4 || rank > 20 && zoom < 16.4 ||
      rank > 13 && zoom < 16)) return false
    const { x, y } = L.CRS.EPSG3857.latLngToPoint(L.latLng(p.coords), zoom)
    const width = Math.min(126, (labels[p.id] || p.name).length * 6.5 + 7)
    const h = !labels[p.id] && width >= 115 ? 75 : 55
    const above = p.id === 'poi-69' && zoom >= 16 && p !== selected
    const top = y - (above ? h - 16 : 16)
    const pad = filtered ? 1 : rank < 10 ? 2 : zoom > 17.3 ? 7 : 12
    if (boxes.some(b => Math.abs(x-b.x) < (width+b.width)/2 + pad &&
      top < b.bottom + (above ? 4 : pad) && top + h > b.top - pad)) return false
    boxes.push({ x, top, width, bottom: top + h - (above ? 9 : 0) })
    return true
  })
}

function Marker({ map, coords, children, priority = 0, className = '' }) {
  const [container] = useState(() => document.createElement('div'))
  const marker = useRef(null)
  useLayoutEffect(() => {
    const icon = L.divIcon({ className: 'map-anchor ' + className, html: container, iconSize: [0,0] })
    const m = L.marker(coords, { icon, interactive: false, keyboard: false, zIndexOffset: priority }).addTo(map)
    marker.current = m
    return () => { m.remove() }
  }, [map, container, priority, className])
  useLayoutEffect(() => { marker.current.setLatLng(coords) }, [coords])
  return createPortal(children, container)
}

function framing(map) {
  const small = window.matchMedia('(max-width: 760px)').matches
  const panel = document.querySelector('.panel')?.getBoundingClientRect()
  const left = small || !panel ? 0 : panel.right + 8
  const bottom = small && panel ? Math.min(panel.height, map.getSize().y * .60) : 0
  const top = small ? 30 : 0
  const available = map.getSize().subtract([left, top + bottom])
  const offset = L.point(-left / 2, (bottom - top) / 2)
  return { small, left, bottom, top, available, offset }
}

function frame(map, target, animate = true) {
  const { small, left, bottom, top, available, offset } = framing(map)
  if (target?.points?.length) {
    map.fitBounds(target.points, {
      paddingTopLeft: [left + 45, top + 48], paddingBottomRight: [65, bottom + 76],
      maxZoom: 18.5, animate,
    })
    return
  }
  const home = !target?.coords
  const fit = small ? Math.max(15.35, Math.min(16.45, 16 + Math.log2(available.x / 510))) :
    16 + Math.log2(Math.min(available.x / 880, available.y / 645))
  const zoom = home ? Math.max(15, Math.min(17.35, fit)) : Math.max(map.getZoom(), 17.75)
  const overview = small ? [26.86255,75.81168] : center
  const pos = map.unproject(map.project(home ? overview : target.coords, zoom).add(offset), zoom)
  map.setView(pos, zoom, { animate, duration: .35 })
}

function RouteLine({ map, route }) {
  useEffect(() => {
    const { points, startOffset, endOffset } = route
    const group = L.layerGroup().addTo(map)
    const line = (ps, dashed) => {
      if (ps.length < 2) return
      const style = { interactive: false, dashArray: dashed ? '3 9' : null }
      L.polyline(ps, { ...style, color: 'white', weight: 9 }).addTo(group)
      L.polyline(ps, { ...style, color: '#6242f3', weight: 5.5 }).addTo(group)
    }
    line(points.slice(startOffset ? 1 : 0, endOffset ? -1 : undefined))
    if (startOffset) line(points.slice(0, 2), true)
    if (endOffset) line(points.slice(-2), true)
    L.circleMarker(points[0], { radius: 7, weight: 4, color: '#5037c6', fillColor: '#fff', fillOpacity: 1 }).addTo(group)
    return () => { group.remove() }
  }, [map, route])
  return null
}

export default function CampusMap({ campus, dark, selected, filter, route, position, locating, onLocate,
  shuttles, onShuttle, onPlace, camera, trackingId }) {
  const root = useRef(null)
  const [map, setMap] = useState(null)
  const [zoom, setZoom] = useState(16)
  const [layers, showLayers] = useState(false)
  const [options, setOptions] = useState({ Places: true, Buildings: true, Shuttles: true })
  const data = useMemo(() => compileMap(campus), [campus])
  const callbacks = useRef({})
  callbacks.current = { onPlace, camera }

  useLayoutEffect(() => {
    const bounds = L.latLngBounds(campus.boundary.map(([lng,lat]) => [lat,lng]))
    const m = L.map(root.current, { zoomControl: false, attributionControl: false, zoomSnap: .05,
      zoomDelta: .65, minZoom: 14, maxZoom: 20, maxBounds: bounds.pad(.55),
      preferCanvas: true, maxBoundsViscosity: .9 })
    frame(m, null, false)
    setMap(m)
    setZoom(m.getZoom())
    m.on('zoomend', () => setZoom(m.getZoom()))
    m.on('click', () => showLayers(false))
    L.control.scale({ imperial: false, maxWidth: 95, position: 'bottomright' }).addTo(m)
    const resize = new ResizeObserver(() => {
      m.invalidateSize({ pan: false })
      frame(m, callbacks.current.camera, false)
    })
    resize.observe(root.current)
    return () => { resize.disconnect(); m.remove() }
  }, [campus])

  useLayoutEffect(() => {
    if (!map) return
    const tiles = mapTiles(options.Buildings ? data : { ...data, buildings: [], sites: [] }, dark).addTo(map)
    return () => { tiles.remove() }
  }, [map, dark, data, options.Buildings])

  useEffect(() => {
    if (!map || !options.Buildings) return
    const group = L.layerGroup().addTo(map)
    for (const { polygon, place } of campus.footprints) {
      const active = selected?.id === place.id
      L.polygon(polygon.map(([lng, lat]) => [lat, lng]), {
        stroke: active, color: '#6946ff', weight: 2, fill: true, fillOpacity: active ? .28 : 0,
        bubblingMouseEvents: false,
      }).addTo(group).on('click', () => callbacks.current.onPlace(place))
    }
    return () => { group.remove() }
  }, [map, campus, selected, options.Buildings])

  useEffect(() => { if (map) frame(map, camera) }, [map, camera])
  useEffect(() => {
    if (trackingId) setOptions(prev => ({...prev, Shuttles: true}))
  }, [trackingId])
  const markers = useMemo(() => {
    const places = filter || campus.places
    return visiblePlaces(selected && !places.includes(selected) ? [selected, ...places] : places,
      zoom, selected, !!filter)
  }, [campus, filter, zoom, selected])

  function control(label, Icon, action, cls = '', disabled = false) {
    return <button type="button" aria-label={label} title={label} disabled={disabled}
      onClick={action} className={'map-button ' + cls}><Icon size={21}/></button>
  }

  return <>
    <div ref={root} id="campus-map" aria-label="Interactive map of MNIT Jaipur" role="region"/>
    {map && <>
      {markers.map(place => {
        const active = place === selected
        if (!active && (!options.Places || route)) return null
        const small = !active && !filter && !highlights.slice(0, 21).includes(place.id)
        return <Marker key={place.id} map={map} coords={place.coords} priority={active ? 3000 : 0}>
          <button aria-label={'Open ' + place.name} title={place.name}
            className={`pin ${place.category} ${active ? 'active' : small ? 'minor' : place.id === 'poi-69' && zoom >= 16 ? 'above' : ''}`}
            onClick={() => onPlace(place)}>
            <span className="pin-icon"><PlaceIcon size={active ? 20 : small ? 13 : 17} place={place}/></span>
            <span className="pin-name">{labels[place.id] || place.name}</span>
          </button>
        </Marker>
      })}
      {options.Shuttles && shuttles.map(s => <Marker key={s.id} map={map} coords={[s.lat,s.lng]} priority={4000} className="vehicle">
        <button className="pin bus" onClick={() => onShuttle(s)}>
          <span className="pin-icon"><BusFront size={19}/></span>
          <span className="pin-name">{s.name}</span>
        </button>
      </Marker>)}
      {position && <Marker map={map} coords={position.coords} priority={5000}><span className="current-dot"/></Marker>}
      {route && <RouteLine map={map} route={route}/>}
      <div className="layers-control">
        <button className="floating layers-button" aria-expanded={layers} onClick={() => showLayers(!layers)}>
          <Layers size={19}/><span>Layers</span>
        </button>
        {layers && <div className="floating layer-menu">
          {Object.keys(options).map(key => <label key={key}>
            {key}<input type="checkbox" checked={options[key]}
              onChange={() => setOptions({ ...options, [key]: !options[key] })}/>
          </label>)}
        </div>}
      </div>
      <div className="map-controls">
        {control('Show full campus', Maximize, () => frame(map, { points: campus.boundary.map(([lng,lat]) => [lat,lng]) }), 'floating fit')}
        <div className="floating zoom-pair">
          {control('Zoom in', Plus, () => map.zoomIn(), '', zoom >= 20)}
          {control('Zoom out', Minus, () => map.zoomOut(), '', zoom <= 14)}
        </div>
        {control(position ? 'Center on my location' : 'Find my location', position ? LocateFixed : Crosshair,
          onLocate, 'floating locate' + (locating ? ' locating' : ''), locating)}
      </div>
      <div className="attribution"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></div>
    </>}
  </>
}
