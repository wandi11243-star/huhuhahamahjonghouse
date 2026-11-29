import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, Clock, Dices, Gift, Minus, Plus, Printer, Search, Square, Ticket, UserPlus, X } from 'lucide-react'
import { post, rupiah, durasi, jam, tanggal } from '../../lib/api.js'
import { useNow, usePoll } from '../../lib/hooks.js'
import { OptionSheet, ProductArt } from '../player/Pesan.jsx'
import { Err, Field, MemberLine, MemberPicker, Modal, MoneyInput, Pill, Receipt, Row, Title, printNow, useAct, useSupervisor } from './kit.jsx'

export const METHOD = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer', edc: 'Kartu EDC', deposit: 'Deposit', jam: 'Jam main', dp: 'DP reservasi' }
const MODE = { terbuka: 'Jam terbuka', jam: 'Jam tetap', paket: 'Paket' }
const STATUS = { menunggu: ['Menunggu konfirmasi', 'gold'], baru: ['Baru', 'soft'], proses: ['Dibuat', 'soft'], siap: ['Siap antar', 'green'], diantar: ['Diantar', 'white'], ditolak: ['Ditolak', 'red'] }

export function billRows(b) {
  const rows = []
  if (b.session_id) {
    const lines = b.ended_at ? b.table_lines : b.live?.lines || []
    if (lines.length) for (const l of lines) rows.push([`${l.label}${l.minutes ? ` ${durasi(l.minutes)}` : ''}`, rupiah(l.amount)])
    else rows.push([`Meja ${durasi(b.ended_at ? b.table_minutes : b.live?.minutes || 0)}`, rupiah(b.ended_at ? b.table_amount : b.live?.amount || 0)])
  }
  for (const i of b.items.filter((x) => x.status !== 'menunggu' && x.status !== 'ditolak')) rows.push([`${i.qty}x ${i.name}${i.options ? ` (${i.options})` : ''}`, rupiah(i.price * i.qty)])
  rows.push('-')
  for (const a of b.adjustments) rows.push([a.label, `-${rupiah(a.amount)}`])
  if (b.tax) rows.push(['Pajak', rupiah(b.tax)])
  rows.push(['Total', rupiah(b.ended_at || !b.session_id ? b.total : b.total + (b.live?.amount || 0)), true])
  for (const p of b.payments.filter((x) => !x.voided)) {
    rows.push([`${METHOD[p.method]}${p.method === 'jam' ? ` ${durasi(p.minutes)}` : ''}${p.nickname ? ' ' + p.nickname : ''}`, rupiah(p.method === 'tunai' ? p.cash_received ?? p.amount : p.amount)])
    if (p.method === 'tunai' && p.cash_received > p.amount) rows.push(['Kembali', rupiah(p.cash_received - p.amount)])
  }
  return rows
}
const billMeta = (b) => [`Nota #${b.id}, ${tanggal(b.paid_at || b.opened_at)} ${jam(b.paid_at || b.opened_at)}`, b.table_name || b.label, b.guest_name && b.guest_name !== b.label ? `Tamu ${b.guest_name}` : null,
  b.member ? `Member ${b.member.nickname} (${b.member.member_code})` : null, b.staff_name ? `Kasir ${b.staff_name}` : null].filter(Boolean)

export default function Tagihan({ me }) {
  const { id } = useParams()
  const nav = useNavigate()
  const t = useNow(1000)
  const { data: b, setData, reload } = usePoll(`/pos/bills/${id}`, 5000)
  const { data: menu } = usePoll('/pos/products?full=1', 0)
  const { data: rewards } = usePoll('/pos/rewards', 0)
  const { data: s } = usePoll('/pos/settings', 0)
  const [err, act] = useAct()
  const [sup, withSup] = useSupervisor()
  const [cat, setCat] = useState('Semua')
  const [q, setQ] = useState('')
  const [modal, setModal] = useState(null)
  const [opt, setOpt] = useState(null)
  const owner = me.role === 'owner'
  const money = me.role !== 'floor'
  const products = menu?.products || []
  const cats = useMemo(() => ['Semua', ...new Set(products.map((p) => p.partner_name ? `Tetangga: ${p.partner_name}` : p.category)), 'Lain-lain'], [products])
  const shown = products.filter((p) => (cat === 'Semua' || (p.partner_name ? `Tetangga: ${p.partner_name}` : p.category) === cat) && (!q || p.name.toLowerCase().includes(q.toLowerCase())))
  const call = (path, body) => act(async () => { const d = await post(`/pos/bills/${id}${path}`, body); if (d?.items) setData(d); return d })
  const callSup = (path, body) => act(async () => { const d = await withSup((approval) => post(`/pos/bills/${id}${path}`, { ...body, approval })); if (d?.items) setData(d); return d })
  if (!b || !s) return null
  if (b.status !== 'open') return <Selesai b={b} s={s} me={me} reload={reload} />
  const running = b.session_id && !b.ended_at
  const title = b.table_name || b.label || `Tagihan #${b.id}`
  const shownTotal = running ? b.total + b.live.amount : b.total
  const waiting = b.items.filter((i) => i.status === 'menunggu')
  const elapsed = running ? (t - b.started_at) / 60000 : 0
  const left = running && b.mode !== 'terbuka' ? b.planned_min - elapsed : null
  const add = (p) => p.options?.length ? setOpt(p) : call('/items', { product_id: p.id, qty: 1 })
  return (
    <>
      <Title right={<button className="btn btn-soft" onClick={() => nav('/pos/meja')}>Kembali ke meja</button>}
        sub={<span className="flex flex-wrap gap-1.5 items-center">{b.mode && <Pill tone="felt">{MODE[b.mode]}</Pill>}{b.guest_name && <Pill>{b.guest_name}</Pill>}{b.game && <Link to={`/pos/game/${b.game.id}`}><Pill tone="gold"><Dices size={12} /> Game, {b.game.hands} hand</Pill></Link>}</span>}>{title}</Title>
      <Err>{err}</Err>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_400px] gap-5 items-start">
        <section className="min-w-0">
          <div className="flex flex-wrap gap-2 mb-3">
            <label className="relative flex-1 min-w-48"><Search size={16} className="absolute left-3 top-3.5 text-ink/50" /><input aria-label="Cari menu" className="field !pl-9" placeholder="Cari menu" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          </div>
          <div className="flex gap-1 overflow-x-auto mb-3 pb-1" role="tablist">
            {cats.map((c) => <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap ${cat === c ? 'bg-felt text-tile' : 'bg-white'}`}>{c}</button>)}
          </div>
          {cat === 'Lain-lain' ? <Custom onAdd={(v) => call('/custom', v)} /> : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {shown.map((p) => {
                const out = p.sold_out || (p.stock !== null && p.stock <= 0)
                return (
                  <button key={p.id} disabled={out} onClick={() => add(p)} className="tile-flat text-left p-3 disabled:opacity-50 active:translate-y-0.5 flex gap-3 items-center">
                    <ProductArt p={p} size={44} />
                    <span className="min-w-0">
                      <b className="block leading-tight text-sm">{p.name}</b>
                      <span className="num text-sm">{rupiah(p.price)}</span>
                      {out ? <span className="block text-xs font-bold text-red-dot">Habis</span>
                        : p.stock !== null ? <span className={`block text-xs ${p.stock <= p.low_stock ? 'text-red-dot font-bold' : 'text-ink/60'}`}>Stok {p.stock}</span>
                        : p.options?.length ? <span className="block text-xs text-ink/60">Ada pilihan</span> : null}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </section>
        <aside className="bg-white rounded-2xl p-4 lg:sticky lg:top-20 space-y-3">
          <MemberBox b={b} onPick={() => setModal('member')} onSet={(mid) => call('/member', { member_id: mid })} onReward={() => setModal('reward')} />
          {b.session_id && (
            <div className="border-t border-pos pt-2">
              {running && left !== null && <p className={`rounded-lg px-3 py-1.5 mb-2 text-sm font-semibold flex justify-between ${left < 0 ? 'bg-red-dot text-white' : left <= 10 ? 'bg-gold' : 'bg-pos'}`}>
                <span><Clock size={14} className="inline -mt-0.5" /> {left < 0 ? `Lewat ${durasi(-left)}` : `Sisa ${durasi(left)}`}</span>
                <button className="underline" onClick={() => setModal('extend')}>Tambah waktu</button></p>}
              {(running ? b.live.lines : b.table_lines).map((l, i) => <Row key={i} k={<span className="text-sm">{l.label}{l.minutes ? `, ${durasi(l.minutes)}` : ''}{l.hh && <Pill tone="gold">happy hour</Pill>}</span>} v={rupiah(l.amount)} />)}
              {!(running ? b.live.lines : b.table_lines).length && <Row k="Meja" v={rupiah(0)} />}
              <p className="text-xs text-ink/60">Mulai {jam(b.started_at)}{running ? `, ${durasi(elapsed)} berjalan` : `, selesai ${jam(b.ended_at)}`}</p>
            </div>
          )}
          {waiting.length > 0 && (
            <div className="rounded-xl bg-gold/30 p-3">
              <p className="text-sm font-bold">Pesanan dari HP tamu</p>
              <ul className="text-sm my-1">{waiting.map((i) => <li key={i.id}>{i.qty}x {i.name}{i.options ? ` (${i.options})` : ''}{i.note ? `, ${i.note}` : ''}</li>)}</ul>
              <div className="flex gap-2">
                <button className="btn btn-main flex-1 py-1.5" onClick={() => act(async () => { await post('/pos/orders/confirm', { ids: waiting.map((i) => i.id), accept: true }); reload() })}><Check size={15} /> Terima</button>
                <button className="btn btn-soft py-1.5" onClick={() => act(async () => { await post('/pos/orders/confirm', { ids: waiting.map((i) => i.id), accept: false, reason: 'Ditolak kasir' }); reload() })}>Tolak</button>
              </div>
            </div>
          )}
          <ul className="border-t border-pos pt-1">
            {!b.items.some((i) => i.status !== 'menunggu' && i.status !== 'ditolak') && <li className="text-sm py-2 text-ink/60">Belum ada pesanan. Pilih dari menu.</li>}
            {b.items.filter((i) => i.status !== 'menunggu' && i.status !== 'ditolak').map((i) => (
              <li key={i.id} className="flex items-center gap-2 py-1.5">
                <span className="flex-1 min-w-0 text-sm"><b>{i.name}</b>
                  {(i.options || i.note) && <span className="block text-xs text-ink/70">{[i.options, i.note].filter(Boolean).join(', ')}</span>}
                  <span className="flex items-center gap-1.5 text-xs num">{rupiah(i.price)} {i.product_id && <Pill tone={STATUS[i.status]?.[1]}>{STATUS[i.status]?.[0]}</Pill>}{i.source === 'tamu' && <Pill>dari HP</Pill>}</span></span>
                <button aria-label={`Kurangi ${i.name}`} className="btn btn-soft !p-1.5" onClick={() => call(`/items/${i.id}/qty`, { delta: -1 })}><Minus size={15} /></button>
                <b className="num w-6 text-center">{i.qty}</b>
                <button aria-label={`Tambah ${i.name}`} className="btn btn-soft !p-1.5" onClick={() => call(`/items/${i.id}/qty`, { delta: 1 })}><Plus size={15} /></button>
                <span className="num text-sm w-20 text-right">{rupiah(i.price * i.qty)}</span>
              </li>
            ))}
          </ul>
          {b.adjustments.length > 0 && (
            <ul className="border-t border-pos pt-1">
              {b.adjustments.map((a) => (
                <li key={a.id} className="flex items-center gap-2 py-1 text-sm">
                  <span className="flex-1">{a.label}{a.approved_name && a.kind === 'diskon' && <span className="block text-xs text-ink/60">disetujui {a.approved_name}</span>}</span><span className="num text-bamboo font-semibold">-{rupiah(a.amount)}</span>
                  {a.kind !== 'tier' && <button aria-label={`Hapus ${a.label}`} className="p-1 text-red-dot" onClick={() => callSup(`/adjustments/${a.id}/remove`)}><X size={15} /></button>}
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-pos pt-2">
            {b.tax > 0 && <Row k="Pajak" v={rupiah(b.tax)} />}
            <Row k={running ? 'Total sementara' : 'Total'} v={rupiah(shownTotal)} strong />
            {b.member && b.points_estimate > 0 && !running && <p className="text-xs">{b.member.nickname} mendapat sekitar {b.points_estimate} poin belanja.</p>}
          </div>
          <div className="space-y-2">
            {running
              ? <button className="btn btn-red w-full py-3" onClick={async () => { await act(() => post(`/pos/sessions/${b.session_id}/stop`)); reload() }}><Square size={17} /> Selesai main, hentikan waktu</button>
              : money ? <button disabled={!!waiting.length} className="btn btn-main w-full py-3 text-lg" onClick={() => setModal('pay')}>Bayar {rupiah(b.total)}</button>
              : <p className="text-sm rounded-lg bg-pos p-2">Pembayaran oleh kasir.</p>}
            <div className="grid grid-cols-3 gap-2">
              <button className="btn btn-soft px-2" onClick={printNow}><Printer size={16} /> Cetak</button>
              <button className="btn btn-soft px-2" onClick={() => setModal('voucher')}><Ticket size={16} /> Voucher</button>
              {money ? <button className="btn btn-soft px-2" onClick={() => setModal('discount')}>Diskon</button> : <span />}
            </div>
            {money && <button className="text-sm underline w-full" onClick={() => setModal('void')}>Batalkan tagihan</button>}
          </div>
        </aside>
      </div>
      <Receipt hidden s={s} title="TAGIHAN, BELUM LUNAS" meta={billMeta(b)} rows={billRows(b)} />
      {opt && <OptionSheet p={opt} onClose={() => setOpt(null)} onAdd={(x) => call('/items', { product_id: x.product.id, qty: x.qty, options: x.options, note: x.note })} />}
      {modal === 'member' && <MemberPicker onClose={() => setModal(null)} onPick={async (m) => { setModal(null); await call('/member', { member_id: m.id }) }} />}
      {modal === 'reward' && <Rewards b={b} rewards={(rewards || []).filter((r) => r.kind !== 'jam')} onClose={() => setModal(null)} onPick={async (r) => { setModal(null); await call('/reward', { reward_id: r.id }) }} />}
      {modal === 'voucher' && <VoucherModal b={b} onClose={() => setModal(null)} onSave={async (code) => { if (await call('/voucher', { code })) setModal(null) }} />}
      {modal === 'discount' && <Discount s={s} owner={owner} onClose={() => setModal(null)} onSave={async (v) => { setModal(null); await callSup('/discount', v) }} />}
      {modal === 'void' && <Void onClose={() => setModal(null)} onSave={async (reason) => { const r = await callSup('/void', { reason }); if (r) nav('/pos/meja') }} />}
      {modal === 'extend' && <Modal title="Tambah waktu" onClose={() => setModal(null)}>
        <div className="grid grid-cols-3 gap-2">{[30, 60, 90, 120, 180].map((n) => <button key={n} className="btn btn-soft py-3" onClick={async () => { await act(() => post(`/pos/sessions/${b.session_id}/extend`, { minutes: n })); setModal(null); reload() }}>+{durasi(n)}</button>)}</div>
      </Modal>}
      {modal === 'pay' && <Bayar b={b} s={s} onClose={() => setModal(null)} onDone={(d) => { setModal(null); setData(d) }} />}
      {sup}
    </>
  )
}

function MemberBox({ b, onPick, onSet, onReward }) {
  if (b.member) return (
    <div className="rounded-xl bg-tile-dim p-3">
      <MemberLine m={b.member} right={<button aria-label="Lepas member" className="p-1" onClick={() => onSet(null)}><X size={16} /></button>} />
      <p className="text-xs mt-1 num">Jam main {durasi(b.member.hours)}{b.member.vouchers?.length ? `, ${b.member.vouchers.length} voucher aktif` : ''}</p>
      <button className="btn btn-gold w-full mt-2 py-2" onClick={onReward}><Gift size={16} /> Tukar poin ({b.member.points})</button>
    </div>
  )
  return (
    <div className="space-y-2">
      <button className="btn btn-soft w-full" onClick={onPick}><UserPlus size={16} /> Pilih member</button>
      {b.seated.length > 0 && <div className="flex flex-wrap gap-1.5">
        <span className="text-xs w-full">Pemain di meja ini:</span>
        {b.seated.map((m) => <button key={m.id} className="rounded-full bg-tile-dim px-3 py-1 text-sm font-semibold" onClick={() => onSet(m.id)}>{m.nickname}</button>)}
      </div>}
    </div>
  )
}

function Custom({ onAdd }) {
  const [f, setF] = useState({ name: '', price: '', qty: 1 })
  return (
    <div className="bg-white rounded-2xl p-4 max-w-md space-y-3">
      <p className="text-sm">Untuk item di luar menu, misalnya sewa kartu atau titipan. Masuk pendapatan lain-lain dan tercatat di log.</p>
      <Field label="Nama item"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Harga"><MoneyInput label="Harga" value={f.price} onChange={(v) => setF({ ...f, price: v })} /></Field>
        <Field label="Jumlah"><input className="field num" inputMode="numeric" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value.replace(/\D/g, '') })} /></Field>
      </div>
      <button className="btn btn-main w-full" onClick={async () => { await onAdd({ name: f.name, price: +f.price, qty: +f.qty || 1 }); setF({ name: '', price: '', qty: 1 }) }}>Tambah ke tagihan</button>
    </div>
  )
}

function Rewards({ b, rewards, onPick, onClose }) {
  return (
    <Modal title={`Tukar poin ${b.member.nickname}`} onClose={onClose}>
      <p className="mb-3">Poin tersedia: <b className="num">{b.member.points}</b>. Hadiah jam main ditukar dari halaman member dan masuk ke saldo jam.</p>
      <ul className="space-y-2">{rewards.map((r) => {
        const can = b.member.points >= r.points
        return (
          <li key={r.id}><button disabled={!can} onClick={() => onPick(r)} className="w-full tile-flat p-3 flex justify-between items-center text-left disabled:opacity-50">
            <span><b>{r.name}</b><span className="block text-xs">{r.kind === 'produk' ? `${r.product_name}, ditambahkan gratis` : `Potongan ${rupiah(r.value)}`}</span></span>
            <b className="num">{r.points} poin</b></button></li>
        )
      })}</ul>
    </Modal>
  )
}
function VoucherModal({ b, onSave, onClose }) {
  const [code, setCode] = useState('')
  return (
    <Modal title="Pakai voucher" onClose={onClose}>
      {b.member?.vouchers?.length > 0 && <div className="mb-3"><p className="text-sm font-semibold mb-1">Voucher {b.member.nickname}</p>
        <div className="flex flex-wrap gap-2">{b.member.vouchers.filter((v) => v.kind !== 'jam').map((v) => <button key={v.id} className="btn btn-soft py-1.5 text-sm" onClick={() => onSave(v.code)}>{v.name}</button>)}</div></div>}
      <Field label="Kode voucher"><input className="field num tracking-widest uppercase" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="V..." /></Field>
      <button disabled={code.length < 4} className="btn btn-main w-full mt-3" onClick={() => onSave(code)}>Pakai</button>
    </Modal>
  )
}
function Discount({ s, owner, onSave, onClose }) {
  const { data: pr } = usePoll('/pos/pricing', 0)
  const [mode, setMode] = useState('pct')
  const [v, setV] = useState('')
  const [label, setLabel] = useState('')
  const presets = (pr?.discounts || []).filter((d) => d.active)
  return (
    <Modal title="Diskon tagihan" onClose={onClose}>
      <div className="space-y-3">
        {presets.length > 0 && <div className="flex flex-wrap gap-2">{presets.map((d) => <button key={d.id} className="btn btn-soft py-1.5 text-sm" onClick={() => onSave({ percent: d.pct, label: d.name })}>{d.name} {d.pct}%</button>)}</div>}
        <div className="grid grid-cols-2 gap-2">{[['pct', 'Persen'], ['rp', 'Rupiah']].map(([k, t]) => <button key={k} onClick={() => setMode(k)} className={`btn ${mode === k ? 'btn-main' : 'btn-soft'}`}>{t}</button>)}</div>
        {mode === 'rp' ? <MoneyInput label="Nominal diskon" value={v} onChange={setV} /> : <input aria-label="Persen diskon" className="field num" inputMode="decimal" placeholder="Misalnya 10" value={v} onChange={(e) => setV(e.target.value)} />}
        <input aria-label="Keterangan" className="field" placeholder="Keterangan, misalnya promo pembukaan" value={label} onChange={(e) => setLabel(e.target.value)} />
        <p className="text-xs">Dihitung dari sewa meja dan menu sendiri, tidak termasuk makanan tetangga. Sampai {s.kasir_discount_pct}% kasir bisa langsung. Di atasnya perlu PIN supervisor{owner ? '' : `, maksimal ${s.max_discount_pct}%`}. Isi 0 untuk menghapus.</p>
        <button className="btn btn-main w-full" onClick={() => onSave(mode === 'rp' ? { amount: +v, label } : { percent: +v, label })}>Simpan diskon</button>
      </div>
    </Modal>
  )
}
function Void({ onSave, onClose }) {
  const [r, setR] = useState('')
  return (
    <Modal title="Batalkan tagihan" onClose={onClose}>
      <p className="text-sm mb-2">Perlu persetujuan supervisor. Stok dikembalikan. Kalau sudah lunas, jurnal dibalik, deposit dan jam main dikembalikan, poin belanja ditarik.</p>
      <input aria-label="Alasan" className="field" placeholder="Alasan pembatalan" value={r} onChange={(e) => setR(e.target.value)} />
      <button className="btn btn-red w-full mt-3" onClick={() => onSave(r)}>Batalkan tagihan</button>
    </Modal>
  )
}

// Pembayaran campuran: tunai, QRIS, transfer, EDC, deposit, jam main, DP reservasi. Bisa beberapa member sekaligus.
function Bayar({ b, s, onClose, onDone }) {
  const people = useMemo(() => {
    const map = new Map()
    for (const m of [b.member, ...b.seated].filter(Boolean)) map.set(m.id, m)
    return [...map.values()]
  }, [b])
  const [extra, setExtra] = useState([])
  const members = [...people, ...extra.filter((e) => !people.some((p) => p.id === e.id))]
  const firstDp = b.dp_available?.[0]
  const [lines, setLines] = useState(() => firstDp
    ? [{ method: 'dp', reservation_id: firstDp.id, amount: Math.min(firstDp.dp_amount, b.total) }, ...(b.total > firstDp.dp_amount ? [{ method: 'qris', amount: b.total - firstDp.dp_amount, member_id: '' }] : [])]
    : [{ method: 'qris', amount: b.total, member_id: '', pin: '', cash_received: '' }])
  const [picking, setPicking] = useState(null)
  const [err, act] = useAct()
  const [busy, setBusy] = useState(false)
  const jamValue = (min) => b.table_minutes ? Math.min(b.total, Math.round((b.table_amount * min) / b.table_minutes)) : 0
  const amountOf = (l) => l.method === 'jam' ? jamValue(+l.minutes || 0) : +l.amount || 0
  const paid = lines.reduce((a, l) => a + amountOf(l), 0)
  const remaining = b.total - paid
  const upd = (i, patch) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const needsMember = (m) => m === 'deposit' || m === 'jam'
  const add = (method) => setLines([...lines, {
    method, amount: Math.max(0, remaining), member_id: needsMember(method) && members[0] ? members[0].id : '', pin: '', cash_received: '',
    minutes: method === 'jam' ? Math.min(b.table_minutes, members[0]?.hours || 0) : 0, reservation_id: method === 'dp' ? firstDp?.id : null,
  }])
  const split = () => {
    const each = Math.floor(b.total / people.length)
    setLines(people.map((m, i) => ({ method: m.balance >= each ? 'deposit' : 'qris', amount: i === people.length - 1 ? b.total - each * (people.length - 1) : each, member_id: m.id, pin: '', cash_received: '' })))
  }
  const valid = remaining === 0 && lines.every((l) => amountOf(l) > 0 && (!needsMember(l.method) || (l.member_id && /^\d{6}$/.test(l.pin || ''))) && (l.method !== 'tunai' || !l.cash_received || +l.cash_received >= +l.amount))
  async function submit() {
    setBusy(true)
    const d = await act(() => post(`/pos/bills/${b.id}/pay`, { payments: lines.map((l) => ({ ...l, amount: amountOf(l), member_id: l.member_id || null, cash_received: l.cash_received === '' ? undefined : +l.cash_received })) }))
    setBusy(false)
    if (d) onDone(d)
  }
  const methods = Object.entries(METHOD).filter(([k]) => (k !== 'jam' || b.table_minutes > 0) && (k !== 'dp' || b.dp_available?.length))
  return (
    <Modal title="Bayar" onClose={onClose} wide>
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <p className="font-display text-5xl font-extrabold num">{rupiah(b.total)}</p>
        {people.length > 1 && <button className="btn btn-soft" onClick={split}>Bagi rata {people.length} orang</button>}
      </div>
      <Err>{err}</Err>
      <ul className="mt-3 space-y-3">
        {lines.map((l, i) => {
          const m = members.find((x) => x.id === +l.member_id)
          return (
            <li key={i} className="rounded-xl border-2 border-pos p-3 space-y-2">
              <div className="flex gap-1 items-center flex-wrap">
                {methods.map(([k, t]) => <button key={k} aria-pressed={l.method === k} onClick={() => upd(i, { method: k, member_id: needsMember(k) && !l.member_id && members[0] ? members[0].id : l.member_id, minutes: k === 'jam' ? Math.min(b.table_minutes, (m || members[0])?.hours || 0) : 0, reservation_id: k === 'dp' ? firstDp?.id : null })} className={`btn py-1.5 px-3 text-sm ${l.method === k ? 'btn-main' : 'btn-soft'}`}>{t}</button>)}
                <span className="flex-1" />
                {lines.length > 1 && <button aria-label="Hapus baris" className="p-1 text-red-dot" onClick={() => setLines(lines.filter((_, j) => j !== i))}><X size={17} /></button>}
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                {l.method === 'jam'
                  ? <Field label={`Menit dipakai, sewa meja ${durasi(b.table_minutes)}`} hint={`Senilai ${rupiah(amountOf(l))}`}><input className="field num" inputMode="numeric" value={l.minutes} onChange={(e) => upd(i, { minutes: e.target.value.replace(/\D/g, '') })} /></Field>
                  : l.method === 'dp'
                    ? <Field label="DP reservasi"><select className="field" value={l.reservation_id || ''} onChange={(e) => { const r = b.dp_available.find((x) => x.id === +e.target.value); upd(i, { reservation_id: r.id, amount: Math.min(r.dp_amount, b.total) }) }}>
                        {b.dp_available.map((r) => <option key={r.id} value={r.id}>{r.name}, {rupiah(r.dp_amount)}</option>)}</select></Field>
                    : <Field label="Nominal"><MoneyInput label="Nominal" value={l.amount} onChange={(v) => upd(i, { amount: v })} /></Field>}
                {l.method === 'tunai' && <Field label="Uang diterima" hint={l.cash_received && +l.cash_received >= +l.amount ? `Kembalian ${rupiah(l.cash_received - l.amount)}` : 'Kosongkan kalau uang pas'}>
                  <MoneyInput label="Uang diterima" value={l.cash_received} onChange={(v) => upd(i, { cash_received: v })} /></Field>}
                {!['tunai', 'dp'].includes(l.method) && <Field label={needsMember(l.method) ? 'Saldo milik' : 'Poin untuk member (opsional)'}>
                  <select className="field" value={l.member_id} onChange={(e) => e.target.value === 'cari' ? setPicking(i) : upd(i, { member_id: e.target.value })}>
                    {!needsMember(l.method) && <option value="">Tanpa member</option>}
                    {needsMember(l.method) && !l.member_id && <option value="">Pilih member</option>}
                    {members.map((x) => <option key={x.id} value={x.id}>{x.nickname}, {l.method === 'jam' ? `jam ${durasi(x.hours)}` : `saldo ${rupiah(x.balance)}`}</option>)}
                    <option value="cari">Cari member lain</option>
                  </select></Field>}
              </div>
              {needsMember(l.method) && m && <Field label={`PIN ${m.nickname}, diketik sendiri oleh member`}
                hint={l.method === 'deposit' ? (m.balance < +l.amount ? `Saldo kurang. Saldo ${rupiah(m.balance)}.` : `Sisa saldo ${rupiah(m.balance - l.amount)}`) : (m.hours < +l.minutes ? `Jam main kurang. Sisa ${durasi(m.hours)}.` : `Sisa jam ${durasi(m.hours - l.minutes)}`)}>
                <input className="field num tracking-widest" type="password" inputMode="numeric" maxLength={6} value={l.pin || ''} onChange={(e) => upd(i, { pin: e.target.value.replace(/\D/g, '') })} /></Field>}
              {l.method === 'qris' && (s.qris_image ? <img src={s.qris_image} alt="Kode QRIS" className="max-h-48 rounded-lg" /> : <p className="text-xs">Pakai standee QRIS di kasir.</p>)}
              {l.method === 'edc' && <p className="text-xs">Potongan bank {s.edc_fee_pct}% dicatat otomatis sebagai biaya.</p>}
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap gap-2 mt-3">
        <span className="text-sm font-semibold self-center">Tambah cara bayar:</span>
        {methods.map(([k, t]) => <button key={k} className="btn btn-soft py-1.5 px-3 text-sm" onClick={() => add(k)}><Plus size={14} /> {t}</button>)}
      </div>
      <p className={`mt-3 font-bold num ${remaining ? 'text-red-dot' : 'text-bamboo'}`}>{remaining > 0 ? `Kurang ${rupiah(remaining)}` : remaining < 0 ? `Lebih ${rupiah(-remaining)}` : 'Pas'}</p>
      {lines.some((l) => ['qris', 'transfer'].includes(l.method)) && <p className="text-sm rounded-lg bg-gold p-3 font-semibold mt-2">Cek notifikasi resmi di aplikasi bank sebelum menyelesaikan. Jangan terima foto layar dari tamu.</p>}
      <button disabled={!valid || busy} className="btn btn-main w-full py-3.5 text-lg mt-3" onClick={submit}>Selesaikan pembayaran</button>
      {picking !== null && <MemberPicker onClose={() => setPicking(null)} onPick={(m) => { setExtra([...extra, m]); upd(picking, { member_id: m.id }); setPicking(null) }} />}
    </Modal>
  )
}

function Selesai({ b, s, me, reload }) {
  const nav = useNavigate()
  const [voiding, setVoiding] = useState(false)
  const [err, act] = useAct()
  const [sup, withSup] = useSupervisor()
  return (
    <>
      <Title right={<div className="flex gap-2 print:hidden">
        <button className="btn btn-soft" onClick={printNow}><Printer size={17} /> Cetak struk</button>
        <button className="btn btn-main" onClick={() => nav('/pos/meja')}>Kembali ke meja</button></div>}>
        {b.status === 'paid' ? 'Lunas' : 'Dibatalkan'}
      </Title>
      <Err>{err}</Err>
      {b.status === 'void' && <p className="mb-3 rounded-lg bg-tile-dim p-3 text-sm">Alasan: {b.void_reason}</p>}
      <div className="flex flex-wrap gap-6 items-start">
        <Receipt s={s} title={b.status === 'paid' ? 'STRUK' : 'DIBATALKAN'} meta={billMeta(b)} rows={billRows(b)} />
        {b.member && b.status === 'paid' && <div className="bg-white rounded-2xl p-4 text-sm max-w-xs"><MemberLine m={b.member} /><p className="mt-2">Saldo, jam main, dan poin di atas sudah termasuk transaksi ini.</p></div>}
      </div>
      {me.role !== 'floor' && b.status === 'paid' && <button className="mt-6 underline text-sm print:hidden" onClick={() => setVoiding(true)}>Batalkan tagihan lunas ini</button>}
      {voiding && <Void onClose={() => setVoiding(false)} onSave={async (reason) => { if (await act(() => withSup((approval) => post(`/pos/bills/${b.id}/void`, { reason, approval })))) { setVoiding(false); reload() } }} />}
      {sup}
    </>
  )
}
