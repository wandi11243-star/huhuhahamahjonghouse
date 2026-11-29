import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CalendarDays, Trophy, Users } from 'lucide-react'
import { post } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Felt, Notice, TileAvatar, Wordmark } from './ui.jsx'

const STATUS = { daftar: ['Pendaftaran dibuka', 'bg-gold text-ink'], main: ['Sedang main', 'bg-red-dot text-white'], selesai: ['Selesai', 'bg-felt-deep text-tile'] }
const when = (ms) => new Date(ms).toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
const fmt = (n) => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')

export function AcaraList() {
  const { data } = usePoll('/public/events', 30000)
  const list = data || []
  return (
    <Felt>
      <Wordmark size="text-2xl" />
      <h1 className="text-4xl font-extrabold mt-4">Acara</h1>
      <p className="text-sm text-tile/80">Turnamen dan main bareng di venue. Hadiah berupa barang atau pengalaman, bukan uang.</p>
      <ul className="mt-5 space-y-3">
        {list.map((e) => {
          const [label, cls] = STATUS[e.status] || STATUS.selesai
          return (
            <li key={e.id}>
              <Link to={`/acara/${e.id}`} className="block tile p-4 text-ink">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="text-xs font-semibold text-felt">{e.kind === 'turnamen' ? 'Turnamen' : 'Main bareng'}</p><h2 className="text-xl font-extrabold leading-tight">{e.name}</h2></div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${cls}`}>{label}</span>
                </div>
                <p className="text-sm mt-2 flex items-center gap-1.5"><CalendarDays size={15} aria-hidden /> {when(e.starts_at)}</p>
                <p className="text-sm flex items-center gap-1.5"><Users size={15} aria-hidden /> {e.players} dari {e.max_players} pemain</p>
                {e.prize && <p className="text-sm flex items-center gap-1.5"><Trophy size={15} aria-hidden /> {e.prize}</p>}
              </Link>
            </li>
          )
        })}
        {data && !list.length && <li className="rounded-2xl bg-felt-deep p-4 text-sm">Belum ada acara. Pantau halaman ini atau tanya kasir.</li>}
      </ul>
    </Felt>
  )
}

export function AcaraDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data: e, reload, error } = usePoll(`/public/events/${id}`, 15000)
  const [err, setErr] = useState('')
  if (error) return <Felt><Notice>{error.message}</Notice></Felt>
  if (!e) return <Felt><Wordmark /></Felt>
  const [label, cls] = STATUS[e.status] || STATUS.selesai
  async function act(path) {
    setErr('')
    if (!e.logged_in) return nav(`/masuk?next=/acara/${id}`)
    try { await post(`/public/events/${id}/${path}`); reload() } catch (x) { setErr(x.message) }
  }
  const full = e.counts.daftar >= e.max_players
  return (
    <Felt>
      <Link to="/acara" className="text-sm underline">Semua acara</Link>
      <section className="tile p-5 mt-3 text-ink">
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${cls}`}>{label}</span>
        <h1 className="text-3xl font-extrabold leading-tight mt-2">{e.name}</h1>
        <p className="text-sm mt-1">{when(e.starts_at)}</p>
        <dl className="grid grid-cols-3 gap-2 mt-4 text-center">
          <div className="rounded-xl bg-pos p-2"><dt className="text-xs">Aturan</dt><dd className="font-bold text-sm">{e.rule}</dd></div>
          <div className="rounded-xl bg-pos p-2"><dt className="text-xs">Ronde</dt><dd className="font-bold num">{e.round_count} × {e.hands_per_round} hand</dd></div>
          <div className="rounded-xl bg-pos p-2"><dt className="text-xs">Pemain</dt><dd className="font-bold num">{e.counts.daftar}/{e.max_players}</dd></div>
        </dl>
        {e.prize && <p className="mt-3 text-sm"><b>Hadiah:</b> {e.prize}</p>}
        {e.note && <p className="mt-1 text-sm">{e.note}</p>}
        {e.status === 'daftar' && e.public_signup ? (
          <div className="mt-4">
            {e.me && e.me !== 'batal'
              ? <><p className="rounded-xl bg-bamboo text-white px-3 py-2 text-sm font-semibold">Kamu sudah terdaftar{e.me === 'hadir' ? ' dan tercatat hadir' : ''}.</p>
                  {e.me === 'daftar' && <button onClick={() => act('cancel')} className="btn btn-soft w-full mt-2">Batal ikut</button>}</>
              : <button disabled={full} onClick={() => act('signup')} className="btn btn-main w-full py-3">{full ? 'Kuota penuh' : e.logged_in ? 'Daftar ikut' : 'Masuk untuk daftar'}</button>}
          </div>
        ) : null}
        {err && <div className="mt-3"><Notice>{err}</Notice></div>}
      </section>

      {e.standing.length > 0 && (
        <section className="mt-6">
          <h2 className="text-xl font-bold mb-2">Klasemen</h2>
          <ol className="space-y-1">{e.standing.map((r) => (
            <li key={r.member_id} className="flex items-center gap-3 rounded-xl bg-felt-deep px-3 py-2">
              <span className={`size-8 rounded-full grid place-items-center text-sm font-bold num ${r.rank === 1 ? 'bg-gold text-ink' : 'bg-felt'}`}>{r.rank}</span>
              <TileAvatar id={r.avatar} size={24} />
              <span className="flex-1 font-semibold truncate">{r.nickname}<span className="block text-xs font-normal text-tile/70">{r.wins} menang{r.best ? `, terbaik ${r.best} poin` : ''}</span></span>
              <b className="num text-lg">{fmt(r.points)}</b>
            </li>))}</ol>
        </section>
      )}

      {e.rounds?.map((r) => (
        <section key={r.no} className="mt-6">
          <h2 className="text-xl font-bold mb-2">Ronde {r.no} {r.status === 'main' && <span className="text-sm font-normal text-gold">sedang main</span>}</h2>
          <div className="grid gap-2">{r.tables.map((t) => (
            <div key={t.id} className="rounded-xl bg-felt-deep p-3">
              <p className="text-sm font-semibold">{t.table_name} <span className="font-normal text-tile/70">{t.hands} hand</span></p>
              <ul className="grid grid-cols-2 gap-x-3 text-sm mt-1">{t.seats.map((s) => <li key={s.seat} className="flex justify-between"><span className="truncate">{s.nickname}</span><b className="num">{fmt(s.points)}</b></li>)}</ul>
            </div>))}</div>
        </section>
      ))}

      {e.status === 'daftar' && e.players.length > 0 && (
        <section className="mt-6">
          <h2 className="text-xl font-bold mb-2">Yang sudah daftar</h2>
          <ul className="flex flex-wrap gap-2">{e.players.filter((p) => p.status !== 'batal').map((p) => <li key={p.member_id} className="flex items-center gap-1.5 rounded-full bg-felt-deep pl-1 pr-3 py-1 text-sm"><TileAvatar id={p.avatar} size={20} />{p.nickname}</li>)}</ul>
        </section>
      )}
      <p className="text-xs text-tile/70 mt-8">Skor hanya untuk peringkat. Tidak ada taruhan atau hadiah uang.</p>
    </Felt>
  )
}
