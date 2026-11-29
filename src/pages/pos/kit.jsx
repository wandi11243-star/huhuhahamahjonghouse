import { useEffect, useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { TileAvatar } from '../player/ui.jsx'

export const Title = ({ children, right, sub }) => (
  <div className="mb-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-extrabold">{children}</h1>{right && <div className="flex flex-wrap gap-2 items-center">{right}</div>}</div>
    {sub && <p className="text-sm mt-1">{sub}</p>}
  </div>
)
export const Panel = ({ title, children, className = '', right }) => (
  <section className={`bg-white rounded-2xl p-4 ${className}`}>
    {title && <div className="flex items-center justify-between gap-2 mb-2"><h2 className="font-bold text-lg">{title}</h2>{right}</div>}
    {children}
  </section>
)
export const Err = ({ children }) => children ? <p role="alert" className="rounded-lg bg-red-dot text-white px-3 py-2 text-sm font-semibold mb-3">{children}</p> : null
export const Ok = ({ children }) => children ? <p role="status" className="rounded-lg bg-bamboo text-white px-3 py-2 text-sm font-semibold mb-3">{children}</p> : null
export const Field = ({ label, children, hint }) => (
  <label className="block text-sm font-semibold space-y-1"><span>{label}</span>{children}{hint && <span className="block font-normal text-xs text-ink/70">{hint}</span>}</label>
)
export const Modal = ({ title, onClose, children, wide }) => (
  <div className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center p-3 print:hidden" role="dialog" aria-modal="true" aria-label={title}>
    <div className={`bg-white rounded-2xl w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[92vh] overflow-y-auto p-5`}>
      <div className="flex justify-between items-center gap-3 mb-3"><h2 className="text-2xl font-bold">{title}</h2><button className="btn btn-soft" onClick={onClose}>Tutup</button></div>
      {children}
    </div>
  </div>
)
export const Row = ({ k, v, strong, muted }) => (
  <div className={`flex justify-between gap-3 py-1 ${strong ? 'font-bold text-lg' : ''} ${muted ? 'text-ink/70 text-sm' : ''}`}><span>{k}</span><span className="num text-right">{v}</span></div>
)
export function Tabs({ value, onChange, items }) {
  return (
    <div className="flex gap-1 overflow-x-auto mb-4 print:hidden" role="tablist">
      {items.map(([k, t]) => <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={`btn whitespace-nowrap ${value === k ? 'btn-main' : 'btn-soft'}`}>{t}</button>)}
    </div>
  )
}
export function MoneyInput({ value, onChange, label, ...rest }) {
  return <input aria-label={label} className="field num" inputMode="numeric" value={value === 0 ? '0' : value ? Number(value).toLocaleString('id-ID') : ''}
    onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} {...rest} />
}
export function useAct() {
  const [err, setErr] = useState('')
  const act = async (fn) => { setErr(''); try { return await fn() } catch (e) { setErr(e.message); return undefined } }
  return [err, act, setErr]
}
export const TierChip = ({ tier }) => {
  if (!tier) return null
  const color = { gold: 'bg-gold text-ink', silver: 'bg-[#D7DEE3] text-ink', member: 'bg-tile-dim text-ink' }[tier.key]
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold ${color}`}>{tier.name}</span>
}

// Grafik batang sederhana dari HTML, tanpa animasi.
export function Bars({ data, format = rupiah, height = 160, label }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  const step = data.length > 16 ? Math.ceil(data.length / 10) : 1
  return (
    <figure aria-label={label}>
      <div className="flex items-end gap-[3px]" style={{ height }}>
        {data.map((d, i) => (
          <div key={i} className="flex-1 min-w-0 flex flex-col justify-end h-full" title={`${d.label}: ${format(d.value)}`}>
            <div className={`rounded-t ${d.value ? 'bg-felt-light' : 'bg-pos'}`} style={{ height: `${Math.max(d.value ? 3 : 1, (d.value / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-[3px] mt-1 text-[10px] text-ink/70">
        {data.map((d, i) => <span key={i} className="flex-1 min-w-0 text-center truncate">{i % step === 0 ? d.label : ''}</span>)}
      </div>
    </figure>
  )
}
export function Meter({ value, max, className = '' }) {
  return <div className={`h-2 rounded-full bg-pos overflow-hidden ${className}`}><div className="h-full bg-bamboo" style={{ width: `${Math.min(100, max ? (value / max) * 100 : 0)}%` }} /></div>
}

export function downloadCsv(name, rows) {
  const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }))
  a.download = name
  a.click()
}

// Rentang tanggal hari usaha. Kasir hanya hari ini.
export const addDay = (key, n) => new Date(Date.parse(key + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
export function presets(today) {
  const m = today.slice(0, 7)
  const firstPrev = addDay(m + '-01', -1).slice(0, 7) + '-01'
  return [
    ['hari', 'Hari ini', today, today], ['kemarin', 'Kemarin', addDay(today, -1), addDay(today, -1)],
    ['7', '7 hari', addDay(today, -6), today], ['bulan', 'Bulan ini', m + '-01', today],
    ['lalu', 'Bulan lalu', firstPrev, addDay(m + '-01', -1)], ['30', '30 hari', addDay(today, -29), today],
  ]
}
export function RangePicker({ today, value, onChange, owner = true }) {
  const list = presets(today)
  const [custom, setCustom] = useState(false)
  if (!owner) return <span className="text-sm font-semibold">Hari ini</span>
  return (
    <div className="flex flex-wrap gap-1 items-center print:hidden">
      {list.map(([k, t, f, to]) => <button key={k} onClick={() => { setCustom(false); onChange([f, to]) }}
        className={`btn py-1.5 text-sm ${!custom && value[0] === f && value[1] === to ? 'btn-main' : 'btn-soft'}`}>{t}</button>)}
      <button onClick={() => setCustom(!custom)} className={`btn py-1.5 text-sm ${custom ? 'btn-main' : 'btn-soft'}`}>Pilih tanggal</button>
      {custom && <>
        <input aria-label="Dari" type="date" className="field !w-auto !py-1.5" value={value[0]} onChange={(e) => onChange([e.target.value, value[1] < e.target.value ? e.target.value : value[1]])} />
        <input aria-label="Sampai" type="date" className="field !w-auto !py-1.5" value={value[1]} onChange={(e) => onChange([value[0] > e.target.value ? e.target.value : value[0], e.target.value])} />
      </>}
    </div>
  )
}

export function MemberLine({ m, right }) {
  return (
    <div className="flex items-center gap-3">
      <TileAvatar id={m.avatar} size={32} />
      <div className="flex-1 min-w-0">
        <p className="font-bold truncate">{m.nickname} <TierChip tier={m.tier} /></p>
        <p className="text-xs text-ink/75 num">{m.member_code}, saldo {rupiah(m.balance)}, {m.points} poin</p>
      </div>
      {right}
    </div>
  )
}

// Cari member: nama, HP, kode kartu, atau tempel gantungan NFC di HP Android.
export function MemberPicker({ onPick, onClose, title = 'Pilih member' }) {
  const [q, setQ] = useState('')
  const [list, setList] = useState([])
  const [err, act] = useAct()
  const [nfc, setNfc] = useState('')
  useEffect(() => {
    const id = setTimeout(() => api(`/pos/members?q=${encodeURIComponent(q)}`).then((r) => setList(r.slice(0, 30))).catch(() => {}), 200)
    return () => clearTimeout(id)
  }, [q])
  async function readTag() {
    setNfc('Tempelkan gantungan ke HP ini.')
    await act(async () => {
      const reader = new window.NDEFReader()
      await reader.scan()
      reader.onreading = async (e) => {
        const rec = e.message.records.find((r) => r.recordType === 'url')
        const url = rec ? new TextDecoder().decode(rec.data) : ''
        const m = await act(() => api(`/pos/members/lookup?code=${encodeURIComponent(url)}`))
        if (m) onPick(m)
      }
    })
  }
  return (
    <Modal title={title} onClose={onClose}>
      <Err>{err}</Err>
      <input autoFocus aria-label="Cari member" className="field" placeholder="Nama, nomor HP, atau kode kartu" value={q} onChange={(e) => setQ(e.target.value)} />
      {'NDEFReader' in window && <button className="btn btn-soft w-full mt-2" onClick={readTag}>Baca gantungan NFC</button>}
      {nfc && <p className="text-sm mt-1">{nfc}</p>}
      <ul className="mt-3 divide-y divide-pos">
        {list.map((m) => <li key={m.id}><button disabled={!!m.blocked} className="w-full text-left py-2.5 disabled:opacity-50" onClick={() => onPick(m)}><MemberLine m={m} /></button></li>)}
        {list.length === 0 && <li className="text-sm py-2">Tidak ada member yang cocok.</li>}
      </ul>
    </Modal>
  )
}

// Struk termal 58 atau 80 mm. Dicetak lewat dialog cetak browser.
export function Receipt({ s, title, meta = [], rows = [], hidden }) {
  const w = +(s?.receipt_width || 58)
  return (
    <div className={`print-area bg-white text-[12px] leading-snug font-mono p-3 ${hidden ? 'hidden print:block' : 'rounded-xl'}`} style={{ width: `${w}mm`, maxWidth: '100%' }}>
      <style>{`@media print { @page { size: ${w}mm auto; margin: 2mm } }`}</style>
      <p className="text-center font-bold text-[14px]">{s?.venue_name || 'Huhu Haha'}</p>
      {s?.venue_address && <p className="text-center">{s.venue_address}</p>}
      <p className="text-center font-bold mt-1">{title}</p>
      {meta.map((m, i) => <p key={i}>{m}</p>)}
      <div className="border-t border-dashed border-ink my-1" />
      {rows.map((r, i) => r === '-'
        ? <div key={i} className="border-t border-dashed border-ink my-1" />
        : <div key={i} className={`flex justify-between gap-2 ${r[2] ? 'font-bold' : ''}`}><span className="min-w-0">{r[0]}</span><span className="num shrink-0">{r[1]}</span></div>)}
      <div className="border-t border-dashed border-ink my-1" />
      {s?.receipt_footer && <p className="text-center">{s.receipt_footer}</p>}
    </div>
  )
}
export const printNow = () => setTimeout(() => window.print(), 50)

// Persetujuan supervisor: coba dulu tanpa PIN. Kalau server minta, munculkan pilihan supervisor dan PIN.
export function useSupervisor() {
  const [ask, setAsk] = useState(null)
  const run = (fn) => new Promise((resolve, reject) => {
    fn(undefined).then(resolve).catch((e) => {
      if (e.status === 403 && /supervisor/i.test(e.message)) setAsk({ fn, resolve, reject, msg: e.message })
      else reject(e)
    })
  })
  const el = ask && <Approve msg={ask.msg} onClose={() => { ask.reject(new Error('Dibatalkan.')); setAsk(null) }}
    onOk={async (approval) => { const r = await ask.fn(approval); ask.resolve(r); setAsk(null) }} />
  return [el, run]
}
function Approve({ msg, onClose, onOk }) {
  const { data } = usePollLite('/pos/staff')
  const sups = (data || []).filter((s) => s.active && (s.role === 'owner' || s.supervisor))
  const [f, setF] = useState({ staff_id: '', pin: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal title="Persetujuan supervisor" onClose={onClose}>
      <p className="text-sm mb-3">{msg}</p>
      <Err>{err}</Err>
      <div className="space-y-3">
        <Field label="Supervisor"><select className="field" value={f.staff_id} onChange={(e) => setF({ ...f, staff_id: e.target.value })}>
          <option value="">Pilih</option>{sups.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="PIN supervisor, diketik sendiri"><input className="field num tracking-widest" type="password" inputMode="numeric" maxLength={6} value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, '') })} /></Field>
        <button disabled={!f.staff_id || f.pin.length !== 6 || busy} className="btn btn-main w-full" onClick={async () => { setErr(''); setBusy(true); try { await onOk({ staff_id: +f.staff_id, pin: f.pin }) } catch (e) { setErr(e.message) } setBusy(false) }}>Setujui</button>
      </div>
    </Modal>
  )
}
function usePollLite(path) {
  const [data, setData] = useState(null)
  useEffect(() => { api(path).then(setData).catch(() => setData([])) }, [path])
  return { data }
}

export const Badge = ({ n, tone = 'red' }) => n ? <span className={`ml-auto min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold grid place-items-center num ${tone === 'red' ? 'bg-red-dot text-white' : 'bg-gold text-ink'}`}>{n}</span> : null
export const Empty = ({ children, action, dark }) => <div className={`rounded-2xl border-2 border-dashed p-6 text-center text-sm ${dark ? 'border-tile/30 text-tile/80' : 'border-[var(--color-line)] text-ink/70'}`}>{children}{action && <div className="mt-3">{action}</div>}</div>
export function Stat({ label, value, sub, tone }) {
  return (
    <div className={`rounded-2xl p-4 ${tone === 'felt' ? 'bg-felt text-tile' : 'bg-white'}`}>
      <p className={`text-sm ${tone === 'felt' ? 'text-tile/80' : 'text-ink/70'}`}>{label}</p>
      <p className="font-display text-3xl font-extrabold num leading-tight mt-0.5">{value}</p>
      {sub && <p className={`text-xs mt-0.5 ${tone === 'felt' ? 'text-tile/75' : 'text-ink/60'}`}>{sub}</p>}
    </div>
  )
}
export const Pill = ({ children, tone = 'soft' }) => {
  const c = { soft: 'bg-pos text-ink', felt: 'bg-felt text-tile', gold: 'bg-gold text-ink', red: 'bg-red-dot text-white', green: 'bg-bamboo text-white', white: 'bg-white text-ink' }[tone]
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${c}`}>{children}</span>
}
