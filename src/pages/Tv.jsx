import { fmtPoin, seasonLabel, jam, durasi } from '../lib/api.js'
import { useNow, usePoll } from '../lib/hooks.js'
import { TileAvatar } from './player/ui.jsx'
import { LOGO } from './player/ui.jsx'

function Board({ title, note, rows, signed = true, empty }) {
  return (
    <section className="rounded-[1.1vw] bg-felt-deep p-[1.1vw] flex flex-col min-h-0">
      <h2 className="font-extrabold text-[1.75vw] leading-tight">{title}</h2>
      <p className="text-[.9vw] text-tile/75 mb-[.7vw]">{note}</p>
      {rows.length === 0 && <p className="text-[1.1vw] text-tile/75">{empty}</p>}
      <ol className="flex-1 flex flex-col gap-[.42vw]">
        {rows.map((r) => (
          <li key={r.member_id} className={`flex items-center gap-[.6vw] rounded-[.6vw] px-[.6vw] py-[.42vw] ${r.rank === 1 ? 'bg-tile text-ink' : ''}`}>
            <b className={`num w-[1.7vw] text-[1.25vw] ${r.rank === 1 ? 'text-red-dot' : ''}`}>{r.rank}</b>
            <span className="flex" style={{ zoom: 1 }}><TileAvatar id={r.avatar} size={Math.round(window.innerWidth * .017)} /></span>
            <span className="flex-1 min-w-0 truncate font-semibold text-[1.2vw]">{r.nickname}</span>
            {r.playing && <span className="rounded-full bg-gold text-ink text-[.75vw] font-bold px-[.5vw]">Main</span>}
            <b className="num font-display text-[1.4vw]">{signed ? fmtPoin(r.points) : r.points.toLocaleString('id-ID')}</b>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default function Tv() {
  const { data } = usePoll('/public/tv', 8000)
  const t = useNow(30000)
  if (!data) return <div className="h-full bg-festive" />
  return (
    <div className="h-full min-h-screen bg-festive text-tile p-[2vw] flex flex-col gap-[1.3vw] overflow-hidden">
      <header className="flex items-end justify-between gap-[2vw]">
        <div className="flex items-end gap-[1.6vw]">
          <h1 className="leading-none"><img src={LOGO} alt={data.venue} className="h-[7vw] w-auto drop-shadow-[0_6px_16px_rgba(0,0,0,.4)]" /></h1>
          <p className="flex items-center gap-[.5vw] text-[1.15vw] font-semibold pb-[.3vw]"><span className="size-[.75vw] rounded-full bg-gold motion-safe:animate-pulse" /> Live, {data.live.length} dari {data.tables} meja jalan</p>
        </div>
        <p className="num text-[2vw] font-semibold">{jam(t)}</p>
      </header>
      <div className="grid grid-cols-4 gap-[1vw] flex-1 min-h-0">
        <Board title="Malam ini" note="Sejak buka hari ini" rows={data.malam} empty="Belum ada hand malam ini." />
        <Board title="Top minggu ini" note="Reset setiap Senin" rows={data.minggu} empty="Belum ada skor minggu ini." />
        <Board title="Hand terbesar" note={`Poin kombinasi tertinggi, ${seasonLabel(data.season_key)}`} rows={data.best_hand} signed={false} empty="Belum ada hand musim ini." />
        <Board title="Juara musim" note={seasonLabel(data.season_key)} rows={data.musim} empty="Belum ada skor musim ini." />
      </div>
      <footer className="flex items-center justify-between text-[1.15vw]">
        <p className="font-semibold">Tanpa taruhan. Main buat seru.</p>
        <p className="flex gap-[2vw]">
          {data.next_event && <span><b className="text-gold">Acara:</b> {data.next_event.name}, {new Date(data.next_event.starts_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })}</span>}
          {data.live.map((m) => <span key={m.name}>{m.name}: <span className="num">{m.hands} hand, {durasi((t - m.started_at) / 60000)}</span></span>)}
          {data.champion && <span><b className="text-gold">Juara lalu:</b> {data.champion.nickname}</span>}
        </p>
      </footer>
    </div>
  )
}
