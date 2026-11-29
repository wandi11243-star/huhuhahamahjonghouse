import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarPlus, Check, ExternalLink, Shuffle, UserPlus } from 'lucide-react'
import { RULESETS } from '../../../shared/mahjong.js'
import { post } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { TileAvatar } from '../player/ui.jsx'
import { Empty, Err, Field, MemberPicker, Modal, Panel, Pill, Title, useAct } from './kit.jsx'

const STATUS = { draf: ['Draf', 'soft'], daftar: ['Pendaftaran', 'gold'], main: ['Berjalan', 'red'], selesai: ['Selesai', 'soft'] }
const when = (ms) => new Date(ms).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
const fmt = (n) => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
const pub = (id) => location.href.includes('#') ? `#/acara/${id}` : `/acara/${id}`

export default function AcaraAdmin({ me }) {
  const { id } = useParams()
  return id ? <Detail id={id} me={me} /> : <List me={me} />
}

function List({ me }) {
  const { data, reload } = usePoll('/pos/events', 20000)
  const [edit, setEdit] = useState(null)
  const owner = me.role === 'owner'
  return (
    <>
      <Title sub="Turnamen dengan undian meja per ronde, atau main bareng komunitas. Hadiah hanya barang atau pengalaman, bukan uang."
        right={owner && <button className="btn btn-main" onClick={() => setEdit(blank())}><CalendarPlus size={16} /> Acara baru</button>}>Acara</Title>
      {data && !data.length && <Empty action={owner && <button className="btn btn-main" onClick={() => setEdit(blank())}>Buat acara pertama</button>}>Belum ada acara. Turnamen bulanan biasanya jadi alasan member datang lagi.</Empty>}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{data?.map((e) => (
        <Link key={e.id} to={`/pos/acara/${e.id}`} className="bg-white rounded-2xl p-4 block hover:shadow-[0_3px_0_var(--color-line)]">
          <div className="flex justify-between gap-2"><span className="text-xs font-semibold text-felt">{e.kind === 'turnamen' ? 'Turnamen' : 'Main bareng'}</span><Pill tone={STATUS[e.status][1]}>{STATUS[e.status][0]}</Pill></div>
          <h2 className="text-xl font-extrabold leading-tight mt-1">{e.name}</h2>
          <p className="text-sm text-ink/70">{when(e.starts_at)}</p>
          <p className="text-sm mt-2"><b className="num">{e.players}</b>/{e.max_players} pemain, ronde {e.rounds_done}/{e.rounds}</p>
        </Link>))}</div>
      {edit && <EditModal e={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload() }} />}
    </>
  )
}
const blank = () => {
  const d = new Date(Date.now() + 7 * 864e5 + 7 * 3600e3).toISOString()
  return { kind: 'turnamen', name: '', date: d.slice(0, 10), time: '19:00', ruleset: 'orama108', rounds: 3, hands_per_round: 8, max_players: 16, table_ids: [], prize: '', public_signup: true, note: '' }
}

function EditModal({ e, onClose, onDone }) {
  const [f, setF] = useState(e)
  const { data: tb } = usePoll('/pos/tables', 0)
  const [err, act] = useAct()
  const tog = (id) => setF({ ...f, table_ids: f.table_ids.includes(id) ? f.table_ids.filter((x) => x !== id) : [...f.table_ids, id] })
  return (
    <Modal title={f.id ? 'Ubah acara' : 'Acara baru'} onClose={onClose} wide>
      <Err>{err}</Err>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">{[['turnamen', 'Turnamen', 'Undian meja, klasemen'], ['komunitas', 'Main bareng', 'Santai, tetap tercatat']].map(([k, l, s]) =>
          <button key={k} onClick={() => setF({ ...f, kind: k })} className={`rounded-xl p-3 text-left border-2 ${f.kind === k ? 'border-felt bg-felt text-tile' : 'border-pos'}`}><b className="block">{l}</b><span className="text-xs opacity-80">{s}</span></button>)}</div>
        <Field label="Nama acara"><input className="field" value={f.name} onChange={(x) => setF({ ...f, name: x.target.value })} placeholder="Misalnya Huhu Haha Cup Desember" /></Field>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Field label="Tanggal"><input type="date" className="field" value={f.date} onChange={(x) => setF({ ...f, date: x.target.value })} /></Field>
          <Field label="Jam"><input type="time" className="field" value={f.time} onChange={(x) => setF({ ...f, time: x.target.value })} /></Field>
          <Field label="Ronde"><input className="field num" inputMode="numeric" value={f.rounds} onChange={(x) => setF({ ...f, rounds: x.target.value })} /></Field>
          <Field label="Hand per ronde"><input className="field num" inputMode="numeric" value={f.hands_per_round} onChange={(x) => setF({ ...f, hands_per_round: x.target.value })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Aturan"><select className="field" value={f.ruleset} onChange={(x) => setF({ ...f, ruleset: x.target.value })}>{Object.values(RULESETS).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></Field>
          <Field label="Kuota pemain" hint="Kelipatan 4 supaya semua meja penuh"><input className="field num" inputMode="numeric" value={f.max_players} onChange={(x) => setF({ ...f, max_players: x.target.value })} /></Field>
        </div>
        <Field label="Meja yang dipakai"><div className="flex flex-wrap gap-2">{tb?.tables.map((t) => <button key={t.id} type="button" onClick={() => tog(t.id)} className={`rounded-full px-3 py-1.5 text-sm font-semibold border-2 ${f.table_ids.includes(t.id) ? 'border-felt bg-felt text-tile' : 'border-pos'}`}>{t.name}</button>)}</div></Field>
        <Field label="Hadiah" hint="Trofi, medali, kaus, atau pengalaman. Uang, voucher, dan saldo ditolak sistem."><input className="field" value={f.prize} onChange={(x) => setF({ ...f, prize: x.target.value })} placeholder="Trofi dan kaus juara" /></Field>
        <Field label="Catatan untuk peserta"><input className="field" value={f.note} onChange={(x) => setF({ ...f, note: x.target.value })} /></Field>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={f.public_signup} onChange={(x) => setF({ ...f, public_signup: x.target.checked })} /> Member bisa daftar sendiri dari HP</label>
        <button className="btn btn-main w-full" onClick={() => act(async () => { await post('/pos/events', { ...f, rounds: +f.rounds, hands_per_round: +f.hands_per_round, max_players: +f.max_players }); onDone() })}>Simpan acara</button>
      </div>
    </Modal>
  )
}

function Detail({ id, me }) {
  const nav = useNavigate()
  const { data: e, setData, reload } = usePoll(`/pos/events/${id}`, 10000)
  const [err, act] = useAct()
  const [pick, setPick] = useState(false)
  const [edit, setEdit] = useState(null)
  const owner = me.role === 'owner'
  if (!e) return null
  const set = (d) => d?.players ? setData(d) : reload()
  const status = (s) => act(async () => set(await post(`/pos/events/${e.id}/status`, { status: s })))
  const player = (mid, st) => act(async () => set(await post(`/pos/events/${e.id}/players`, { member_id: mid, status: st })))
  const live = e.rounds.find((r) => r.status === 'main')
  const done = e.rounds.length
  const toDate = (ms) => new Date(ms + 7 * 3600e3).toISOString()
  return (
    <>
      <Title right={<>
        <button className="btn btn-soft" onClick={() => nav('/pos/acara')}><ArrowLeft size={16} /> Semua acara</button>
        <a className="btn btn-soft" href={pub(e.id)} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Halaman publik</a>
        {owner && e.status !== 'selesai' && <button className="btn btn-soft" onClick={() => setEdit({ ...e, rounds: e.round_count, date: toDate(e.starts_at).slice(0, 10), time: toDate(e.starts_at).slice(11, 16), public_signup: !!e.public_signup })}>Ubah</button>}
      </>} sub={<span className="flex flex-wrap gap-1.5 items-center"><Pill tone={STATUS[e.status][1]}>{STATUS[e.status][0]}</Pill><span>{when(e.starts_at)}, {e.rule}, {e.round_count} ronde × {e.hands_per_round} hand{e.prize ? `, hadiah ${e.prize}` : ''}</span></span>}>{e.name}</Title>
      <Err>{err}</Err>
      {owner && (
        <section className="mb-4 bg-white rounded-2xl p-4 flex flex-wrap gap-2 items-center">
          {e.status === 'draf' && <button className="btn btn-main" onClick={() => status('daftar')}>Buka pendaftaran</button>}
          {(e.status === 'daftar' || e.status === 'main') && !live && done < e.round_count && <button className="btn btn-main" onClick={() => act(async () => set(await post(`/pos/events/${e.id}/round`)))}><Shuffle size={16} /> Undi meja ronde {done + 1}</button>}
          {live && <button className="btn btn-gold" onClick={() => act(async () => set(await post(`/pos/events/${e.id}/round/finish`)))}><Check size={16} /> Selesaikan ronde {live.no}</button>}
          {e.status !== 'selesai' && done > 0 && !live && <button className="btn btn-soft" onClick={() => status('selesai')}>Tutup acara</button>}
          <span className="text-sm text-ink/70 ml-auto">{e.counts.hadir} hadir dari {e.counts.daftar} terdaftar. Undian butuh pemain hadir kelipatan 4 dan {Math.max(1, Math.ceil(e.counts.hadir / 4))} meja.</span>
        </section>
      )}
      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
        <div className="space-y-4">
          {e.standing.length > 0 && (
            <Panel title="Klasemen">
              <ol className="divide-y divide-pos">{e.standing.map((r) => (
                <li key={r.member_id} className="flex items-center gap-3 py-2"><b className={`size-8 rounded-full grid place-items-center num ${r.rank === 1 ? 'bg-gold' : 'bg-pos'}`}>{r.rank}</b><TileAvatar id={r.avatar} size={24} />
                  <span className="flex-1">{r.nickname}<span className="block text-xs text-ink/60">{r.games} game, {r.wins} menang{r.best ? `, terbaik ${r.best}` : ''}</span></span><b className="num text-lg">{fmt(r.points)}</b></li>))}</ol>
            </Panel>
          )}
          {e.rounds.map((r) => (
            <Panel key={r.no} title={`Ronde ${r.no}`} right={<Pill tone={r.status === 'main' ? 'red' : 'soft'}>{r.status === 'main' ? 'Berjalan' : 'Selesai'}</Pill>}>
              <div className="grid sm:grid-cols-2 gap-2">{r.tables.map((t) => (
                <Link key={t.id} to={`/pos/game/${t.id}`} className="rounded-xl bg-pos p-3 block">
                  <p className="font-bold">{t.table_name} <span className="font-normal text-xs text-ink/60">{t.hands}/{e.hands_per_round} hand</span></p>
                  <ul className="text-sm">{t.seats.map((s) => <li key={s.seat} className="flex justify-between"><span>{s.nickname}</span><b className="num">{fmt(s.points)}</b></li>)}</ul>
                </Link>))}</div>
            </Panel>
          ))}
          {!e.rounds.length && <Empty>Belum ada ronde. Tandai pemain yang hadir, lalu undi meja.</Empty>}
        </div>
        <aside className="bg-white rounded-2xl p-4 lg:sticky lg:top-20">
          <div className="flex justify-between items-center mb-2"><h2 className="font-bold text-lg">Pemain</h2><button className="btn btn-soft py-1.5 text-sm" onClick={() => setPick(true)}><UserPlus size={15} /> Tambah</button></div>
          <ul className="divide-y divide-pos max-h-[60vh] overflow-y-auto">{e.players.map((p) => (
            <li key={p.member_id} className={`py-2 flex items-center gap-2 ${p.status === 'batal' ? 'opacity-45' : ''}`}>
              <TileAvatar id={p.avatar} size={22} /><span className="flex-1 text-sm truncate">{p.nickname}{p.phone && <span className="block text-xs text-ink/60 num">{p.phone}</span>}</span>
              {p.status === 'daftar' && <button className="btn btn-main py-1 px-2.5 text-xs" onClick={() => player(p.member_id, 'hadir')}>Hadir</button>}
              {p.status === 'hadir' && <Pill tone="green">hadir</Pill>}
              {p.status !== 'batal' ? <button className="text-xs underline" onClick={() => player(p.member_id, 'batal')}>Batal</button> : <button className="text-xs underline" onClick={() => player(p.member_id, 'daftar')}>Daftarkan</button>}
            </li>))}</ul>
          {!e.players.length && <p className="text-sm text-ink/60">Belum ada pendaftar.</p>}
        </aside>
      </div>
      {pick && <MemberPicker onClose={() => setPick(false)} onPick={(m) => { setPick(false); player(m.id, 'hadir') }} />}
      {edit && <EditModal e={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload() }} />}
    </>
  )
}
