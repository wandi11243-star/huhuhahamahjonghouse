import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CalendarClock, ChefHat, Hand, LayoutGrid, Map, MoveRight, Plus, Receipt, Sparkles, Users, X } from 'lucide-react'
import { post, rupiah, durasi, jam } from '../../lib/api.js'
import { useNow, usePoll } from '../../lib/hooks.js'
import { Err, Field, MemberLine, MemberPicker, Modal, Pill, Title, useAct } from './kit.jsx'

const MODE = { terbuka: 'Jam terbuka', jam: 'Jam tetap', paket: 'Paket' }
const beep = () => {
  try {
    const a = new (window.AudioContext || window.webkitAudioContext)()
    const o = a.createOscillator(), g = a.createGain()
    o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.value = 0.08
    o.start(); o.stop(a.currentTime + 0.25)
  } catch { /* browser tanpa audio */ }
}

export default function MejaPage() {
  const nav = useNavigate()
  const { data, reload } = usePoll('/pos/tables', 5000)
  const t = useNow(1000)
  const [err, act] = useAct()
  const [moving, setMoving] = useState(null)
  const [starting, setStarting] = useState(null)
  const [extend, setExtend] = useState(null)
  const [type, setType] = useState(0)
  const [view, setView] = useState(() => { try { return localStorage.getItem('hh_meja_view') || 'grid' } catch { return 'grid' } })
  const alarms = useRef(0)
  const nAlarm = data ? data.tables.filter((m) => m.alarm).length + data.calls.length : 0
  useEffect(() => { if (nAlarm > alarms.current) beep(); alarms.current = nAlarm }, [nAlarm])
  useEffect(() => { try { localStorage.setItem('hh_meja_view', view) } catch { /* abaikan */ } }, [view])
  if (!data) return null
  const tables = data.tables.filter((m) => !type || m.type_id === type)
  const running = data.tables.filter((x) => x.session_id).length
  const name = (id) => data.tables.find((x) => x.id === id)?.name
  const card = (m) => <TableCard key={m.id} m={m} t={t} moving={moving} compact={view === 'denah'}
    onOpen={() => nav(`/pos/tagihan/${m.bill_id}`)} onStart={() => setStarting(m)} onExtend={() => setExtend(m)} onMove={() => setMoving(m)}
    onMoveHere={() => act(async () => { await post(`/pos/tables/${moving.id}/move`, { to: m.id }); setMoving(null); reload() })}
    onClean={() => act(async () => { await post(`/pos/tables/${m.id}/clean`); reload() })} />
  return (
    <>
      <Title sub={`${running} dari ${data.tables.length} meja jalan${data.queue ? `, ${data.queue} tamu antre` : ''}.`}
        right={<>
          <button className="btn btn-soft" onClick={() => nav('/pos/reservasi?tab=antrian')}><Users size={16} /> Antrian {data.queue ? `(${data.queue})` : ''}</button>
          <button className="btn btn-main" onClick={() => act(async () => { const r = await post('/pos/bills', { label: 'Bawa pulang' }); nav(`/pos/tagihan/${r.bill_id}`) })}><Receipt size={16} /> Pesanan tanpa meja</button>
        </>}>Meja & kasir</Title>
      {data.day_closed && <p className="mb-4 rounded-xl bg-gold p-3 font-semibold">Hari usaha ini sudah ditutup. Pembayaran baru ditolak sampai pemilik membuka kembali di menu Tutup hari.</p>}
      {!data.shift && <p className="mb-4 rounded-xl bg-tile-dim p-3 text-sm">Shift kamu belum dibuka. <button className="underline font-semibold" onClick={() => nav('/pos/tutup')}>Buka shift</button> supaya uang laci tercatat per kasir.</p>}
      <Err>{err}</Err>

      {data.calls.length > 0 && (
        <section className="mb-4 rounded-2xl bg-red-dot text-white p-3 flex flex-wrap gap-2 items-center" aria-live="polite">
          <Bell size={18} className="motion-safe:animate-bounce" aria-hidden />
          {data.calls.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-2 rounded-full bg-white/15 pl-3 pr-1 py-1 text-sm font-semibold">
              {name(c.table_id)}: {c.kind === 'tagihan' ? 'minta tagihan' : 'panggil staf'}, {Math.max(0, Math.round((t - c.at) / 60000))} menit
              <button className="rounded-full bg-white text-red-dot px-2.5 py-0.5 text-xs font-bold" onClick={() => act(async () => { await post(`/pos/calls/${c.id}/done`); reload() })}>Selesai</button>
            </span>))}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="flex gap-1 rounded-xl bg-white p-1">
          {[[0, 'Semua'], ...data.types.map((x) => [x.id, x.name])].map(([k, l]) => <button key={k} onClick={() => setType(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${type === k ? 'bg-felt text-tile' : ''}`}>{l}</button>)}
        </div>
        <span className="flex-1" />
        <div className="flex gap-1 rounded-xl bg-white p-1" role="group" aria-label="Tampilan">
          <button aria-pressed={view === 'grid'} onClick={() => setView('grid')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold flex items-center gap-1.5 ${view === 'grid' ? 'bg-felt text-tile' : ''}`}><LayoutGrid size={15} /> Kartu</button>
          <button aria-pressed={view === 'denah'} onClick={() => setView('denah')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold flex items-center gap-1.5 ${view === 'denah' ? 'bg-felt text-tile' : ''}`}><Map size={15} /> Denah</button>
        </div>
      </div>
      {moving && <p className="mb-3 rounded-xl bg-felt text-tile p-3 font-semibold flex justify-between">Pilih meja kosong untuk memindahkan {moving.name}.<button className="underline" onClick={() => setMoving(null)}>Batal</button></p>}

      {view === 'grid'
        ? <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">{tables.map(card)}</div>
        : <Denah tables={tables} render={card} />}

      <div className="grid lg:grid-cols-2 gap-4 mt-8">
        {data.unassigned_reservations.length > 0 && (
          <section><h2 className="text-xl font-bold mb-2">Reservasi belum dapat meja</h2>
            <ul className="bg-white rounded-2xl divide-y divide-pos">{data.unassigned_reservations.map((r) => <li key={r.id} className="p-3 flex justify-between"><span>{r.name}, {r.pax} orang{r.dp_status === 'dibayar' ? `, DP ${rupiah(r.dp_amount)}` : ''}</span><span className="num">{jam(r.start_at)}</span></li>)}</ul>
          </section>
        )}
        {data.unpaid.length > 0 && (
          <section>
            <h2 className="text-xl font-bold mb-2">Belum dibayar</h2>
            <ul className="bg-white rounded-2xl divide-y divide-pos">
              {data.unpaid.map((b) => (
                <li key={b.id}><button className="w-full flex justify-between p-3.5 font-semibold" onClick={() => nav(`/pos/tagihan/${b.id}`)}>
                  <span>{b.table_name || b.label || 'Pesanan'}</span><span className="num">{rupiah(b.total)}</span></button></li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {starting && <StartModal m={starting} data={data} t={t} onClose={() => setStarting(null)} onDone={(id) => nav(`/pos/tagihan/${id}`)} />}
      {extend && <ExtendModal m={extend} onClose={() => setExtend(null)} onDone={() => { setExtend(null); reload() }} />}
    </>
  )
}

function TableCard({ m, t, moving, compact, onOpen, onStart, onExtend, onMove, onMoveHere, onClean }) {
  const ch = m.charge
  if (m.session_id) {
    const elapsed = (t - m.started_at) / 60000
    const timed = m.mode !== 'terbuka'
    const left = timed ? m.planned_min - elapsed : null
    const tone = timed && left < 0 ? 'bg-cinnabar text-white shadow-[0_5px_0_var(--color-cinnabar-deep)]' : m.alarm ? 'bg-gold text-ink shadow-[0_5px_0_var(--color-gold-deep)]' : 'bg-table text-tile shadow-[0_5px_0_var(--color-jade-deep)]'
    const total = (ch?.amount || 0) + m.self_amount + m.other_amount + m.partner_amount
    return (
      <div className={`rounded-2xl p-4 flex flex-col ${tone} ${compact ? 'min-h-36' : 'min-h-52'}`}>
        <button onClick={onOpen} className="text-left flex-1">
          <div className="flex justify-between items-start gap-2">
            <div><h2 className="text-2xl font-extrabold leading-none">{m.name}</h2><p className="text-xs opacity-80 mt-1">{m.type_name} · {MODE[m.mode]}{m.mode === 'jam' ? ` ${durasi(m.planned_min)}` : ''}</p></div>
            <div className="flex gap-1">
              {m.calls.length > 0 && <span className="rounded-full bg-white text-red-dot p-1" title="Ada panggilan"><Hand size={14} /></span>}
              {m.pending > 0 && <span className="rounded-full bg-white text-ink px-1.5 text-xs font-bold flex items-center gap-0.5" title="Pesanan dari HP"><ChefHat size={12} />{m.pending}</span>}
            </div>
          </div>
          <p className="font-display text-4xl font-extrabold num mt-2 leading-none">{timed ? (left < 0 ? `+${durasi(-left)}` : durasi(left)) : durasi(elapsed)}</p>
          <p className="text-xs opacity-85">{timed ? (left < 0 ? 'lewat waktu' : `sisa, selesai ${jam(m.started_at + m.planned_min * 60000)}`) : `sejak ${jam(m.started_at)}`}</p>
          {!compact && <>
            {m.game ? <p className="text-sm mt-2 flex items-center gap-1.5"><Users size={14} /> <span className="truncate">{m.game.players || `${m.game.seated} pemain`}</span></p>
              : <p className="text-sm mt-2 opacity-80">{m.member || m.guest_name || m.label || 'Belum ada pemain tercatat'}</p>}
            {m.game && <p className="text-xs opacity-80">{m.game.hands} hand dicatat</p>}
          </>}
          <p className="num font-bold mt-2">{rupiah(total)}{ch?.hh_amount ? <span className="ml-1.5 text-xs font-semibold opacity-80">happy hour</span> : null}</p>
        </button>
        {!compact && <div className="flex gap-3 mt-2 text-xs font-semibold">
          {timed && <button className="underline" onClick={onExtend}>Tambah waktu</button>}
          <button className="underline" onClick={onMove}>Pindah meja</button>
        </div>}
      </div>
    )
  }
  const soon = m.reservation && m.reservation.start_at - t < 3600e3
  return (
    <div className={`tile p-4 flex flex-col ${compact ? 'min-h-36' : 'min-h-52'}`}>
      <div className="flex justify-between items-start"><h2 className="text-2xl font-extrabold leading-none">{m.name}</h2><Pill>{m.type_name}</Pill></div>
      <p className="text-sm flex-1 mt-2">{m.needs_clean ? <span className="font-semibold text-red-dot">Perlu dibersihkan</span> : 'Kosong'}</p>
      {m.reservation && <p className="text-xs rounded-lg bg-gold px-2 py-1 mb-2 flex gap-1 items-center"><CalendarClock size={14} /> {m.reservation.name}, jam {jam(m.reservation.start_at)}</p>}
      {moving
        ? <button className="btn btn-gold w-full" onClick={onMoveHere}><MoveRight size={16} /> Pindah ke sini</button>
        : m.needs_clean
          ? <button className="btn btn-gold w-full" onClick={onClean}><Sparkles size={16} /> Sudah bersih</button>
          : <button className="btn btn-main w-full" onClick={onStart}><Plus size={16} /> {soon ? `Mulai ${m.reservation.name}` : 'Mulai meja'}</button>}
    </div>
  )
}

// Denah: posisi meja diatur pemilik di Pengaturan. Kalau belum diatur, disusun otomatis.
function Denah({ tables, render }) {
  const placed = tables.some((x) => x.pos_x || x.pos_y)
  const pos = (m, i) => placed ? { left: `${(m.pos_x || 0) * 25}%`, top: (m.pos_y || 0) * 170 } : { left: `${(i % 4) * 25}%`, top: Math.floor(i / 4) * 170 }
  const rows = placed ? Math.max(...tables.map((x) => x.pos_y || 0)) + 1 : Math.ceil(tables.length / 4)
  return (
    <div className="rounded-3xl bg-felt-deep/5 border-2 border-dashed border-[var(--color-line)] p-3 overflow-x-auto">
      <div className="relative min-w-[720px]" style={{ height: rows * 170 }}>
        {tables.map((m, i) => <div key={m.id} className="absolute w-1/4 p-1.5" style={pos(m, i)}>{render(m)}</div>)}
      </div>
    </div>
  )
}

function StartModal({ m, data, t, onClose, onDone }) {
  const type = data.types.find((x) => x.id === m.type_id)
  const pkgs = data.packages.filter((p) => !p.type_ids.length || p.type_ids.includes(m.type_id))
  const resv = m.reservation && m.reservation.start_at - t < 3600e3 ? m.reservation : null
  const [f, setF] = useState({ mode: 'terbuka', minutes: 120, package_id: pkgs[0]?.id || '', guest_name: resv?.name || '', member: null })
  const [pick, setPick] = useState(false)
  const [err, act] = useAct()
  const dow = new Date(t + 7 * 3600e3).getUTCDay()
  const rate = dow === 0 || dow === 6 ? type?.rate_weekend : type?.rate_weekday
  const go = () => act(async () => {
    const r = await post(`/pos/tables/${m.id}/start`, { mode: f.mode, minutes: f.minutes, package_id: f.package_id, guest_name: f.guest_name, label: f.guest_name, member_id: f.member?.id, reservation_id: resv?.id })
    onDone(r.bill_id)
  })
  return (
    <Modal title={`Mulai ${m.name}`} onClose={onClose}>
      <Err>{err}</Err>
      <p className="text-sm mb-3">{type?.name}, tarif {rupiah(rate)} per jam hari ini. Minimal {durasi(data.settings.min_rent_min)}, dibulatkan per {data.settings.block} menit. Happy hour dan hari libur dihitung otomatis.</p>
      <div className="grid grid-cols-3 gap-2">
        {[['terbuka', 'Jam terbuka', 'Bayar sesuai lama main'], ['jam', 'Jam tetap', 'Pilih durasi, ada alarm'], ['paket', 'Paket', `${pkgs.length} paket`]].map(([k, l, s]) => (
          <button key={k} disabled={k === 'paket' && !pkgs.length} onClick={() => setF({ ...f, mode: k })} className={`rounded-xl p-3 text-left border-2 disabled:opacity-40 ${f.mode === k ? 'border-felt bg-felt text-tile' : 'border-pos'}`}>
            <b className="block text-sm">{l}</b><span className="text-xs opacity-80">{s}</span></button>))}
      </div>
      {f.mode === 'jam' && <div className="flex flex-wrap gap-2 mt-3">{[60, 90, 120, 180, 240, 300].map((n) => <button key={n} onClick={() => setF({ ...f, minutes: n })} className={`btn py-1.5 ${f.minutes === n ? 'btn-main' : 'btn-soft'}`}>{durasi(n)}</button>)}</div>}
      {f.mode === 'paket' && <div className="space-y-2 mt-3">{pkgs.map((p) => {
        const price = dow === 0 || dow === 6 ? p.price_weekend : p.price_weekday
        return <button key={p.id} onClick={() => setF({ ...f, package_id: p.id })} className={`w-full flex justify-between rounded-xl p-3 border-2 ${f.package_id === p.id ? 'border-felt bg-tile-dim' : 'border-pos'}`}><span className="font-semibold">{p.name}</span><span className="num">{rupiah(price)}</span></button>
      })}</div>}
      <div className="mt-4 space-y-3">
        <Field label="Nama tamu (opsional)"><input className="field" value={f.guest_name} onChange={(e) => setF({ ...f, guest_name: e.target.value })} placeholder="Misalnya Pak Budi" /></Field>
        {f.member
          ? <div className="rounded-xl bg-tile-dim p-3"><MemberLine m={f.member} right={<button aria-label="Lepas member" onClick={() => setF({ ...f, member: null })}><X size={16} /></button>} /></div>
          : <button className="btn btn-soft w-full" onClick={() => setPick(true)}>Pilih member pembayar (opsional)</button>}
        {resv && <p className="text-sm rounded-lg bg-gold px-3 py-2">Untuk reservasi {resv.name}{resv.dp_status === 'dibayar' ? `, DP ${rupiah(resv.dp_amount)} bisa dipakai saat bayar` : ''}.</p>}
        <button className="btn btn-main w-full py-3 text-lg" onClick={go}>Mulai meja</button>
      </div>
      {pick && <MemberPicker onClose={() => setPick(false)} onPick={(x) => { setF({ ...f, member: x }); setPick(false) }} />}
    </Modal>
  )
}

function ExtendModal({ m, onClose, onDone }) {
  const [err, act] = useAct()
  return (
    <Modal title={`Tambah waktu ${m.name}`} onClose={onClose}>
      <Err>{err}</Err>
      <p className="text-sm mb-3">Waktu ditambah dari jam selesai yang direncanakan, dengan tarif jam saat itu.</p>
      <div className="grid grid-cols-3 gap-2">{[30, 60, 90, 120, 180, 240].map((n) =>
        <button key={n} className="btn btn-soft py-3" onClick={() => act(async () => { await post(`/pos/sessions/${m.session_id}/extend`, { minutes: n }); onDone() })}>+{durasi(n)}</button>)}</div>
    </Modal>
  )
}
