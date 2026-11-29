import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CreditCard, Trophy, User, Grid2x2 } from 'lucide-react'
import LOGO from '../../assets/logo.webp?inline'
import { api } from '../../lib/api.js'

// Logo bawaan Huhuhaha Mahjong House. Kalau pemilik mengunggah logo lain di Pengaturan, itu yang dipakai.
let venue = null
export function useLogo() {
  const [v, setV] = useState(venue)
  useEffect(() => {
    if (venue) return
    venue = api('/public/venue').then((x) => { venue = x; return x }).catch(() => ({}))
    Promise.resolve(venue).then(setV)
  }, [])
  const x = v && !v.then ? v : {}
  return { src: x.logo || LOGO, name: x.name || 'Huhuhaha Mahjong House' }
}
export { LOGO }
const H = { 'text-xl': 'h-12', 'text-2xl': 'h-16', 'text-3xl': 'h-24', 'text-5xl': 'h-44' }
export function Wordmark({ size = 'text-3xl' }) {
  const { src, name } = useLogo()
  return <h1 className="leading-none"><img src={src} alt={name} className={`${H[size] || 'h-20'} w-auto drop-shadow-[0_4px_10px_rgba(0,0,0,.35)]`} /></h1>
}
export function Felt({ children, nav = true }) {
  return (
    <div className="min-h-full bg-festive text-tile">
      <div className="mx-auto max-w-md px-4 pt-5 pb-24">{children}</div>
      {nav && <BottomNav />}
    </div>
  )
}
function BottomNav() {
  const { pathname } = useLocation()
  const items = [
    { to: '/', label: 'Profil', icon: User },
    { to: '/main', label: 'Meja', icon: Grid2x2 },
    { to: '/kartu', label: 'Kartu', icon: CreditCard },
    { to: '/ranking', label: 'Ranking', icon: Trophy },
  ]
  return (
    <nav className="fixed bottom-0 inset-x-0 bg-felt-deep z-20" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="mx-auto max-w-md grid grid-cols-4">
        {items.map(({ to, label, icon: Icon }) => {
          const on = pathname === to || (to === '/main' && pathname.startsWith('/m/'))
          return (
            <Link key={to} to={to} className={`flex flex-col items-center gap-1 py-2.5 text-xs font-semibold ${on ? 'text-gold' : 'text-tile/70'}`}>
              <Icon size={22} aria-hidden /> {label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
export function Notice({ children }) {
  if (!children) return null
  return <p role="alert" className="rounded-xl bg-red-dot text-white px-3 py-2 text-sm font-semibold">{children}</p>
}

const TILES = {
  chun: ['中', 'text-red-dot'], hatsu: ['發', 'text-bamboo'], haku: ['', ''],
  east: ['東', 'text-ink'], south: ['南', 'text-ink'], west: ['西', 'text-ink'], north: ['北', 'text-ink'],
}
export const AVATARS = Object.keys(TILES)
// Avatar pemain berupa tile mahjong, bukan foto, supaya papan TV rapi dan privasi terjaga.
export function TileAvatar({ id = 'chun', size = 36 }) {
  const [glyph, color] = TILES[id] || TILES.chun
  return (
    <span aria-hidden className={`inline-flex items-center justify-center shrink-0 bg-tile font-serif font-bold ${color}`}
      style={{ width: size * .78, height: size, borderRadius: size * .16, fontSize: size * .52, boxShadow: `0 ${Math.max(2, size * .08)}px 0 var(--color-bamboo)`, lineHeight: 1 }}>
      {id === 'haku' ? <span style={{ width: '56%', height: '66%', border: `${Math.max(1.5, size * .05)}px solid var(--color-blue-dot)`, borderRadius: size * .05 }} /> : glyph}
    </span>
  )
}
const FORM = { M: ['bg-bamboo text-white', 'Ada menang'], K: ['bg-tile-dim text-ink', 'Belum menang'], S: ['bg-tile-dim text-ink', 'Seri'] }
export function Form({ list }) {
  if (!list.length) return <span className="text-sm text-tile/75">Belum ada game</span>
  return (
    <span className="flex gap-1.5" aria-label={`Lima game terakhir: ${list.map((f) => FORM[f][1]).join(', ')}`}>
      {list.map((f, i) => <span key={i} className={`size-8 rounded-lg grid place-items-center font-bold text-sm ${FORM[f][0]}`}>{f}</span>)}
    </span>
  )
}
export const jamMain = (min) => `${Math.floor(min / 60)}j ${String(min % 60).padStart(2, '0')}m`

export function LiveStrip({ live }) {
  if (!live?.tables) return <p className="flex items-center gap-2 text-sm text-tile/80">Belum ada meja yang jalan.</p>
  return (
    <p className="flex items-center gap-2 text-sm">
      <span className="relative flex size-2.5"><span className="absolute inline-flex size-full rounded-full bg-gold opacity-70 motion-safe:animate-ping" /><span className="relative size-2.5 rounded-full bg-gold" /></span>
      <span><b>{live.playing} orang main</b> di {live.tables} meja{live.free_seats > 0 && `, ${live.free_seats} kursi kosong`}</span>
    </p>
  )
}
export function PlayerCard({ card, onAvatar }) {
  const avatar = <TileAvatar id={card.avatar} size={108} />
  return (
    <>
      <section className="text-center pt-3">
        {onAvatar ? <button onClick={onAvatar} aria-label="Ganti tile" className="active:translate-y-0.5">{avatar}</button> : avatar}
        <h2 className="mt-5 text-4xl font-extrabold">{card.nickname}</h2>
        <p className="text-sm text-tile/80">Member sejak {new Date(card.since).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })}, {card.play.sessions} sesi meja</p>
      </section>
      <div className="mt-4 rounded-2xl bg-felt-deep px-4 py-3"><LiveStrip live={card.live} /></div>
      <section className="mt-3 rounded-2xl bg-felt-deep px-4 py-3 flex items-center justify-between gap-3">
        <span className="text-sm font-semibold">5 game terakhir</span><Form list={card.form} />
      </section>
      <section className="mt-5 grid grid-cols-2 gap-4">
        <div className="tile p-4 col-span-2 flex items-end justify-between">
          <div><p className="text-sm font-semibold">Total skor peringkat</p><p className="font-display text-6xl font-extrabold num leading-none mt-1">{(card.life.points > 0 ? '+' : '') + card.life.points.toLocaleString('id-ID')}</p></div>
          <div className="text-right text-sm"><p>Minggu ini <b className="num">{card.week ? `#${card.week.rank}` : '-'}</b></p><p>Musim ini <b className="num">{card.season ? `#${card.season.rank}` : '-'}</b></p></div>
        </div>
        <Stat v={jamMain(card.play.total_min)} t="Total waktu main" sub={`Terlama ${jamMain(card.play.longest_min)}`} />
        <Stat v={card.life.games || 0} t="Game dimainkan" sub={`${card.life.wins} menang dari ${card.life.hands || 0} hand (${card.win_rate}%)`} />
      </section>
      {card.best_hands?.length > 0 && (
        <section className="mt-6">
          <h3 className="text-xl font-bold mb-2">Hand terbaik</h3>
          <ul className="space-y-2">{card.best_hands.map((h, i) => (
            <li key={i} className="rounded-xl bg-felt-deep p-3 flex items-center gap-3"><b className="font-display text-3xl num text-gold">{h.faan}</b><span className="text-sm">{h.lines.join(', ')}</span></li>
          ))}</ul>
        </section>
      )}
      {card.awards.length > 0 && (
        <section className="mt-6">
          <h3 className="text-xl font-bold mb-2">Gelar</h3>
          <ul className="space-y-2">{card.awards.map((a) => (
            <li key={a.season} className="rounded-xl bg-felt-deep p-3"><b className="text-gold">Juara {a.rank}, {a.season}</b><br /><span className="text-sm">{a.prize}</span></li>
          ))}</ul>
        </section>
      )}
    </>
  )
}
const Stat = ({ v, t, sub }) => (
  <div className="rounded-2xl bg-felt-deep p-4"><b className="font-display num text-2xl block whitespace-nowrap">{v}</b><span className="text-sm">{t}</span><span className="block text-xs text-tile/75">{sub}</span></div>
)
