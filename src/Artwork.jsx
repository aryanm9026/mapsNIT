import {
  BedDouble, BookOpen, BriefcaseBusiness, Building2, CalendarDays, Cross, DoorOpen, Goal,
  GraduationCap, Landmark, MapPin, ShoppingBag, Trees, Utensils, Volleyball,
} from 'lucide-react'

export const icons = {
  academic: GraduationCap, hostel: BedDouble, food: Utensils, sport: Volleyball,
  garden: Trees, gate: DoorOpen, service: Building2, event: CalendarDays,
}

export function PlaceIcon({ place, size = 18 }) {
  const Icon = ({
    'poi-60': BookOpen, 'poi-69': Landmark, 'poi-84': Cross, 'poi-110': ShoppingBag,
    'poi-77': Goal, 'poi-42': Landmark, 'poi-95': BriefcaseBusiness, 'poi-109': Landmark,
  })[place.id] || icons[place.category] || MapPin
  return <Icon size={size} strokeWidth={2.15}/>
}

export function DriverIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
    <circle cx="12" cy="12" r="9.5"/>
    <circle cx="12" cy="12" r="2"/>
    <path d="M2.8 10Q12 7.2 21.2 10M3 12Q10 12 10 21M21 12Q14 12 14 21"/>
  </svg>
}

function Arches({ x, y, count, width = 8, fill = '#655764' }) {
  return Array.from({length:count}, (_, i) => <path key={i} fill={fill}
    d={`M${x+i*width} ${y}v-7a3 3 0 0 1 6 0v7z`}/>)
}

function Windows({ x, y, count, rows = 1, width = 8, fill = '#44556b' }) {
  return Array.from({length:rows * count}, (_, i) => <rect key={i} fill={fill}
    x={x+(i%count)*width} y={y+Math.floor(i/count)*10} width={width-2} height="6"/>)
}

function Tree({ x, size, color }) {
  return <g transform={`translate(${x} 75) scale(${size})`}>
    <path d="M0 0v-16" stroke="#815a37" strokeWidth="2"/>
    <path d="M-1-5c-13 0-12-24 1-29 8 1 16 29-1 29" fill={color}/>
    <path d="M0-6q9-3 0-28c8 1 16 29 0 28" fill="#193831" opacity=".2"/>
  </g>
}

// Miniature campus illustrations for the four shortcuts.
export function Postcard({ place }) {
  const id = place.id
  const sky = { vltc: '#a1d3ef', 'poi-60':'#cde4ef','poi-31':'#ffe0ab','poi-69':'#c6d9f5' }[id]
  if (!sky) return <span className={`category-icon ${place.category}`}><PlaceIcon place={place} size={21}/></span>
  return <svg className="postcard" viewBox="0 0 100 78" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="100" height="78" fill={sky}/>
    <circle r="8" cx="76" cy="16" fill="#fff3ca"/>
    <path d="M2 14h24Q24 8 19 10Q12 1 7 10Q3 9 2 14M65 25h35q-5-6-13-4-3-7-11-1-8-2-11 5" fill="white" opacity=".85"/>
    <path d="M0 54Q8 33 28 48T77 47Q92 30 100 45V78H0" fill="#7b9962"/>
    <path d="M0 69H100V78H0" fill="#a1ba6d"/>
    {id === 'vltc' && <g>
      <path d="M1 69V34L46 20 96 35V69" fill="#e2a47b"/>
      <path d="M1 68V35L46 21V68" fill="#C47755"/>
      <path d="M1 35L46 20 98 34M2 49L46 39 96 49" fill="none" stroke="#fff5de" strokeWidth="3"/>
      <Windows x={53} y={37} count={5} width={8} rows={2}/><Windows x={9} y={39} count={4} rows={2}/>
      <path d="M28 69V36L50 28 70 34V69" fill="#f3d3a0"/>
      <path d="M34 69V39L48 34V69M52 34L65 37V69H52" fill="#556479"/>
      <path d="M25 51L51 45 76 51V55L51 50 25 55" fill="#fff6d5"/>
      <path d="M29 53V69M70 53V69" stroke="#ffefc2" strokeWidth="3"/>
    </g>}
    {id === 'poi-60' && <g>
      <rect x="5" y="32" width="89" height="37" fill="#c27f63"/>
      <path d="M3 32H95M3 47H95" stroke="#ffefcd" strokeWidth="4"/>
      <Windows x={9} y={37} count={10} rows={2}/>
      <rect x="29" y="23" width="43" height="46" fill="#f9d5a7"/>
      <rect x="34" y="32" width="33" height="37" fill="#4d6275"/>
      <path fill="#fceac8" d="M25 30V26L50 15 76 26V30ZM32 33H36V69H32ZM42 33H46V69H42ZM54 33H58V69H54ZM65 33H69V69H65Z"/>
      <path d="M34 49H69" stroke="#edd5bc" strokeWidth="3"/>
    </g>}
    {id === 'poi-31' && <g>
      <path d="M6 46H94V69H6" fill="#ef9c67"/>
      <path d="M1 45L17 30H82L98 45Z" fill="#b95b39"/>
      <rect x="27" y="47" width="46" height="18" rx="1" fill="#684641"/>
      <path d="M34 48V64M51 48V64M67 48V64M24 64H77" stroke="#ffdda2" strokeWidth="3"/>
      {Array.from({length:10}, (_, i) => <path key={i} d={`M${15+i*7} 41h7v9q-3.5 6-7 0Z`} fill={i%2?'#f9efcb':'#d84c32'}/>)}
      <path d="M20 60V73M26 68H14M84 60V73" stroke="#422b33" strokeWidth="1.7"/>
      <path d="M8 60L20 53 32 60M72 60L84 53 96 60" fill="#f8e3bb"/>
    </g>}
    {id === 'poi-69' && <g>
      <rect x="6" y="30" width="88" height="40" fill="#db926d"/>
      <Arches x={11} y={44} count={10}/><Arches x={11} y={63} count={10}/>
      <path d="M3 29H97M3 47H97" stroke="#ffedcb" strokeWidth="4"/>
      <path d="M32 70V26H68V70M31 24H69V20H31" fill="#f2b987"/>
      <path d="M35 20Q50 1 65 20" fill="#c56e52"/>
      <path d="M39 70V48Q50 29 61 48V70" fill="#654851"/>
      <circle cx="50" cy="30" r="5" fill="#fff5dc"/>
      <path d="M50 27V30L53 31" stroke="#70494b" fill="none" strokeWidth="1.5"/>
    </g>}
    <path d="M38 68H62L75 78H24" fill="#e7d4b9"/>
    <Tree x={9} size={1.12} color="#407855"/><Tree x={19} size={.62} color="#65a15a"/>
    <Tree x={93} size={1.33} color="#3e775d"/><Tree x={83} size={.78} color="#5e9955"/>
    <path d="M0 75Q18 68 32 75M76 76Q96 68 100 74" fill="#356047"/>
  </svg>
}

export function ShuttleArt() {
  return <svg viewBox="0 0 184 110" className="shuttle-art" aria-hidden="true">
    <circle cx="124" cy="54" r="49" fill="#dfd9ff"/>
    <path d="M36 84V42h12v9h7V31h26V63h13V45h13V36h23v14h16V29h18v55Z" fill="#c7bdfb"/>
    <path d="M23 27q3-6 10-5 7-12 17 0 7-2 11 5M133 17q4-6 11-4 7-10 14 0 6-1 9 4" fill="white"/>
    <path d="M145 79c7-56 19-59 23 0M155 81q22-68 29-17V87" fill="#8773ed"/>
    <path d="M14 97Q14 47 27 51q9 4 7 38" fill="#8975ee"/>
    <ellipse cx="98" cy="94" rx="80" ry="5" fill="#c2b6ff"/>
    <path d="M16 89h156m-159 5h10m136-7h19" stroke="#8972e9" strokeWidth="1.6" strokeLinecap="round"/>
    <path d="M38 82v-38q0-7 9-8l70-7q8 0 14 4l12 9q5 5 6 16l3 27-42 6Z" fill="#5939df"/>
    <path d="M38 78V44q0-7 9-8l70-7 4 5-9 46Z" fill="#876dff"/>
    <path d="M38 65l69 1v10l-69-3Z" fill="#f7f5ff"/>
    <path d="M43 46q0-3 3-3l58-6-2 25H43Z" fill="#272353"/>
    <path d="M55 42v21m16-23v23m16-24v23" stroke="#a692fe" strokeWidth="2"/>
    <path d="M70 41L56 61H46l14-19M97 39L79 61h6l16-22" fill="#fff" opacity=".18"/>
    <path d="M107 80l2-32q1-12 8-12l23 5q5 1 7 14l4 23Z" fill="#252250"/>
    <path d="M113 50l32 4 2 13-35-2Z" fill="#7062b9"/>
    <path d="M119 50l-6 14h8l7-13M138 53l-6 12h4l6-12" opacity=".5" fill="#cecaff"/>
    <path d="M123 43l13 2" stroke="#ffdba1" strokeWidth="2.5" strokeLinecap="round"/>
    <path d="M107 68l43 2 2 17h-45Z" fill="#6547ee"/>
    <path d="M110 85h42l-1 5h-42Z" fill="#34266d"/>
    <path d="M111 75l9 2v3h-8Zm38 1-6 1v3h7Z" fill="#fff5c3"/>
    <path d="M125 80h13v5h-13Z" fill="#f5b545"/>
    <path d="M110 52l-7-2-1 8M147 53h6v7" stroke="#292456" strokeWidth="3" fill="none" strokeLinecap="round"/>
    {[51,94,142].map((x,i)=><g key={x} transform={`translate(${x},${[81,87,89][i]})`}>
      <ellipse rx="7" ry="10" fill="#262149"/><ellipse rx="3.5" ry="5.5" fill="#bcb6da"/>
    </g>)}
  </svg>
}
