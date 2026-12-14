import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, BusFront, ChevronRight, Eye, EyeOff, LogOut, Radio, Square, X } from 'lucide-react'
import { DriverIcon, ShuttleArt } from './Artwork'

export function ShuttleBanner({ onClick, count }) {
  return <button className="shuttle-banner" onClick={onClick}>
    <span className="banner-heading">Campus shuttle</span>
    <span className="banner-link">{count ? count + ' live now' : 'Track live'} <ArrowUpRight size={16}/></span>
    <ShuttleArt/>
  </button>
}

export function ShuttleList({ feed, onSelect, onDriver, driver, trackingId }) {
  const { shuttles, connected } = feed
  return <div className="shuttle-list">
    <div className="shuttle-hero"><ShuttleArt/></div>
    <h3><span className={connected ? shuttles.length ? 'status online' : 'status idle' : 'status'}/>{connected
      ? shuttles.length ? 'On campus now' : 'No active shuttles'
      : 'Connecting to shuttles…'}</h3>
    {!shuttles.length && <p>{connected ? 'Shuttles will appear here and on the map when a driver starts sharing.' :
      'Checking for live locations. This list updates automatically.'}</p>}
    {shuttles.map(s => <button key={s.id} className={'shuttle-row ' + (s.id === trackingId ? 'following' : '')} onClick={() => onSelect(s)}>
      <BusFront size={24}/><span><strong>{s.name}</strong>
        <small>{s.id === trackingId ? 'Following on map' : 'Show on map'}{s.speed != null && ' · ' + Math.round(s.speed * 3.6) + ' km/h'}</small>
      </span><ChevronRight size={18}/>
    </button>)}
    <button className="secondary driver-link" onClick={onDriver}><DriverIcon/>{driver ? 'Driver controls' : 'Driver login'}</button>
  </div>
}

export function Dialog({ children, title, close, wide = false }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog className={wide ? 'floor-dialog' : ''} aria-labelledby="dialog-title" ref={ref}
    onCancel={close} onClick={e => { if (e.target === ref.current) close() }}>
    <section className="dialog-inner">
      <div className="dialog-title"><h2 id="dialog-title">{title}</h2>
        <button className="icon-btn" aria-label="Close dialog" onClick={close}><X size={21}/></button>
      </div>
      {children}
    </section>
  </dialog>
}

export function DriverDialog({ session, close }) {
  const { driver, loading, error, sharing, lastFix } = session
  const [show, setShow] = useState(false)
  function submit(e) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    session.login(data.get('username'), data.get('password'))
  }
  return <Dialog title={driver ? 'Driver controls' : 'Driver login'} close={close}>
    {driver ? <>
      <div className="driver-status">
        <BusFront/><div><strong>{driver.name}</strong>
        <small>{sharing ? lastFix ? 'Sharing live location' : 'Waiting for GPS…' : 'Location sharing is off'}</small></div>
      </div>
      <p>{sharing ? 'Keep this page open and your screen awake while driving. You can close this dialog.' :
        'When you start sharing, anyone on the map can see this shuttle’s location and speed.'}</p>
      <button className={'primary ' + (sharing ? 'stop' : '')} onClick={sharing ? session.stop : session.start} disabled={loading}>
        {sharing ? <><Square size={16}/>Stop sharing</> : <><Radio size={18}/>Start sharing location</>}
      </button>
      <button className="secondary" disabled={loading} onClick={session.logout}><LogOut size={17}/>Log out</button>
    </> : <form onSubmit={submit}>
      <p>Sign in with your assigned driver account to share a shuttle’s live location.</p>
      <label>Driver username<input name="username" autoComplete="username" required placeholder="Enter username" maxLength="64"/></label>
      <label>Password<span className="password">
        <input name="password" type={show ? 'text' : 'password'} autoComplete="current-password" required maxLength="256" placeholder="Enter password"/>
        <button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
          {show ? <EyeOff size={18}/> : <Eye size={18}/>}
        </button>
      </span></label>
      <button className="primary" type="submit" disabled={loading}>{loading ? 'Please wait…' : 'Log in'}</button>
    </form>}
    {error && <p role="alert" className="error">{error}</p>}
  </Dialog>
}
