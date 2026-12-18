import { useId } from 'react'
import { CONTINENT, ISLANDS, polygonPath } from '../geo/continent'
import { buildCountryStates } from '../render/scene'
import type { Project } from '../types'

// The cover uses the actual project geometry rather than an unrelated stock image.
export default function AtlasPoster({ project }: { project: Project }) {
  const id = useId().replace(/:/g, '')
  const countries = buildCountryStates(project, 6)
  const land = polygonPath(CONTINENT)
  return <svg viewBox="0 0 210 112" className="atlas-poster" aria-hidden="true">
    <defs><pattern id={id+'g'} width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#9ac2ae" strokeOpacity=".16" strokeWidth=".28"/></pattern>
      <pattern id={id+'h'} width="1.8" height="1.8" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0 0V2" stroke="#e3cfa6" strokeOpacity=".22" strokeWidth=".28"/></pattern></defs>
    <rect width="210" height="112" fill={'url(#'+id+'g)'}/>
    <g transform="translate(21 4)">
      {[3.5, 2.1, .75].map(w=><path key={w} d={land} fill="none" stroke="#9ab6a1" strokeWidth={w} strokeOpacity=".15"/>)}
      {ISLANDS.map((poly,i)=><path key={i} d={polygonPath(poly)} fill="#546a60" stroke="#c7c096" strokeWidth=".26"/>)}
      {countries.filter(c=>c.cell.length>2).map(c=><path key={c.id} d={polygonPath(c.cell)} fill={c.color} stroke="#d2c9a2" strokeWidth=".4"/>)}
      <path d={land} fill={'url(#'+id+'h)'}/>
      {countries.filter(c=>c.cell.length>2).map(c=><text key={c.id} x={c.centroid.x} y={c.centroid.y} textAnchor="middle" dominantBaseline="middle" fill="#fff3d9" fontFamily="serif" fontWeight="bold" fontSize="9">{c.name}</text>)}
      <path d="M46 58 Q56 42 81 50 T119 59" fill="none" stroke="#f4dba5" strokeWidth=".75" strokeDasharray="1.3 1.8"/>
      {[{x:46,y:58},{x:81,y:50},{x:119,y:59}].map(p=><g key={p.x}><circle cx={p.x} cy={p.y} r="1.85" fill="#172b29" stroke="#f4dba5" strokeWidth=".5"/><circle cx={p.x} cy={p.y} r=".6" fill="#f4dba5"/></g>)}
    </g>
    <g transform="translate(187 16)" fill="none" stroke="#c6ba94" strokeWidth=".5"><circle r="6"/><path d="M0-9V9M-9 0H9M0-5L1.4 0 0-1.3-1.4 0Z" fill="#e0d6b3"/></g>
    <g fill="#c7c6b2" fontSize="2.8" letterSpacing=".55"><text x="8" y="104">IMAGINARY TERRITORIES</text><text textAnchor="end" x="202" y="104">PLATE 01 / 03</text></g>
  </svg>
}
