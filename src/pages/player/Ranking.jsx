import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Trophy } from 'lucide-react'
import { seasonLabel } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Felt, TileAvatar, Wordmark } from './ui.jsx'

const fmt = (n) => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
const PERIODS = [['malam', 'Malam ini'], ['minggu', 'Minggu ini'], ['bulan', 'Bulan ini'], ['musim', 'Musim']]

function Rows({ rows, me, dark }) {
  if (!rows.length) return <p className={`text-sm py-3 ${dark ? 'text-tile/75' : 'text-ink/70'}`}>Belum ada skor di periode ini.</p>
  return (
    <ol className="space-y-1">
      {rows.map((r) => (
        <li key={r.member_id} className={`flex items-center gap-3 rounded-xl px-2 py-2 ${r.member_id === me ? (dark ? 'bg-gold/20' : 'bg-gold/30') : ''}`}>
          <span className={`size-8 shrink-0 rounded-full grid place-items-center text-sm font-bold num ${r.rank === 1 ? 'bg-gold text-ink' : dark ? 'bg-felt-deep' : 'bg-pos'}`}>{r.rank}</span>
          <TileAvatar id={r.avatar} size={26} />
          <Link to={`/p/${encodeURIComponent(r.nickname)}`} className="flex-1 min-w-0">
            <b className="block truncate">{r.nickname}{r.playing ? <span className="ml-1.5 inline-block size-2 rounded-full bg-gold align-middle" title="Sedang main" /> : null}</b>
            <span className={`text-xs ${dark ? 'text-tile/70' : 'text-ink/60'}`}>{r.games} game, {r.wins} menang{r.best ? `, terbaik ${r.best} poin` : ''}</span>
          </Link>
          <b className="num text-lg">{fmt(r.points)}</b>
        </li>
      ))}
    </ol>
  )
}

// Papan kecil untuk halaman meja di layar lebar.
export function MiniBoard() {
  const [period, setPeriod] = useState('malam')
  const { data } = usePoll(`/public/leaderboard?period=${period}`, 15000)
  return (
    <section className="tile p-4 text-ink">
      <div className="flex items-center justify-between gap-2"><h2 className="text-xl font-extrabold flex items-center gap-2"><Trophy size={20} /> Peringkat</h2><span className="text-xs text-ink/60">{data?.rule}</span></div>
      <div className="grid grid-cols-2 gap-1 rounded-full bg-pos p-1 my-3">
        {[['malam', 'Malam ini'], ['bulan', 'Bulan ini']].map(([k, l]) => <button key={k} onClick={() => setPeriod(k)} className={`rounded-full py-1.5 text-sm font-semibold ${period === k ? 'bg-felt text-tile' : ''}`}>{l}</button>)}
      </div>
      {data && <Rows rows={data.rows.slice(0, 10)} />}
      <Link to="/ranking" className="block text-center text-sm font-semibold mt-2 underline">Lihat semua</Link>
    </section>
  )
}

export default function Ranking() {
  const [period, setPeriod] = useState('minggu')
  const { data } = usePoll(`/public/leaderboard?period=${period}`, 20000)
  const { data: me } = usePoll('/member/me', 0)
  return (
    <Felt>
      <Wordmark size="text-2xl" />
      <h1 className="text-4xl font-extrabold mt-4">Peringkat</h1>
      <p className="text-sm text-tile/80">{data?.rule}. Skor hanya bertambah, tanpa taruhan.</p>
      <div className="flex gap-1 mt-4 overflow-x-auto" role="tablist">
        {PERIODS.map(([k, l]) => <button key={k} role="tab" aria-selected={period === k} onClick={() => setPeriod(k)} className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap ${period === k ? 'bg-gold text-ink' : 'bg-felt-deep'}`}>{l}</button>)}
      </div>
      {period === 'musim' && data?.key && (
        <section className="tile p-4 mt-4 text-ink">
          <p className="text-sm font-semibold">Musim {seasonLabel(data.key)}</p>
          <p className="text-sm">Juara musim butuh minimal {data.min_games} game. Hadiah: {data.prizes?.filter(Boolean).join(', ')}.</p>
          {data.awards?.length > 0 && <ul className="mt-2 text-sm">{data.awards.map((a) => <li key={a.rank}><b>Juara {a.rank}</b> {a.nickname}, {a.prize}</li>)}</ul>}
        </section>
      )}
      <div className="mt-4">{data && <Rows rows={data.rows} me={me?.id} dark />}</div>
    </Felt>
  )
}
