import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogOut, Nfc } from 'lucide-react'
import { post, fmtPoin, tanggal } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { AVATARS, Felt, PlayerCard, TileAvatar, Wordmark } from './ui.jsx'

export default function Beranda() {
  const nav = useNavigate()
  const { data: me, error, reload } = usePoll('/member/me', 15000)
  const [picking, setPicking] = useState(false)
  useEffect(() => { if (error?.status === 401) nav('/masuk', { replace: true }) }, [error, nav])
  if (!me) return <Felt nav={false}><Wordmark /></Felt>
  return (
    <Felt>
      <header className="flex items-center justify-between">
        <Wordmark size="text-2xl" />
        <button aria-label="Keluar" className="p-2 text-tile/80" onClick={async () => { await post('/member/logout'); nav('/masuk') }}><LogOut size={20} /></button>
      </header>
      <PlayerCard card={me} onAvatar={() => setPicking(!picking)} />
      {picking && (
        <div className="mt-4 rounded-2xl bg-felt-deep p-3">
          <p className="text-sm font-semibold mb-3">Pilih tile kamu</p>
          <div className="flex flex-wrap gap-3">{AVATARS.map((a) => (
            <button key={a} aria-label={`Tile ${a}`} onClick={async () => { await post('/member/avatar', { avatar: a }); setPicking(false); reload() }}><TileAvatar id={a} size={46} /></button>
          ))}</div>
        </div>
      )}
      {me.active_table
        ? <Link to="/main" className="tile tile-press mt-6 flex items-center gap-3 p-4 font-bold text-lg"><Nfc /> Kembali ke meja</Link>
        : <div className="mt-6 rounded-2xl border-2 border-dashed border-tile/40 p-4 flex gap-3 items-center"><Nfc className="shrink-0" />
            <p className="text-sm">Di meja, tempel HP ke stiker NFC atau scan QR untuk mulai mencatat skor.</p></div>}
      <section className="mt-7">
        <h3 className="text-xl font-bold mb-2">Game terakhir</h3>
        {me.history.length === 0
          ? <p className="text-tile/80 text-sm">Belum ada game. Skor kamu muncul di sini setelah hand pertama dicatat.</p>
          : <ul className="divide-y divide-tile/15">{me.history.slice(0, 8).map((h) => (
              <li key={h.id} className="flex justify-between py-2.5">
                <span className="text-sm">{h.table_name || 'Acara'}, {h.hands} hand, {h.wins} menang<br /><span className="text-tile/70">{tanggal(h.started_at)}</span></span>
                <b className={`num text-lg ${h.points > 0 ? 'text-gold' : 'text-tile/80'}`}>{fmtPoin(h.points)}</b>
              </li>
            ))}</ul>}
      </section>
      <Link to="/acara" className="mt-6 flex items-center justify-between rounded-2xl bg-felt-deep p-4 font-semibold">Acara dan turnamen <span aria-hidden>›</span></Link>
    </Felt>
  )
}
