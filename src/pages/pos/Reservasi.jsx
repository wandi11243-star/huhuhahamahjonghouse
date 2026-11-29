import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarPlus, MessageCircle, UserPlus, Wallet } from 'lucide-react'
import { post, jam, rupiah } from '../../lib/api.js'
import { useNow, usePoll } from '../../lib/hooks.js'
import { Empty, Err, Field, MemberPicker, Modal, MoneyInput, Pill, Tabs, Title, addDay, useAct, useSupervisor } from './kit.jsx'

const STATUS = { aktif: ['Menunggu', 'gold'], datang: ['Sudah datang', 'green'], batal: ['Batal', 'soft'], tidak_datang: ['Tidak datang', 'red'] }
const DP = { dibayar: 'DP dibayar', dipakai: 'DP terpakai', hangus: 'DP hangus', dikembalikan: 'DP dikembalikan' }
const wa = (p) => p ? p.replace(/^0/, '62') : ''

export default function Reservasi({ me }) {
  const [sp, setSp] = useSearchParams()
  const tab = sp.get('tab') || 'reservasi'
  return (
    <>
      <Title>Reservasi & antrian</Title>
      <Tabs value={tab} onChange={(k) => setSp({ tab: k })} items={[['reservasi', 'Reservasi'], ['antrian', 'Antrian datang langsung']]} />
      {tab === 'reservasi' ? <Booking me={me} /> : <Antrian />}
    </>
  )
}

function Booking({ me }) {
  const [day, setDay] = useState(me.today)
  const [days, setDays] = useState(1)
  const { data, reload } = usePoll(`/pos/reservations?day=${day}&days=${days}`, 30000)
  const { data: s } = usePoll('/pos/settings', 0)
  const { data: tables } = usePoll('/pos/tables', 0)
  const [edit, setEdit] = useState(null)
  const [dp, setDp] = useState(null)
  const [pick, setPick] = useState(false)
  const [err, act] = useAct()
  const money = me.role !== 'floor'
  const blank = { name: '', phone: '', date: day, time: '19:00', duration_min: 180, pax: 4, table_id: '', note: '', member_id: null }
  const save = () => act(async () => { await post('/pos/reservations', edit); setEdit(null); reload() })
  const setStatus = (r, status) => act(async () => { await post(`/pos/reservations/${r.id}/status`, { status }); reload() })
  const toDate = (ms) => new Date(ms + 7 * 3600e3).toISOString()
  const byDay = {}
  for (const r of data || []) (byDay[toDate(r.start_at).slice(0, 10)] ||= []).push(r)
  return (
    <>
      <Err>{err}</Err>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {[0, 1, 2].map((n) => { const d = addDay(me.today, n); return <button key={n} onClick={() => { setDay(d); setDays(1) }} className={`btn py-1.5 text-sm ${day === d && days === 1 ? 'btn-main' : 'btn-soft'}`}>{['Hari ini', 'Besok', 'Lusa'][n]}</button> })}
        <button onClick={() => { setDay(me.today); setDays(7) }} className={`btn py-1.5 text-sm ${days === 7 ? 'btn-main' : 'btn-soft'}`}>7 hari</button>
        <input aria-label="Tanggal" type="date" className="field !w-auto !py-1.5" value={day} onChange={(e) => { setDay(e.target.value); setDays(1) }} />
        <span className="flex-1" />
        <button className="btn btn-main" onClick={() => setEdit(blank)}><CalendarPlus size={17} /> Reservasi baru</button>
      </div>
      {Object.entries(byDay).map(([d, list]) => (
        <section key={d} className="mb-5">
          {days > 1 && <h2 className="font-bold mb-2">{new Date(d + 'T00:00:00Z').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}</h2>}
          <div className="space-y-2">{list.map((r) => (
            <div key={r.id} className={`bg-white rounded-2xl p-3 flex flex-wrap items-center gap-3 ${r.status === 'batal' ? 'opacity-55' : ''}`}>
              <div className="font-display text-2xl font-extrabold num w-20">{jam(r.start_at)}</div>
              <div className="flex-1 min-w-48">
                <p className="font-bold">{r.name}{r.nickname ? ` (${r.nickname})` : ''}, {r.pax} orang</p>
                <p className="text-sm text-ink/70">{r.table_name || 'Meja belum ditentukan'}, {Math.round(r.duration_min / 60 * 10) / 10} jam{r.note ? `. ${r.note}` : ''}</p>
                <div className="flex gap-1.5 mt-1"><Pill tone={STATUS[r.status][1]}>{STATUS[r.status][0]}</Pill>{r.dp_status !== 'tidak' && <Pill tone={r.dp_status === 'dibayar' ? 'felt' : 'soft'}>{DP[r.dp_status]} {rupiah(r.dp_amount)}</Pill>}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                {r.phone && <a className="btn btn-soft py-1.5" target="_blank" rel="noreferrer" href={`https://wa.me/${wa(r.phone)}?text=${encodeURIComponent(`Halo ${r.name}, mengingatkan reservasi meja mahjong di ${s?.venue_name || 'Huhu Haha'} jam ${jam(r.start_at)} untuk ${r.pax} orang.${r.dp_status === 'tidak' && s?.reserve_dp ? ` Mohon DP ${rupiah(s.reserve_dp)} untuk mengunci meja.` : ''} Sampai ketemu.`)}`}><MessageCircle size={16} /> WA</a>}
                {money && r.status === 'aktif' && r.dp_status === 'tidak' && <button className="btn btn-soft py-1.5" onClick={() => setDp({ r, mode: 'bayar', amount: s?.reserve_dp || 50000, method: 'qris' })}><Wallet size={16} /> Catat DP</button>}
                {money && r.dp_status === 'dibayar' && r.status !== 'datang' && <button className="btn btn-soft py-1.5" onClick={() => setDp({ r, mode: 'akhir', method: 'tunai' })}>Urus DP</button>}
                {r.status === 'aktif' && <><button className="btn btn-soft py-1.5" onClick={() => setEdit({ ...r, date: toDate(r.start_at).slice(0, 10), time: toDate(r.start_at).slice(11, 16), table_id: r.table_id || '' })}>Ubah</button>
                  <button className="btn btn-soft py-1.5" onClick={() => setStatus(r, 'tidak_datang')}>Tidak datang</button>
                  <button className="btn btn-soft py-1.5" onClick={() => setStatus(r, 'batal')}>Batal</button></>}
                {(r.status === 'batal' || r.status === 'tidak_datang') && <button className="btn btn-soft py-1.5" onClick={() => setStatus(r, 'aktif')}>Aktifkan lagi</button>}
              </div>
            </div>))}</div>
        </section>
      ))}
      {data && !data.length && <Empty action={<button className="btn btn-main" onClick={() => setEdit(blank)}>Buat reservasi</button>}>Belum ada reservasi di tanggal ini.</Empty>}
      <p className="text-xs mt-4 text-ink/70">Meja yang direservasi muncul di halaman Meja satu jam sebelumnya. Tekan Mulai di meja itu saat tamu datang, statusnya otomatis jadi Sudah datang dan DP bisa dipakai saat bayar.</p>

      {edit && <Modal title={edit.id ? 'Ubah reservasi' : 'Reservasi baru'} onClose={() => setEdit(null)}>
        <Err>{err}</Err>
        <div className="space-y-3">
          <button className="btn btn-soft w-full" onClick={() => setPick(true)}><UserPlus size={16} /> {edit.member_id ? 'Ganti member' : 'Ambil dari data member'}</button>
          <Field label="Nama pemesan"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Nomor WhatsApp"><input className="field num" inputMode="tel" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tanggal"><input type="date" className="field" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></Field>
            <Field label="Jam"><input type="time" className="field" value={edit.time} onChange={(e) => setEdit({ ...edit, time: e.target.value })} /></Field>
            <Field label="Lama (menit)"><input className="field num" inputMode="numeric" value={edit.duration_min} onChange={(e) => setEdit({ ...edit, duration_min: e.target.value })} /></Field>
            <Field label="Jumlah orang"><input className="field num" inputMode="numeric" value={edit.pax} onChange={(e) => setEdit({ ...edit, pax: e.target.value })} /></Field>
          </div>
          <Field label="Meja"><select className="field" value={edit.table_id} onChange={(e) => setEdit({ ...edit, table_id: e.target.value })}>
            <option value="">Tentukan nanti</option>{tables?.tables.map((t) => <option key={t.id} value={t.id}>{t.name}, {t.type_name}</option>)}</select></Field>
          <Field label="Catatan"><input className="field" value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></Field>
          <button className="btn btn-main w-full" onClick={save}>Simpan reservasi</button>
        </div>
      </Modal>}
      {dp && <DpModal dp={dp} onClose={() => setDp(null)} onDone={() => { setDp(null); reload() }} />}
      {pick && <MemberPicker onClose={() => setPick(false)} onPick={(m) => { setEdit({ ...edit, member_id: m.id, name: m.name || m.nickname, phone: m.phone || edit.phone }); setPick(false) }} />}
    </>
  )
}

function DpModal({ dp, onClose, onDone }) {
  const [f, setF] = useState(dp)
  const [err, act] = useAct()
  const [sup, withSup] = useSupervisor()
  const r = dp.r
  return (
    <Modal title={dp.mode === 'bayar' ? `DP ${r.name}` : `DP ${r.name}, ${rupiah(r.dp_amount)}`} onClose={onClose}>
      <Err>{err}</Err>
      {dp.mode === 'bayar' ? (
        <div className="space-y-3">
          <Field label="Nominal DP"><MoneyInput label="Nominal DP" value={f.amount} onChange={(v) => setF({ ...f, amount: v })} /></Field>
          <div className="grid grid-cols-3 gap-2">{['tunai', 'qris', 'transfer'].map((m) => <button key={m} onClick={() => setF({ ...f, method: m })} className={`btn ${f.method === m ? 'btn-main' : 'btn-soft'}`}>{m === 'qris' ? 'QRIS' : m[0].toUpperCase() + m.slice(1)}</button>)}</div>
          <p className="text-xs">DP dicatat sebagai titipan tamu, bukan omzet, sampai dipakai bayar atau hangus.</p>
          <button className="btn btn-main w-full" onClick={() => act(async () => { await post(`/pos/reservations/${r.id}/dp`, { amount: +f.amount, method: f.method }); onDone() })}>Catat DP</button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm">Tamu tidak datang: DP hangus dan masuk pendapatan lain-lain. Batal dengan alasan wajar: kembalikan DP.</p>
          <button className="btn btn-red w-full" onClick={() => act(async () => { await withSup((approval) => post(`/pos/reservations/${r.id}/dp`, { action: 'hangus', approval })); onDone() })}>DP hangus</button>
          <div className="grid grid-cols-2 gap-2">{[['tunai', 'Kembalikan tunai'], ['bank', 'Kembalikan transfer']].map(([m, l]) =>
            <button key={m} className="btn btn-soft" onClick={() => act(async () => { await withSup((approval) => post(`/pos/reservations/${r.id}/dp`, { action: 'kembalikan', method: m, approval })); onDone() })}>{l}</button>)}</div>
        </div>
      )}
      {sup}
    </Modal>
  )
}

function Antrian() {
  const nav = useNavigate()
  const { data, reload } = usePoll('/pos/queue', 8000)
  const { data: tb } = usePoll('/pos/tables', 15000)
  const t = useNow(30000)
  const [f, setF] = useState({ name: '', phone: '', pax: 4, type_id: '' })
  const [err, act] = useAct()
  if (!data) return null
  const waiting = data.rows.filter((r) => ['menunggu', 'dipanggil'].includes(r.status))
  const done = data.rows.filter((r) => !['menunggu', 'dipanggil'].includes(r.status))
  const set = (r, status, table_id) => act(async () => { await post(`/pos/queue/${r.id}/status`, { status, table_id }); reload() })
  const seat = (r, tid) => act(async () => {
    const x = await post(`/pos/tables/${tid}/start`, { guest_name: r.name, label: r.name })
    await post(`/pos/queue/${r.id}/status`, { status: 'duduk', table_id: tid })
    nav(`/pos/tagihan/${x.bill_id}`)
  })
  const free = (tb?.tables || []).filter((x) => !x.session_id && !x.needs_clean)
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
      <section>
        <Err>{err}</Err>
        <p className="mb-3 text-sm rounded-xl bg-white p-3">{data.free ? <b>{data.free} meja kosong sekarang.</b> : <>Semua meja terpakai. Perkiraan meja berikutnya kosong <b>{data.next_free ? jam(data.next_free) : '-'}</b>{data.ends.length > 1 ? `, lalu ${data.ends.slice(1, 4).map(jam).join(', ')}` : ''}.</>}</p>
        {!waiting.length && <Empty>Tidak ada tamu yang antre.</Empty>}
        <ol className="space-y-2">{waiting.map((r, i) => (
          <li key={r.id} className={`rounded-2xl p-3 flex flex-wrap items-center gap-3 ${r.status === 'dipanggil' ? 'bg-gold' : 'bg-white'}`}>
            <span className="size-10 rounded-full bg-felt text-tile grid place-items-center font-display text-xl font-extrabold">{i + 1}</span>
            <div className="flex-1 min-w-40"><p className="font-bold">{r.name}, {r.pax} orang</p><p className="text-sm text-ink/70">{r.type_name || 'Meja apa saja'}, antre {Math.round((t - r.created_at) / 60000)} menit{r.status === 'dipanggil' ? ', sudah dipanggil' : ''}</p></div>
            <div className="flex flex-wrap gap-2">
              {r.phone && <a className="btn btn-soft py-1.5" target="_blank" rel="noreferrer" href={`https://wa.me/${wa(r.phone)}?text=${encodeURIComponent(`Halo ${r.name}, meja mahjong untuk ${r.pax} orang sudah siap. Silakan ke kasir.`)}`}><MessageCircle size={15} /> Panggil lewat WA</a>}
              {r.status === 'menunggu' && <button className="btn btn-soft py-1.5" onClick={() => set(r, 'dipanggil')}>Tandai dipanggil</button>}
              {free.length > 0 && <select aria-label="Dudukkan di meja" className="field !w-auto !py-1.5" value="" onChange={(e) => seat(r, +e.target.value)}>
                <option value="">Dudukkan di...</option>{free.filter((x) => !r.type_id || x.type_id === r.type_id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
              <button className="btn btn-soft py-1.5" onClick={() => set(r, 'batal')}>Batal</button>
            </div>
          </li>))}</ol>
        {done.length > 0 && <details className="mt-4"><summary className="text-sm font-semibold cursor-pointer">Selesai hari ini ({done.length})</summary>
          <ul className="text-sm mt-2">{done.map((r) => <li key={r.id} className="py-1">{r.name}, {r.pax} orang: {r.status === 'duduk' ? `duduk di ${r.table_name || 'meja'}` : 'batal'}</li>)}</ul></details>}
      </section>
      <aside className="bg-white rounded-2xl p-4 space-y-3">
        <h2 className="text-lg font-bold">Tambah ke antrian</h2>
        <Field label="Nama"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Nomor WhatsApp (opsional)"><input className="field num" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Orang"><input className="field num" inputMode="numeric" value={f.pax} onChange={(e) => setF({ ...f, pax: e.target.value })} /></Field>
          <Field label="Jenis meja"><select className="field" value={f.type_id} onChange={(e) => setF({ ...f, type_id: e.target.value })}><option value="">Apa saja</option>{(tb?.types || []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        </div>
        <button className="btn btn-main w-full" onClick={() => act(async () => { await post('/pos/queue', f); setF({ name: '', phone: '', pax: 4, type_id: '' }); reload() })}>Masukkan antrian</button>
      </aside>
    </div>
  )
}
