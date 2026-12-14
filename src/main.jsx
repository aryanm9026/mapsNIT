import { useState, useRef, useEffect, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft, ArrowRight, ArrowUpDown, Bookmark, BusFront, ChevronDown, ChevronRight,
  Compass, Footprints, Grid2X2, LocateFixed, MapPin, MapPinned, Moon, Navigation,
  PanelLeftClose, PanelLeftOpen, Search, Sun, Waypoints, X,
} from 'lucide-react'
import '@fontsource-variable/dm-sans/index.css'
import 'leaflet/dist/leaflet.css'
import './style.css'
import './map.css'
import './responsive.css'
import { categories, loadCampus, searchPlaces } from './lib/campus'
import { distanceMeters } from './lib/routing'
import { useDriver, useShuttles } from './lib/tracking'
import CampusMap from './CampusMap'
import { DriverIcon, icons, Postcard } from './Artwork'
import { ShuttleBanner, ShuttleList, DriverDialog, Dialog } from './Shuttles'

const tabs = [['explore', 'Explore', Compass], ['shuttles', 'Shuttles', BusFront], ['saved', 'Saved', Bookmark]]
const subtitles = { vltc: 'Academic building', 'poi-60': 'Library', 'poi-31': 'Food & dining', 'poi-69': 'Administration' }
const floors = { library: [1, 2], cse_department: [1] }
const distance = n => n >= 1000 ? (n / 1000).toFixed(1) + ' km' : Math.round(n) + ' m'
const gps = { id: 'gps', name: 'My location' }

function useStored(key, initial) {
  const [value, update] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) ?? initial } catch { return initial }
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage is optional */ }
  }, [key, value])
  return [value, update]
}

function Header({ tab, go, dark, setDark, driver, onDriver, live }) {
  return <header>
    <div className="brand-group">
      <button className="brand" onClick={() => go('explore')} aria-label="MapsNIT home">
        <img src="/mark.svg" width="39" height="39" alt=""/>Maps<span>NIT</span>
      </button>
      <span className="campus-name"><MapPin size={16}/>MNIT Jaipur</span>
    </div>
    <nav aria-label="Campus">
      {tabs.map(([id, text, Icon]) => <button key={id} aria-current={id === tab ? 'page' : undefined} onClick={() => go(id)}>
        <Icon size={19}/>{text}{id === 'shuttles' && live > 0 && <span className="status online"/>}
      </button>)}
    </nav>
    <div className="actions">
      <button className="icon-btn theme" onClick={() => setDark(!dark)} aria-label={dark ? 'Light mode' : 'Dark mode'}>
        {dark ? <Sun size={21}/> : <Moon size={21}/>}
      </button>
      <button className="driver" onClick={onDriver}>
        {driver.sharing ? <span className="status online"/> : <DriverIcon/>}
        {driver.sharing ? 'Sharing GPS' : driver.driver ? 'Driver controls' : 'Driver login'}
      </button>
    </div>
  </header>
}

function SearchBox({ value, change, placeholder, focus }) {
  return <label className="search">
    <Search size={20}/><input type="search" value={value} onChange={e => change(e.target.value)}
      placeholder={placeholder} aria-label={placeholder} onKeyDown={e => {
        if (e.key === 'Escape') { change(''); e.target.blur(); e.stopPropagation() }
      }} autoFocus={focus}/>
    {value ? <button className="icon-btn clear" aria-label="Clear search" onClick={() => change('')}><X size={17}/></button> :
      !focus && <kbd>/</kbd>}
  </label>
}

function SaveButton({ place, saved, toggle }) {
  const active = saved.includes(place.id)
  return <button className="icon-btn save" aria-pressed={active}
    aria-label={(active ? 'Unsave ' : 'Save ') + place.name} onClick={() => toggle(place.id)}>
    <Bookmark size={19} fill={active ? 'currentColor' : 'none'}/>
  </button>
}

function PlaceList({ places, choose, saved, toggle, position, searching }) {
  if (!places.length) return <div className="empty"><Search/><h3>No places found</h3>
    <p>Try a building name, a lab or a course code.</p></div>
  return <div className="places">{places.map(p => <div className="place-row" key={p.id}>
    <button className="place-select" onClick={() => choose(p)}>
      <Postcard place={p}/>
      <span className="place-text"><strong>{p.name}</strong>
        <small>{position && distance(distanceMeters(position.coords,p.coords)) + ' · '}
        {searching && p.detail || subtitles[p.id] || categories[p.category]}</small>
      </span>
    </button>
    {toggle && <SaveButton place={p} saved={saved} toggle={toggle}/>}
  </div>)}</div>
}

function CategoryTiles({ more, select }) {
  const list = more ? Object.keys(categories) : ['academic','hostel','food','sport','more']
  return <div className={'categories' + (more ? ' more' : '')}>
    {list.map(id => {
      const Icon = icons[id] || Grid2X2
      return <button onClick={() => select(id)} key={id}>
        <span className={'category-icon ' + id}><Icon size={22}/></span>{categories[id] || 'More'}
      </button>
    })}
  </div>
}

function PlaceDetails({ place, saved, toggle, directions, position }) {
  const [floor, setFloor] = useState(null)
  const [zoomPlan, setZoomPlan] = useState(false)
  return <div className="details">
    <div className="place-head"><Postcard place={place}/><div><h2>{place.name}</h2>
      <small>{subtitles[place.id] || categories[place.category]}
        {position && ' · ' + distance(distanceMeters(position.coords,place.coords)) + ' away'}</small>
    </div><SaveButton {...{ place, saved, toggle }}/></div>
    {place.detail && <p>{place.detail}</p>}
    {place.timings && <p>Archived event · {place.timings}</p>}
    <div className="coords"><MapPin size={15}/>{place.coords.map(n => n.toFixed(6)).join(', ')}
      {place.source && <a href={place.source} target="_blank" rel="noopener noreferrer">Google Maps</a>}
    </div>
    <button className="primary" onClick={directions}><Navigation size={17}/>Directions</button>
    {floors[place.building] && <button className="secondary" onClick={() => setFloor(1)}>
      <MapPinned size={18}/>{place.building === 'library' ? 'Floor previews' : 'Indoor map'}</button>}
    {floor && <Dialog title={place.name} close={() => setFloor(null)} wide>
      {place.building === 'library' && <p>The original library plans are placeholders. Room layouts are not available yet.</p>}
      <div className="floors">{floors[place.building].map(n => <button key={n} aria-pressed={n === floor} onClick={() => setFloor(n)}>Floor {n}</button>)}</div>
      <div className="plan"><button aria-label={zoomPlan ? 'Fit floor plan' : 'Enlarge floor plan'} aria-pressed={zoomPlan}
        onClick={() => setZoomPlan(!zoomPlan)}>
        <img src={`/imgs/indoor/${place.building}/${place.building}_floor${floor}.png`} alt={place.name + ' floor ' + floor}/>
      </button></div>
    </Dialog>}
  </div>
}

function Trip({ ends, setEnds, route, edit, fit, locate, locating, position }) {
  const [from, to] = ends
  return <div className="trip">
    <div className="endpoints"><div>
      <button onClick={() => edit(0)}><span className="start-point"/>{from.name}</button>
      <button onClick={() => edit(1)}><MapPin size={18}/>{to.name}</button>
    </div><button aria-label="Reverse directions" className="icon-btn" onClick={() => setEnds([to,from])}><ArrowUpDown size={19}/></button></div>
    {!ends.includes(gps) && <button className="text-button from-here" onClick={locate} disabled={locating}>
      <LocateFixed size={16}/>{locating ? 'Finding your location…' : 'Start from my location'}
    </button>}
    {route ? <>
      <div className="trip-summary"><Footprints size={22}/><b>{Math.ceil(route.meters / 75)} min</b> · {distance(route.meters)}
        {ends.includes(gps) && position?.speed != null && ' · ' + Math.round(position.speed * 3.6) + ' km/h'}</div>
      <p>{route.meters < 12 ? ends.includes(gps) ? 'You’re at the destination.' : 'These points are close together.' :
        'Follow the purple route.' + (route.startOffset > 1 || route.endOffset > 1 ? ' Dashed sections are approximate links to the nearest path.' : '')}</p>
      <button className="primary" onClick={fit}><Waypoints size={18}/>Show route</button>
    </> : <p>This route is outside the mapped walking paths. Choose another starting point.</p>}
  </div>
}

function App({ campus }) {
  const [dark, setDark] = useStored('mapsnit-dark', false)
  const [saved, setSaved] = useStored('mapsnit-places', [])
  const [tab, setTab] = useState('explore')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [selected, setSelected] = useState(null)
  const [ends, setEnds] = useState(null)
  const [picker, setPicker] = useState(null)
  const [lookup, setLookup] = useState('')
  const [collapsed, collapse] = useState(false)
  const [expanded, expand] = useState(false)
  const [camera, move] = useState({})
  const [driverOpen, setDriverOpen] = useState(false)
  const [trackingId, track] = useState(null)
  const [position, setPosition] = useState(null)
  const [locating, setLocating] = useState(false)
  const [toast, notify] = useState('')
  const watch = useRef(null)
  const panel = useRef(null)
  const feed = useShuttles()
  const session = useDriver()
  const home = tab === 'explore' && !category && !query && !selected
  const more = category === 'more'
  const toggle = id => setSaved(prev => prev.includes(id) ? prev.filter(v => v !== id) : [...prev, id])
  const route = useMemo(() => {
    if (!ends) return null
    const coords = p => p === gps ? position?.coords : p.coords
    return campus.route(coords(ends[0]), coords(ends[1]))
  }, [ends, campus, position])
  const results = useMemo(() => {
    if (tab === 'saved') return saved.map(id => campus.byId.get(id)).filter(Boolean)
    if (category && !more) {
      const list = category === 'all' ? campus.places : campus.all.filter(p => p.category === category)
      const matches = searchPlaces(list, query)
      if (!query && position && category !== 'event') {
        matches.sort((a,b) => distanceMeters(a.coords,position.coords) - distanceMeters(b.coords,position.coords))
      }
      return matches
    }
    return query.trim() ? searchPlaces(campus.all, query) : campus.popular
  }, [tab, query, saved, category, campus, more, position])
  const filtered = tab === 'saved' || tab === 'explore' && (category && !more || query.trim())

  useEffect(() => { if (toast) {
    const timer = setTimeout(() => notify(''), 4500)
    return () => clearTimeout(timer)
  } }, [toast])

  useEffect(() => {
    if (!trackingId) return
    const active = feed.shuttles.find(s => s.id === trackingId)
    if (active) move({coords:[active.lat, active.lng]})
    else { track(null); notify('This shuttle is no longer live.') }
  }, [trackingId,feed.shuttles])

  useEffect(() => {
    if (ends) move(route || selected)
  }, [ends])

  useEffect(() => {
    if (!panel.current) return
    const sheet = panel.current
    const resize = new ResizeObserver(() => {
      sheet.parentElement?.style.setProperty('--sheet-height', sheet.offsetHeight + 'px')
    })
    resize.observe(sheet)
    return () => resize.disconnect()
  }, [collapsed])

  useEffect(() => {
    function handle(e) {
      if (document.querySelector('dialog[open]') || e.target.tagName === 'INPUT') return
      if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        go('explore')
        requestAnimationFrame(() => document.querySelector('.search input')?.focus())
      } else if (e.key === 'Escape') back()
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  useEffect(() => () => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
  }, [])

  function go(next) {
    setTab(next); setQuery(''); setCategory(''); setSelected(null); setEnds(null); setPicker(null)
    collapse(false); expand(next !== 'explore'); move({}); track(null)
  }
  function back() {
    if (picker != null) setPicker(null)
    else if (ends) { setEnds(null); move({...selected}) }
    else if (selected) { setSelected(null); move({}); expand(tab !== 'explore' || !!category || !!query) }
    else go('explore')
  }
  function choose(place) {
    if (picker != null) {
      setEnds(ends.map((v,i) => i === picker ? place : v))
      setPicker(null)
    } else {
      setSelected(place)
      setEnds(null)
      move({ ...place })
      if (tab === 'shuttles') setTab('explore')
    }
    collapse(false); expand(false); track(null)
  }
  function selectCategory(id) {
    setQuery(''); setCategory(id); expand(true); move({})
  }
  function onShuttle(shuttle) {
    go('shuttles'); track(shuttle.id); expand(false)
    move({coords:[shuttle.lat,shuttle.lng]})
  }

  function toggleSheet() {
    if (!home) collapse(true)
    else expand(!expanded)
    move({...camera})
  }

  function stopLocating() {
    navigator.geolocation.clearWatch(watch.current)
    watch.current = null
    setPosition(null)
    if (ends?.includes(gps)) { setEnds(null); setPicker(null); move(selected) }
  }

  function locate(startRoute = false) {
    function found(point) {
      if (startRoute) {
        setPicker(null)
        setEnds(prev => prev && [gps, prev[1]])
        expand(false)
      } else { move({coords:point.coords}); track(null); expand(false) }
    }
    if (position) return found(position)
    if (!navigator.geolocation) return notify('Location needs HTTPS or localhost and a GPS-enabled browser.')
    if (locating) return
    setLocating(true)
    function fail(message) {
      notify(message)
      navigator.geolocation.clearWatch(watch.current)
      watch.current = null
      setPosition(null)
      setLocating(false)
    }
    let first = true
    watch.current = navigator.geolocation.watchPosition(({coords}) => {
      const point = { coords:[coords.latitude,coords.longitude], speed:coords.speed }
      if (distanceMeters(point.coords,[26.8624,75.814]) > 1300) {
        fail('You’re outside MNIT. Choose a campus starting point for directions.')
        return
      }
      setPosition(point)
      setLocating(false)
      if (first) { first = false; found(point) }
    }, err => fail(err.code === 1 ? 'Location permission denied. Enable it in browser settings.' :
      'Location unavailable. Try again outdoors.'), {enableHighAccuracy:true, timeout:12000, maximumAge:5000})
  }

  const listProps = { choose, saved, toggle, position }
  const title = picker != null ? picker === 0 ? 'Starting point' : 'Destination'
    : ends ? 'Walking directions' : selected ? 'Place details' :
    tab === 'saved' ? 'Saved places' : tab === 'shuttles' ? 'Live shuttles' :
    more ? 'Categories' : category === 'all' ? 'All places' : categories[category] || 'Explore campus'
  const onDriver = () => { if (!session.sharing) session.clearError(); setDriverOpen(true) }
  const destination = ends ? (ends[1] === gps ? null : ends[1]) : selected
  const mobileTall = expanded && !selected && !trackingId || picker != null
  return <div data-theme={dark ? 'night' : 'day'} className={'app' + (collapsed ? ' collapsed' : '')}>
    <Header {...{ tab, go, dark, setDark, driver:session, onDriver, live:feed.shuttles.length }}/>
    <main className={`${home ? 'home' : ''} ${mobileTall ? 'tall' : ''}`}>
      <CampusMap {...{campus, dark, position, route, camera, locating, onShuttle, selected:destination,
        filter:filtered ? results : null, onPlace:choose, shuttles:feed.shuttles, trackingId, onLocate:() => locate()}}/>
      {position && <button className="gps-chip floating" onClick={stopLocating} aria-label="Stop using my location">
        <LocateFixed size={16}/> {position.speed != null ? Math.round(position.speed * 3.6) + ' km/h' : 'Location on'} <X size={16}/>
      </button>}
      {!collapsed ? <aside ref={panel} className="panel floating" aria-label={title}>
        <button className="grab" aria-label={home && !expanded ? 'Expand panel' : 'Minimize panel'} onClick={toggleSheet}><span/></button>
        <div className="panel-top">
          <div className="panel-heading">
            {(selected || category || query) && <button aria-label="Back" className="icon-btn back" onClick={back}><ArrowLeft size={20}/></button>}
            <h1>{title}</h1>
            <button className="icon-btn collapse" aria-label="Hide panel" title="Hide panel" onClick={() => { collapse(true); move({...camera}) }}>
              <PanelLeftClose size={19}/>
            </button>
            <button className="icon-btn mobile-close" aria-label={home && !expanded ? 'Expand' : 'Minimize'} onClick={toggleSheet}><ChevronDown size={22}/></button>
          </div>
          {picker != null ? <SearchBox key="pick" value={lookup} change={setLookup} focus placeholder="Search campus places"/> :
            tab === 'explore' && !selected && !more && <SearchBox value={query} change={q => { setQuery(q); expand(!!q || !!category) }}
              placeholder="Search places, labs, and more"/>}
          {(home || more) && <CategoryTiles more={more} select={selectCategory}/>}
        </div>
        <div className="panel-scroll" key={title + query + picker + lookup}>
          {picker != null ? <>
            {picker === 0 && <button className="text-button from-here" disabled={locating} onClick={() => locate(true)}><LocateFixed size={17}/>My location</button>}
            <PlaceList places={searchPlaces(campus.places, lookup)} choose={choose}/>
          </> : ends ? <Trip {...{ends, setEnds, route, position, locating, edit:i => {setPicker(i); setLookup('')},
            fit:() => { move({...route}); expand(false) }, locate:() => locate(true)}}/> :
          selected ? <PlaceDetails key={selected.id} {...listProps} place={selected} directions={() => setEnds([
            position ? gps : selected === campus.mainGate ? campus.popular[0] : campus.mainGate, selected,
          ])}/> :
          tab === 'shuttles' ? <ShuttleList {...{ feed, trackingId, onSelect:onShuttle, onDriver, driver:session.driver }}/> :
          tab === 'saved' && !results.length ? <div className="empty">
            <Bookmark/><h3>No saved places yet</h3><p>Use the bookmark icon to keep your favorite campus spots here.</p>
            <button className="secondary" onClick={() => go('explore')}>Explore campus <ArrowRight size={16}/></button></div> :
          !more && <>
            {home ? <div className="section-title"><h3>Popular places</h3>
              <button className="text-button" onClick={() => selectCategory('all')}>View all <ChevronRight size={15}/></button>
            </div> : <div className="result-count">{results.length} {results.length === 1 ? 'place' : 'places'}</div>}
            <PlaceList {...listProps} places={results} searching={!!query || category === 'event'}/>
            {home && <ShuttleBanner count={feed.shuttles.length} onClick={() => go('shuttles')}/>}
          </>}
        </div>
      </aside> : <button className="floating reopen" onClick={() => { collapse(false); move({...camera}) }}><PanelLeftOpen size={19}/>{title}</button>}
      {toast && <div role="status" className="toast">{toast}</div>}
    </main>
    {driverOpen && <DriverDialog session={session} close={() => setDriverOpen(false)}/>}
  </div>
}

const root = createRoot(document.getElementById('root'))
root.render(<div className="splash"><img src="/mark.svg" alt="Loading MapsNIT"/></div>)
loadCampus().then(campus => root.render(<App campus={campus}/>)).catch(() => root.render(
  <div className="splash">Campus map unavailable.<button onClick={() => location.reload()}>Retry</button></div>
))
