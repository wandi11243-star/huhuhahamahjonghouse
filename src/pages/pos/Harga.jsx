import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { post, rupiah, durasi } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Err, Field, MoneyInput, Ok, Panel, Title, useAct } from './kit.jsx'

const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const toTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const fromTime = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0) }

// Satu bagian harga: disunting lokal, disimpan sendiri-sendiri.
function useSection(data, key, reload) {
  const [rows, setRows] = useState(null)
  const [err, act] = useAct()
  const [ok, setOk] = useState('')
  useEffect(() => { if (data) setRows(structuredClone(data[key])) }, [data, key])
  const upd = (i, patch) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const save = () => act(async () => { setOk(''); await post('/pos/pricing', { [key]: rows }); setOk('Tersimpan.'); reload() })
  return { rows, setRows, upd, save, err, ok }
}

export default function Harga() {
  const { data, reload } = usePoll('/pos/pricing', 0)
  if (!data) return null
  return (
    <>
      <Title sub="Harga dikunci saat meja dibuka. Perubahan di sini berlaku untuk meja yang dibuka sesudahnya.">Harga & paket</Title>
      <div className="grid xl:grid-cols-2 gap-4 items-start">
        <Types data={data} reload={reload} />
        <Billing data={data} reload={reload} />
        <Packages data={data} reload={reload} />
        <Happy data={data} reload={reload} />
        <Packs data={data} reload={reload} />
        <Holidays data={data} reload={reload} />
        <Discounts data={data} reload={reload} />
      </div>
    </>
  )
}

function Types({ data, reload }) {
  const s = useSection(data, 'types', reload)
  if (!s.rows) return null
  return (
    <Panel title="Jenis meja dan tarif per jam" right={<button className="btn btn-soft py-1.5 text-sm" onClick={() => s.setRows([...s.rows, { name: '', rate_weekday: '', rate_weekend: '', rate_holiday: '', active: 1 }])}><Plus size={14} /> Jenis</button>}>
      <Err>{s.err}</Err><Ok>{s.ok}</Ok>
      <div className="space-y-3">{s.rows.map((t, i) => (
        <div key={i} className={`rounded-xl border-2 border-pos p-3 ${t.active === 0 || t.active === false ? 'opacity-50' : ''}`}>
          <div className="flex gap-2 items-center"><input aria-label="Nama jenis" className="field font-bold" value={t.name} onChange={(e) => s.upd(i, { name: e.target.value })} placeholder="Misalnya VIP" />
            <label className="text-sm flex gap-1.5 whitespace-nowrap"><input type="checkbox" checked={t.active !== 0 && t.active !== false} onChange={(e) => s.upd(i, { active: e.target.checked })} /> Aktif</label></div>
          <div className="grid grid-cols-3 gap-2 mt-2">
            <Field label="Senin-Jumat"><MoneyInput label="Tarif hari kerja" value={t.rate_weekday} onChange={(v) => s.upd(i, { rate_weekday: v })} /></Field>
            <Field label="Sabtu-Minggu"><MoneyInput label="Tarif akhir pekan" value={t.rate_weekend} onChange={(v) => s.upd(i, { rate_weekend: v })} /></Field>
            <Field label="Hari libur"><MoneyInput label="Tarif hari libur" value={t.rate_holiday} onChange={(v) => s.upd(i, { rate_holiday: v })} /></Field>
          </div>
        </div>))}</div>
      <button className="btn btn-main w-full mt-3" onClick={s.save}>Simpan jenis meja</button>
    </Panel>
  )
}

function Billing({ data, reload }) {
  const [f, setF] = useState(data.billing)
  const [err, act] = useAct()
  const [ok, setOk] = useState('')
  const row = (k, label, hint) => <Field label={label} hint={hint}><input className="field num" inputMode="numeric" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, '') })} /></Field>
  return (
    <Panel title="Aturan hitung sewa">
      <Err>{err}</Err><Ok>{ok}</Ok>
      <div className="grid grid-cols-2 gap-3">
        {row('min_rent_min', 'Minimal sewa (menit)', 'Main 20 menit tetap dihitung segini')}
        {row('bill_block', 'Pembulatan (menit)', `Contoh 15: 1j 7m jadi ${durasi(75)}`)}
        {row('grace_min', 'Toleransi lewat waktu (menit)', 'Meja jam tetap, lewat sebentar tidak ditagih')}
        {row('alarm_min', 'Alarm sebelum habis (menit)', 'Kartu meja berubah kuning dan berbunyi')}
        {row('kasir_discount_pct', 'Diskon tanpa supervisor (%)')}
        {row('max_discount_pct', 'Diskon maksimal kasir (%)', 'Di atas ini hanya pemilik')}
      </div>
      <button className="btn btn-main w-full mt-3" onClick={() => act(async () => { setOk(''); await post('/pos/pricing', { billing: f }); setOk('Tersimpan.'); reload() })}>Simpan aturan</button>
    </Panel>
  )
}

function TypeChecks({ types, value, onChange }) {
  return <div className="flex flex-wrap gap-2">{types.map((t) => {
    const on = value.includes(t.id)
    return <button key={t.id} type="button" onClick={() => onChange(on ? value.filter((x) => x !== t.id) : [...value, t.id])} className={`rounded-full px-3 py-1 text-sm font-semibold border-2 ${on ? 'border-felt bg-felt text-tile' : 'border-pos'}`}>{t.name}</button>
  })}</div>
}

function Packages({ data, reload }) {
  const s = useSection(data, 'packages', reload)
  if (!s.rows) return null
  return (
    <Panel title="Paket meja" right={<button className="btn btn-soft py-1.5 text-sm" onClick={() => s.setRows([...s.rows, { name: '', minutes: 180, price_weekday: '', price_weekend: '', price_holiday: '', type_ids: [], active: 1 }])}><Plus size={14} /> Paket</button>}>
      <p className="text-sm text-ink/70 mb-3">Harga tetap untuk durasi tertentu, misalnya 3 jam lebih murah dari hitungan per jam. Kalau lewat, sisanya dihitung per jam.</p>
      <Err>{s.err}</Err><Ok>{s.ok}</Ok>
      <div className="space-y-3">{s.rows.map((p, i) => (
        <div key={i} className={`rounded-xl border-2 border-pos p-3 space-y-2 ${p.active === 0 || p.active === false ? 'opacity-50' : ''}`}>
          <div className="flex gap-2 items-center"><input aria-label="Nama paket" className="field font-bold" value={p.name} onChange={(e) => s.upd(i, { name: e.target.value })} placeholder="Paket 3 jam" />
            <label className="text-sm flex gap-1.5 whitespace-nowrap"><input type="checkbox" checked={p.active !== 0 && p.active !== false} onChange={(e) => s.upd(i, { active: e.target.checked })} /> Aktif</label></div>
          <div className="grid grid-cols-4 gap-2">
            <Field label="Menit"><input className="field num" inputMode="numeric" value={p.minutes} onChange={(e) => s.upd(i, { minutes: e.target.value.replace(/\D/g, '') })} /></Field>
            <Field label="Sen-Jum"><MoneyInput label="Harga hari kerja" value={p.price_weekday} onChange={(v) => s.upd(i, { price_weekday: v })} /></Field>
            <Field label="Sab-Min"><MoneyInput label="Harga akhir pekan" value={p.price_weekend} onChange={(v) => s.upd(i, { price_weekend: v })} /></Field>
            <Field label="Libur"><MoneyInput label="Harga hari libur" value={p.price_holiday} onChange={(v) => s.upd(i, { price_holiday: v })} /></Field>
          </div>
          <Field label="Berlaku untuk meja"><TypeChecks types={data.types} value={p.type_ids} onChange={(v) => s.upd(i, { type_ids: v })} /></Field>
        </div>))}</div>
      <button className="btn btn-main w-full mt-3" onClick={s.save}>Simpan paket</button>
    </Panel>
  )
}

function Happy({ data, reload }) {
  const s = useSection(data, 'happy', reload)
  if (!s.rows) return null
  return (
    <Panel title="Happy hour" right={<button className="btn btn-soft py-1.5 text-sm" onClick={() => s.setRows([...s.rows, { name: 'Happy hour', days: [1, 2, 3, 4, 5], start_min: 780, end_min: 1020, rates: {}, active: 1 }])}><Plus size={14} /> Jadwal</button>}>
      <p className="text-sm text-ink/70 mb-3">Tarif lebih murah di jam sepi. Kalau main melewati batas jam, menit di dalam happy hour pakai tarif murah, sisanya tarif biasa. Tidak berlaku di hari libur.</p>
      <Err>{s.err}</Err><Ok>{s.ok}</Ok>
      <div className="space-y-3">{s.rows.map((h, i) => (
        <div key={i} className={`rounded-xl border-2 border-pos p-3 space-y-2 ${h.active === 0 || h.active === false ? 'opacity-50' : ''}`}>
          <div className="flex gap-2 items-center"><input aria-label="Nama" className="field font-bold" value={h.name} onChange={(e) => s.upd(i, { name: e.target.value })} />
            <label className="text-sm flex gap-1.5 whitespace-nowrap"><input type="checkbox" checked={h.active !== 0 && h.active !== false} onChange={(e) => s.upd(i, { active: e.target.checked })} /> Aktif</label></div>
          <div className="flex flex-wrap gap-1">{DAYS.map((d, k) => { const on = h.days.includes(k); return <button key={k} type="button" onClick={() => s.upd(i, { days: on ? h.days.filter((x) => x !== k) : [...h.days, k] })} className={`size-10 rounded-lg text-sm font-semibold ${on ? 'bg-felt text-tile' : 'bg-pos'}`}>{d}</button> })}</div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Mulai"><input type="time" className="field" value={toTime(h.start_min)} onChange={(e) => s.upd(i, { start_min: fromTime(e.target.value) })} /></Field>
            <Field label="Selesai"><input type="time" className="field" value={toTime(h.end_min)} onChange={(e) => s.upd(i, { end_min: fromTime(e.target.value) })} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2">{data.types.map((t) => <Field key={t.id} label={`Tarif ${t.name} per jam`} hint={`Biasa ${rupiah(t.rate_weekday)}`}><MoneyInput label={`Tarif ${t.name}`} value={h.rates[t.id] || ''} onChange={(v) => s.upd(i, { rates: { ...h.rates, [t.id]: v } })} placeholder="Tidak ikut" /></Field>)}</div>
        </div>))}</div>
      <button className="btn btn-main w-full mt-3" onClick={s.save}>Simpan happy hour</button>
    </Panel>
  )
}

function Packs({ data, reload }) {
  const s = useSection(data, 'packs', reload)
  if (!s.rows) return null
  return (
    <Panel title="Paket jam member (prabayar)" right={<button className="btn btn-soft py-1.5 text-sm" onClick={() => s.setRows([...s.rows, { name: '', minutes: 600, price: '', bonus_points: 0, active: 1 }])}><Plus size={14} /> Paket</button>}>
      <p className="text-sm text-ink/70 mb-3">Member beli jam main di muka, lalu dipakai untuk bayar sewa meja. Dicatat sebagai titipan sampai jamnya dipakai.</p>
      <Err>{s.err}</Err><Ok>{s.ok}</Ok>
      <div className="space-y-2">{s.rows.map((p, i) => (
        <div key={i} className={`grid grid-cols-[1fr_80px_1fr_70px_auto] gap-2 items-end ${p.active === 0 || p.active === false ? 'opacity-50' : ''}`}>
          <Field label="Nama"><input className="field" value={p.name} onChange={(e) => s.upd(i, { name: e.target.value })} /></Field>
          <Field label="Jam"><input className="field num" inputMode="numeric" value={Math.round(p.minutes / 60)} onChange={(e) => s.upd(i, { minutes: (+e.target.value.replace(/\D/g, '') || 0) * 60 })} /></Field>
          <Field label="Harga"><MoneyInput label="Harga" value={p.price} onChange={(v) => s.upd(i, { price: v })} /></Field>
          <Field label="Bonus poin"><input className="field num" inputMode="numeric" value={p.bonus_points} onChange={(e) => s.upd(i, { bonus_points: e.target.value.replace(/\D/g, '') })} /></Field>
          <label className="text-sm flex gap-1 pb-3"><input type="checkbox" checked={p.active !== 0 && p.active !== false} onChange={(e) => s.upd(i, { active: e.target.checked })} /> Aktif</label>
        </div>))}</div>
      <button className="btn btn-main w-full mt-3" onClick={s.save}>Simpan paket jam</button>
    </Panel>
  )
}

function Holidays({ data, reload }) {
  const s = useSection(data, 'holidays', reload)
  if (!s.rows) return null
  return (
    <Panel title="Hari libur" right={<button className="btn btn-soft py-1.5 text-sm" onClick={() => s.setRows([...s.rows, { day: '', name: '' }])}><Plus size={14} /> Tanggal</button>}>
      <p className="text-sm text-ink/70 mb-3">Tanggal merah memakai tarif hari libur.</p>
      <Err>{s.err}</Err><Ok>{s.ok}</Ok>
      <ul className="space-y-2">{s.rows.map((h, i) => (
        <li key={i} className="flex gap-2"><input aria-label="Tanggal" type="date" className="field !w-auto" value={h.day} onChange={(e) => s.upd(i, { day: e.target.value })} />
          <input aria-label="Nama hari libur" className="field" value={h.name} onChange={(e) => s.upd(i, { name: e.target.value })} placeholder="Nama hari libur" />
          <button aria-label="Hapus" className="btn btn-soft !px-3" onClick={() => s.setRows(s.rows.filter((_, j) => j !== i))}><Trash2 size={15} /></button></li>))}</ul>
      <button className="btn btn-main w-full mt-3" onClick={s.save}>Simpan hari libur</button>
    </Panel>
  )
}

function Discounts({ data, reload }) {
  const s = useSection(data, 'discounts', reload)
  if (!s.rows) return null
  return (
    <Panel title="Tombol diskon cepat" right={<button className="btn btn-soft py-1.5 text-sm" onClick={() => s.setRows([...s.rows, { name: '', pct: 10, active: 1 }])}><Plus size={14} /> Diskon</button>}>
      <p className="text-sm text-ink/70 mb-3">Muncul di tagihan supaya kasir tidak mengetik persen sendiri. Batas persetujuan supervisor tetap berlaku.</p>
      <Err>{s.err}</Err><Ok>{s.ok}</Ok>
      <ul className="space-y-2">{s.rows.map((d, i) => (
        <li key={i} className={`flex gap-2 items-center ${d.active === 0 || d.active === false ? 'opacity-50' : ''}`}>
          <input aria-label="Nama diskon" className="field" value={d.name} onChange={(e) => s.upd(i, { name: e.target.value })} placeholder="Misalnya Pelajar" />
          <input aria-label="Persen" className="field num !w-20" inputMode="decimal" value={d.pct} onChange={(e) => s.upd(i, { pct: e.target.value })} /><span>%</span>
          <label className="text-sm flex gap-1"><input type="checkbox" checked={d.active !== 0 && d.active !== false} onChange={(e) => s.upd(i, { active: e.target.checked })} /> Aktif</label></li>))}</ul>
      <button className="btn btn-main w-full mt-3" onClick={s.save}>Simpan diskon</button>
    </Panel>
  )
}
