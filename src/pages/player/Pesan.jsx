import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, BellRing, Citrus, Coffee, Cookie, CupSoda, GlassWater, Leaf, Minus, Plus, Search, Soup, UtensilsCrossed } from 'lucide-react'
import { post, rupiah, jam, durasi } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Sheet } from '../../components/HandSheet.jsx'
import { Notice, Wordmark } from './ui.jsx'

const ICON = { kopi: Coffee, teh: Leaf, jahe: Leaf, rempah: Leaf, jamu: Leaf, jeruk: Citrus, air: GlassWater, camilan: Cookie, bakso: Soup, nasi: UtensilsCrossed, kebab: UtensilsCrossed, sate: UtensilsCrossed }
const TONE = { Hangat: 'bg-[#7A3E1D]', Dingin: 'bg-blue-dot', Camilan: 'bg-[#9A6B12]' }
const STATUS = { menunggu: 'Menunggu konfirmasi', baru: 'Diterima', proses: 'Sedang dibuat', siap: 'Siap diantar', diantar: 'Sudah diantar' }

export function ProductArt({ p, size = 88 }) {
  const Icon = ICON[p.icon] || (p.partner_id ? UtensilsCrossed : CupSoda)
  if (p.photo) return <img src={p.photo} alt="" className="rounded-2xl object-cover" style={{ width: size, height: size }} />
  return <span className={`rounded-2xl grid place-items-center text-tile ${TONE[p.category] || 'bg-felt-light'}`} style={{ width: size, height: size }} aria-hidden><Icon size={size * 0.42} strokeWidth={1.6} /></span>
}

export function OptionSheet({ p, onClose, onAdd }) {
  const [chosen, setChosen] = useState({})
  const [qty, setQty] = useState(1)
  const [note, setNote] = useState('')
  const extra = p.options.reduce((a, g) => a + [].concat(chosen[g.name] || []).reduce((x, n) => x + (g.choices.find((ch) => ch.name === n)?.price || 0), 0), 0)
  const ready = p.options.every((g) => !g.required || [].concat(chosen[g.name] || []).length)
  const pick = (g, n) => {
    if (g.multi) { const cur = [].concat(chosen[g.name] || []); setChosen({ ...chosen, [g.name]: cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n] }) }
    else setChosen({ ...chosen, [g.name]: [n] })
  }
  return (
    <Sheet title={p.name} sub={p.description} onClose={onClose}
      footer={<button disabled={!ready} onClick={() => { onAdd({ product: p, options: chosen, qty, note, price: p.price + extra }); onClose() }} className="btn btn-main w-full py-3.5 text-lg">Tambah {qty} · {rupiah((p.price + extra) * qty)}</button>}>
      {p.options.map((g) => (
        <fieldset key={g.name} className="mb-4">
          <legend className="font-bold mb-2">{g.name} {g.required ? <span className="text-xs font-normal text-ink/60">wajib pilih</span> : <span className="text-xs font-normal text-ink/60">boleh lebih dari satu</span>}</legend>
          <div className="flex flex-wrap gap-2">{g.choices.map((ch) => {
            const on = [].concat(chosen[g.name] || []).includes(ch.name)
            return <button key={ch.name} onClick={() => pick(g, ch.name)} className={`rounded-full border-2 px-4 py-2 font-semibold ${on ? 'border-felt bg-felt text-tile' : 'border-pos'}`}>{ch.name}{ch.price ? ` +${rupiah(ch.price)}` : ''}</button>
          })}</div>
        </fieldset>
      ))}
      <label className="block mb-4"><span className="font-bold">Catatan</span><input className="field mt-1" placeholder="Misalnya tanpa es batu" value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} /></label>
      <div className="flex items-center justify-center gap-4">
        <button onClick={() => setQty(Math.max(1, qty - 1))} className="size-11 rounded-full bg-pos grid place-items-center" aria-label="Kurangi"><Minus /></button>
        <b className="text-2xl num w-8 text-center">{qty}</b>
        <button onClick={() => setQty(Math.min(10, qty + 1))} className="size-11 rounded-full bg-pos grid place-items-center" aria-label="Tambah"><Plus /></button>
      </div>
    </Sheet>
  )
}

export default function Pesan() {
  const { code } = useParams()
  const [sp, setSp] = useSearchParams()
  const tab = sp.get('tab') || 'pesan'
  const { data: menu } = usePoll('/play/menu', 0)
  const { data: bill, reload } = usePoll(`/play/bill/${code}`, 8000)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState(null)
  const [cart, setCart] = useState([])
  const [pick, setPick] = useState(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const products = useMemo(() => (menu?.products || []).filter((p) => (!q || p.name.toLowerCase().includes(q.toLowerCase())) && (!cat || p.category === cat)), [menu, q, cat])
  const total = cart.reduce((a, x) => a + x.price * x.qty, 0)
  const send = async () => {
    setErr('')
    try {
      await post('/play/order', { code, items: cart.map((x) => ({ product_id: x.product.id, qty: x.qty, options: x.options, note: x.note })) })
      setCart([]); setMsg('Pesanan terkirim. Staf mengonfirmasi sebentar lagi.'); reload(); setSp({ tab: 'tagihan' })
    } catch (e) { setErr(e.message) }
  }
  const add = (p) => (p.options.length ? setPick(p) : setCart([...cart, { product: p, options: {}, qty: 1, note: '', price: p.price }]))
  return (
    <div className="min-h-full bg-pos">
      <header className="bg-festive text-tile">
        <div className="mx-auto max-w-xl px-4 pt-4 pb-5">
          <div className="flex items-center justify-between"><Wordmark size="text-xl" /></div>
          <Link to={`/m/${code}`} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold"><ArrowLeft size={16} /> Kembali ke meja</Link>
          <h1 className="text-3xl font-extrabold mt-1">{tab === 'tagihan' ? 'Tagihan meja' : 'Pesan makanan dan minuman'}</h1>
          {bill?.running && <div className="mt-3 rounded-2xl bg-felt-deep px-4 py-3 flex items-center justify-between"><span className="text-sm">Perkiraan tagihan sekarang</span><b className="font-display text-2xl num text-gold">{rupiah(bill.estimate)}</b></div>}
        </div>
      </header>
      <div className="mx-auto max-w-xl px-4 -mt-3">
        <div className="grid grid-cols-3 gap-1 rounded-full bg-white p-1 shadow-sm">
          {[['skor', 'Skor'], ['pesan', 'Pesan'], ['tagihan', 'Tagihan']].map(([k, l]) => k === 'skor'
            ? <Link key={k} to={`/m/${code}`} className="rounded-full py-2.5 text-center font-semibold">{l}</Link>
            : <button key={k} onClick={() => setSp({ tab: k })} className={`rounded-full py-2.5 font-semibold ${tab === k ? 'bg-felt text-tile' : ''}`}>{l}</button>)}
        </div>
        <div className="mt-3"><Notice>{err}</Notice>{msg && <p role="status" className="rounded-xl bg-bamboo text-white px-3 py-2 text-sm font-semibold">{msg}</p>}</div>

        {tab === 'pesan' && menu && (
          <div className="pb-32">
            {!menu.guest_order && <p className="rounded-2xl bg-white p-4 mt-3">Pesan dari HP sedang dimatikan. Tekan Panggil staf di halaman meja.</p>}
            <label className="mt-3 flex items-center gap-2 rounded-2xl bg-white px-4 py-3"><Search size={18} aria-hidden /><input className="flex-1 outline-none bg-transparent" placeholder="Cari menu" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari menu" /></label>
            <div className="flex gap-2 overflow-x-auto mt-3 pb-1">
              {[null, ...menu.categories].map((c) => <button key={c || 'semua'} onClick={() => setCat(c)} className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap ${cat === c ? 'bg-ink text-tile' : 'bg-white'}`}>{c || 'Semua'}</button>)}
            </div>
            {(cat ? [cat] : menu.categories).map((c) => {
              const list = products.filter((p) => p.category === c)
              if (!list.length) return null
              return (
                <section key={c} className="mt-5">
                  <h2 className="text-xl font-bold mb-2">{c}{list[0].partner_name ? <span className="text-sm font-normal text-ink/60"> dari {list[0].partner_name}</span> : null}</h2>
                  <ul className="space-y-2">{list.map((p) => (
                    <li key={p.id} className={`rounded-2xl bg-white p-3 flex gap-3 ${p.sold_out ? 'opacity-55' : ''}`}>
                      <div className="flex-1 min-w-0">
                        <b className="block">{p.name}</b>
                        {p.description && <p className="text-sm text-ink/65">{p.description}</p>}
                        <p className="font-bold num mt-2">{rupiah(p.price)}</p>
                      </div>
                      <div className="relative shrink-0">
                        <ProductArt p={p} />
                        {p.sold_out ? <span className="absolute inset-x-0 bottom-1 text-center text-xs font-bold text-tile">Habis</span>
                          : menu.guest_order && <button onClick={() => add(p)} aria-label={`Tambah ${p.name}`} className="absolute -bottom-2 -right-2 size-10 rounded-full bg-ink text-tile grid place-items-center shadow-lg"><Plus size={20} /></button>}
                      </div>
                    </li>
                  ))}</ul>
                </section>
              )
            })}
          </div>
        )}

        {tab === 'tagihan' && (
          <div className="pb-24">
            {!bill?.running ? <p className="rounded-2xl bg-white p-4 mt-3">Meja ini belum dibuka.</p> : (
              <section className="rounded-2xl bg-white p-4 mt-3">
                <h2 className="text-xl font-bold">Sewa meja</h2>
                <p className="text-sm text-ink/60">Mulai {jam(bill.started_at)}, {durasi(bill.table.elapsed)} main</p>
                <ul className="mt-2 text-sm">{bill.table.lines.map((l, i) => <li key={i} className="flex justify-between py-0.5"><span>{l.label}{l.rate ? `, ${durasi(l.minutes)}` : ''}</span><b className="num">{rupiah(l.amount)}</b></li>)}</ul>
                {bill.mode !== 'terbuka' && <p className="text-xs text-ink/60 mt-1">Sisa waktu {durasi(Math.max(0, bill.table.remaining_min))}. Lewat dari itu dihitung tambahan.</p>}
                <h2 className="text-xl font-bold mt-4">Makanan dan minuman</h2>
                <ul className="mt-1 text-sm">{bill.items.map((i, k) => <li key={k} className="flex justify-between gap-2 py-1"><span>{i.qty}× {i.name}{i.options ? `, ${i.options}` : ''}<span className="block text-xs text-ink/55">{STATUS[i.status]}</span></span><b className="num">{rupiah(i.price * i.qty)}</b></li>)}</ul>
                {!bill.items.length && <p className="text-sm text-ink/60">Belum ada pesanan.</p>}
                {bill.discount > 0 && <p className="flex justify-between text-sm mt-2"><span>Diskon</span><b className="num">-{rupiah(bill.discount)}</b></p>}
                <p className="flex justify-between text-xl font-bold border-t-2 border-pos mt-3 pt-3"><span>Perkiraan total</span><span className="num">{rupiah(bill.estimate)}</span></p>
                <p className="text-xs text-ink/60 mt-1">Waktu sewa terus berjalan sampai dibayar. Dihitung {jam(bill.at)}.</p>
                <button onClick={async () => { try { await post('/play/call', { code, kind: 'tagihan' }); setMsg('Kasir sudah diberi tahu. Tagihan segera diantar.') } catch (e) { setErr(e.message) } }} className="btn btn-main w-full py-3.5 mt-4"><BellRing size={18} /> Minta tagihan</button>
              </section>
            )}
          </div>
        )}
      </div>

      {tab === 'pesan' && cart.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 bg-white shadow-[0_-8px_24px_rgba(0,0,0,.12)] p-4" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
          <div className="mx-auto max-w-xl">
            <ul className="text-sm mb-2 max-h-32 overflow-y-auto">{cart.map((x, i) => (
              <li key={i} className="flex justify-between gap-2 py-0.5"><span>{x.qty}× {x.product.name}{Object.values(x.options).flat().length ? `, ${Object.values(x.options).flat().join(', ')}` : ''}</span>
                <button className="underline text-xs" onClick={() => setCart(cart.filter((_, j) => j !== i))}>Hapus</button></li>
            ))}</ul>
            <button onClick={send} className="btn btn-main w-full py-3.5 text-lg">Kirim pesanan · {rupiah(total)}</button>
          </div>
        </div>
      )}
      {pick && <OptionSheet p={pick} onClose={() => setPick(null)} onAdd={(x) => setCart([...cart, x])} />}
    </div>
  )
}
