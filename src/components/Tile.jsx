// Ubin mahjong digambar sendiri dengan SVG: karakter, bulat, bambu, angin, naga, bunga, joker.
import { tileFace, tileLabel } from '../../shared/mahjong.js'

const DOTS = {
  1: [[50, 50]], 2: [[50, 28], [50, 72]], 3: [[26, 24], [50, 50], [74, 76]], 4: [[30, 28], [70, 28], [30, 72], [70, 72]],
  5: [[30, 26], [70, 26], [50, 50], [30, 74], [70, 74]], 6: [[32, 22], [68, 22], [32, 50], [68, 50], [32, 78], [68, 78]],
  7: [[24, 18], [50, 26], [76, 34], [32, 60], [68, 60], [32, 84], [68, 84]], 8: [[32, 16], [68, 16], [32, 39], [68, 39], [32, 62], [68, 62], [32, 85], [68, 85]],
  9: [[22, 20], [50, 20], [78, 20], [22, 50], [50, 50], [78, 50], [22, 80], [50, 80], [78, 80]],
}
const STICKS = {
  2: [[50, 28], [50, 72]], 3: [[50, 26], [30, 72], [70, 72]], 4: [[32, 28], [68, 28], [32, 72], [68, 72]],
  5: [[26, 28], [74, 28], [50, 50], [26, 72], [74, 72]], 6: [[24, 28], [50, 28], [76, 28], [24, 72], [50, 72], [76, 72]],
  7: [[50, 18], [24, 50], [50, 50], [76, 50], [24, 82], [50, 82], [76, 82]], 8: [[20, 28], [40, 28], [60, 28], [80, 28], [20, 72], [40, 72], [60, 72], [80, 72]],
  9: [[22, 18], [50, 18], [78, 18], [22, 50], [50, 50], [78, 50], [22, 82], [50, 82], [78, 82]],
}
const COLORS = { red: '#C9281F', green: '#1E7A4F', blue: '#1F4FA3', ink: '#2A1512' }

function Face({ t }) {
  const f = tileFace(t)
  if (f.suit === 'p') {
    const n = +f.top
    const r = n === 1 ? 26 : n <= 4 ? 15 : n <= 6 ? 12 : 10
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden>
        {DOTS[n].map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={r} fill="none" stroke={i % 3 === 0 && n > 2 ? COLORS.red : COLORS.blue} strokeWidth={n === 1 ? 6 : 4} />
            <circle cx={x} cy={y} r={r * 0.38} fill={i % 3 === 0 && n > 2 ? COLORS.red : COLORS.green} />
          </g>
        ))}
      </svg>
    )
  }
  if (f.suit === 's') {
    const n = +f.top
    if (n === 1) return <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden><path d="M50 18 C30 30 28 60 50 84 C72 60 70 30 50 18Z" fill={COLORS.green} /><circle cx="50" cy="40" r="8" fill={COLORS.red} /><path d="M50 84 V94" stroke={COLORS.green} strokeWidth="5" /></svg>
    const h = n >= 7 ? 26 : 34
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden>
        {STICKS[n].map(([x, y], i) => (
          <g key={i}>
            <rect x={x - 5} y={y - h / 2} width="10" height={h} rx="5" fill={i === 0 && (n === 5 || n === 7 || n === 9) ? COLORS.red : COLORS.green} />
            <rect x={x - 6} y={y - 2} width="12" height="4" rx="2" fill="#FFFDF2" opacity=".55" />
          </g>
        ))}
      </svg>
    )
  }
  if (f.frame) return <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden><rect x="22" y="16" width="56" height="68" rx="6" fill="none" stroke={COLORS.blue} strokeWidth="6" /><rect x="32" y="27" width="36" height="46" rx="3" fill="none" stroke={COLORS.blue} strokeWidth="2.5" /></svg>
  return (
    <span className="flex flex-col items-center justify-center leading-none h-full" style={{ color: COLORS[f.tone] }} aria-hidden>
      <span className="font-serif font-bold" style={{ fontSize: f.bottom ? '1.05em' : '1.5em' }}>{f.top}</span>
      {f.bottom && <span className={`font-serif font-bold ${f.bottom.length > 2 ? 'text-[.38em] tracking-tight mt-[.12em]' : 'text-[.95em] mt-[.05em]'}`} style={{ color: t[0] === 'm' || t === 'jk' ? COLORS.red : undefined }}>{f.bottom}</span>}
    </span>
  )
}

// size = tinggi dalam piksel. Lebar 3:4.
export function MTile({ t, size = 44, dim, onClick, badge, label }) {
  const style = { width: size * 0.74, height: size, fontSize: size * 0.42, borderRadius: size * 0.14, boxShadow: `0 ${Math.max(2, size * 0.07)}px 0 #138A3F` }
  const body = (
    <span className={`relative inline-flex shrink-0 items-center justify-center bg-tile border border-[#EBDCC4] ${dim ? 'opacity-40' : ''}`} style={style}>
      <span className="w-[86%] h-[86%]"><Face t={t} /></span>
      {badge ? <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-ink text-tile text-[11px] font-bold grid place-items-center">{badge}</span> : null}
    </span>
  )
  if (!onClick) return <span role="img" aria-label={label || tileLabel(t)} className="inline-flex">{body}</span>
  return <button type="button" onClick={onClick} aria-label={label || tileLabel(t)} className="inline-flex active:translate-y-0.5 transition-transform">{body}</button>
}

export function TileRow({ tiles, size = 34, groups }) {
  if (groups) {
    return (
      <span className="inline-flex flex-wrap items-end gap-x-2 gap-y-2">
        {groups.map((g, i) => <span key={i} className="inline-flex gap-[2px]">{g.map((t, j) => <MTile key={j} t={t} size={size} />)}</span>)}
      </span>
    )
  }
  return <span className="inline-flex flex-wrap gap-[2px]">{tiles.map((t, i) => <MTile key={i} t={t} size={size} />)}</span>
}
