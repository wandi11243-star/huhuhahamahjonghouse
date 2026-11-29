import { useState } from 'react'
import { PackagePlus, Plus, Trash2 } from 'lucide-react'
import { ProductArt } from '../player/Pesan.jsx'
import { post, rupiah, tanggal } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Err, Field, Modal, MoneyInput, Ok, Panel, Pill, Tabs, Title, useAct } from './kit.jsx'

const BLANK = { name: '', category: 'Hangat', price: '', cost: '', partner_id: '', low_stock: 5, station: 'bar', description: '', icon: '', options: [], sold_out: false }
const ICONS = ['', 'kopi', 'teh', 'jahe', 'jamu', 'jeruk', 'air', 'camilan', 'bakso', 'nasi', 'kebab', 'sate']

export default function Produk({ me }) {
  const { data: full, reload } = usePoll('/pos/products?full=1', 0)
  const data = full?.products
  const { data: pt } = usePoll('/pos/partners', 0)
  const { data: buys, reload: rb } = usePoll('/pos/purchases', 0)
  const [tab, setTab] = useState('kita')
  const [edit, setEdit] = useState(null)
  const [buy, setBuy] = useState(null)
  const [adj, setAdj] = useState(null)
  const [err, act] = useAct()
  const [msg, setMsg] = useState('')
  const owner = me.role === 'owner'
  const done = (text) => { setEdit(null); setBuy(null); setAdj(null); setMsg(text); reload(); rb() }
  const own = (data || []).filter((p) => !p.partner_id)
  const others = (data || []).filter((p) => p.partner_id)
  const low = own.filter((p) => p.stock !== null && p.stock <= p.low_stock)
  const soldOut = (p) => act(async () => { await post(`/pos/products/${p.id}/soldout`, { sold_out: !p.sold_out }); reload() })
  const value = own.reduce((a, p) => a + Math.max(0, p.stock) * p.cost, 0)
  return (
    <>
      <Title sub={owner ? `Nilai persediaan ${rupiah(value)}` : undefined} right={<div className="flex gap-2">
        <button className="btn btn-gold" onClick={() => setBuy({ product_id: own[0]?.id || '', qty: '', total: '', method: 'tunai', supplier: '' })}><PackagePlus size={17} /> Catat belanja</button>
        {owner && <button className="btn btn-main" onClick={() => setEdit(BLANK)}>Tambah produk</button>}</div>}>Menu dan stok</Title>
      <Err>{err}</Err><Ok>{msg}</Ok>
      {low.length > 0 && <p className="rounded-xl bg-red-dot/10 border-2 border-red-dot p-3 text-sm mb-4"><b>Stok menipis:</b> {low.map((p) => `${p.name} (${p.stock})`).join(', ')}. Belanja dulu sebelum jam ramai.</p>}
      <Tabs value={tab} onChange={setTab} items={[['kita', 'Minuman kita'], ['tetangga', 'Makanan tetangga'], ['belanja', 'Riwayat belanja']]} />
      {tab === 'kita' && <div className="bg-white rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left"><th className="p-3">Produk</th><th className="p-3">Kategori</th><th className="p-3 text-right">Harga</th>
            {owner && <><th className="p-3 text-right">HPP</th><th className="p-3 text-right">Margin</th></>}<th className="p-3 text-right">Stok</th><th className="p-3" /></tr></thead>
          <tbody>{own.map((p) => (
            <tr key={p.id} className="border-t border-pos">
              <td className="p-3"><div className="flex items-center gap-2"><ProductArt p={p} size={34} /><span><b>{p.name}</b>{p.options?.length ? <span className="block text-xs text-ink/60">{p.options.map((o) => o.name).join(', ')}</span> : null}</span></div></td><td className="p-3">{p.category}<span className="block text-xs text-ink/60">{p.station === 'dapur' ? 'Dapur' : 'Bar'}</span></td>
              <td className="p-3 text-right num">{rupiah(p.price)}</td>
              {owner && <><td className="p-3 text-right num">{rupiah(p.cost)}</td><td className="p-3 text-right num">{p.price ? Math.round(((p.price - p.cost) / p.price) * 100) : 0}%</td></>}
              <td className={`p-3 text-right num ${p.stock <= p.low_stock ? 'text-red-dot font-bold' : ''}`}>{p.stock}</td>
              <td className="p-3 text-right whitespace-nowrap">
                <button className="mr-3" onClick={() => soldOut(p)}>{p.sold_out ? <Pill tone="red">Habis</Pill> : <span className="underline">Tandai habis</span>}</button>
                <button className="underline mr-3" onClick={() => setBuy({ product_id: p.id, qty: '', total: '', method: 'tunai', supplier: '' })}>Belanja</button>
                <button className="underline mr-3" onClick={() => setAdj({ id: p.id, name: p.name, stock: p.stock, cost: p.cost, qty: '', reason: 'Terbuang' })}>Koreksi</button>
                {owner && <button className="underline" onClick={() => setEdit({ ...p, partner_id: '', options: p.options || [] })}>Ubah</button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>}
      {tab === 'tetangga' && <div className="bg-white rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left"><th className="p-3">Produk</th><th className="p-3">Tetangga</th><th className="p-3 text-right">Harga</th><th className="p-3" /></tr></thead>
          <tbody>{others.map((p) => (
            <tr key={p.id} className="border-t border-pos"><td className="p-3"><div className="flex items-center gap-2"><ProductArt p={p} size={34} /><b>{p.name}</b></div></td><td className="p-3">{p.partner_name}</td>
              <td className="p-3 text-right num">{rupiah(p.price)}</td>
              <td className="p-3 text-right whitespace-nowrap"><button className="mr-3" onClick={() => soldOut(p)}>{p.sold_out ? <Pill tone="red">Habis</Pill> : <span className="underline">Tandai habis</span>}</button>
                {owner && <button className="underline" onClick={() => setEdit({ ...p, options: p.options || [] })}>Ubah</button>}</td></tr>
          ))}</tbody>
        </table>
        <p className="p-3 text-xs">Makanan tetangga tidak memakai stok. Uangnya dicatat sebagai titipan sampai disetor.</p>
      </div>}
      {tab === 'belanja' && <Panel title="50 belanja terakhir">
        <ul className="text-sm">{buys?.map((b) => <li key={b.id} className="flex justify-between gap-3 py-1.5 border-t border-pos first:border-0">
          <span>{tanggal(b.at)}, {b.name} {b.qty} porsi{b.supplier ? ` dari ${b.supplier}` : ''}, {b.method === 'bank' ? 'transfer' : 'tunai'}, oleh {b.staff_name}</span>
          <span className="num shrink-0">{rupiah(b.total)} <span className="text-xs">({rupiah(b.unit_cost)}/porsi)</span></span></li>)}
          {!buys?.length && <li>Belum ada belanja tercatat.</li>}</ul>
      </Panel>}

      {buy && (
        <Modal title="Catat belanja bahan" onClose={() => setBuy(null)}>
          <div className="space-y-3">
            <Err>{err}</Err>
            <Field label="Untuk minuman"><select className="field" value={buy.product_id} onChange={(e) => setBuy({ ...buy, product_id: e.target.value })}>
              {own.map((p) => <option key={p.id} value={p.id}>{p.name} (stok {p.stock})</option>)}</select></Field>
            <Field label="Cukup untuk berapa porsi" hint="Contoh: 1 kg jahe dan gula untuk kira-kira 40 gelas, isi 40."><input className="field num" inputMode="numeric" value={buy.qty} onChange={(e) => setBuy({ ...buy, qty: e.target.value.replace(/\D/g, '') })} /></Field>
            <Field label="Total harga belanja"><MoneyInput label="Total harga belanja" value={buy.total} onChange={(v) => setBuy({ ...buy, total: v })} /></Field>
            {buy.qty > 0 && buy.total > 0 && <p className="text-sm">Modal per porsi {rupiah(buy.total / buy.qty)}. HPP dirata-rata dengan stok lama.</p>}
            <Field label="Toko atau pemasok"><input className="field" value={buy.supplier} onChange={(e) => setBuy({ ...buy, supplier: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2">{[['tunai', 'Bayar tunai dari laci'], ['bank', 'Transfer bank']].map(([k, t]) => <button key={k} onClick={() => setBuy({ ...buy, method: k })} className={`btn ${buy.method === k ? 'btn-main' : 'btn-soft'}`}>{t}</button>)}</div>
            <button className="btn btn-main w-full" onClick={() => act(async () => { await post('/pos/purchases', { ...buy, qty: +buy.qty, total: +buy.total }); done('Belanja tercatat dan stok bertambah.') })}>Simpan belanja</button>
          </div>
        </Modal>
      )}
      {adj && (
        <Modal title={`Koreksi stok ${adj.name}`} onClose={() => setAdj(null)}>
          <div className="space-y-3">
            <Err>{err}</Err>
            <p className="text-sm">Stok tercatat {adj.stock}. Pakai ini untuk barang terbuang atau hasil hitung ulang. Belanja masuk dicatat lewat Catat belanja.</p>
            <Field label="Perubahan" hint="Minus untuk mengurangi, misalnya -3."><input className="field num" value={adj.qty} onChange={(e) => setAdj({ ...adj, qty: e.target.value })} /></Field>
            <Field label="Alasan"><select className="field" value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })}>
              {['Terbuang', 'Hitung ulang', 'Dipakai karyawan', 'Tumpah'].map((r) => <option key={r}>{r}</option>)}</select></Field>
            {+adj.qty ? <p className="text-sm">Nilai {rupiah(Math.abs(+adj.qty) * adj.cost)} dicatat ke akun selisih persediaan.</p> : null}
            <button className="btn btn-main w-full" onClick={() => act(async () => { await post(`/pos/products/${adj.id}/stock`, { qty: +adj.qty, reason: adj.reason }); done('Stok dikoreksi.') })}>Simpan koreksi</button>
          </div>
        </Modal>
      )}
      {edit && (
        <Modal title={edit.id ? 'Ubah produk' : 'Tambah produk'} onClose={() => setEdit(null)}>
          <div className="space-y-3">
            <Err>{err}</Err>
            <Field label="Nama"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            {!edit.id && <Field label="Milik"><select className="field" value={edit.partner_id} onChange={(e) => setEdit({ ...edit, partner_id: e.target.value })}>
              <option value="">Minuman kita</option>{pt?.partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
            <div className="grid grid-cols-2 gap-2">
              <Field label="Kategori"><input className="field" list="cats" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} />
                <datalist id="cats">{full?.categories.map((c) => <option key={c.name} value={c.name} />)}</datalist></Field>
              {!edit.partner_id && <Field label="Dibuat di"><select className="field" value={edit.station} onChange={(e) => setEdit({ ...edit, station: e.target.value })}><option value="bar">Bar</option><option value="dapur">Dapur</option></select></Field>}
            </div>
            <Field label="Keterangan di menu tamu"><input className="field" maxLength={120} value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} placeholder="Jahe merah, gula aren" /></Field>
            <Field label="Gambar"><div className="flex flex-wrap gap-1.5">{ICONS.map((k) => <button key={k} type="button" onClick={() => setEdit({ ...edit, icon: k })} className={`rounded-xl p-0.5 border-2 ${edit.icon === k ? 'border-felt' : 'border-transparent'}`} aria-label={k || 'otomatis'}><ProductArt p={{ ...edit, icon: k }} size={34} /></button>)}</div></Field>
            <Options value={edit.options || []} onChange={(o) => setEdit({ ...edit, options: o })} />
            <Field label="Harga jual"><MoneyInput label="Harga jual" value={edit.price} onChange={(v) => setEdit({ ...edit, price: v })} /></Field>
            {!edit.partner_id && <>
              <Field label="HPP per porsi" hint="Terisi otomatis dari belanja. Ubah hanya bila perlu."><MoneyInput label="HPP" value={edit.cost} onChange={(v) => setEdit({ ...edit, cost: v })} /></Field>
              <Field label="Peringatan stok rendah"><input className="field num" inputMode="numeric" value={edit.low_stock} onChange={(e) => setEdit({ ...edit, low_stock: e.target.value })} /></Field>
            </>}
            <button className="btn btn-main w-full" onClick={() => act(async () => { await post('/pos/products', edit); done('Produk disimpan.') })}>Simpan</button>
            {edit.id && <button className="btn btn-soft w-full" onClick={() => act(async () => { await post('/pos/products', { ...edit, active: false }); done('Produk dihapus dari menu.') })}>Hapus dari menu</button>}
          </div>
        </Modal>
      )}
    </>
  )
}

// Pilihan seperti tingkat gula, suhu, level pedas. Wajib berarti tamu harus memilih satu.
function Options({ value, onChange }) {
  const upd = (i, patch) => onChange(value.map((g, j) => (j === i ? { ...g, ...patch } : g)))
  return (
    <div className="rounded-xl border-2 border-pos p-3 space-y-3">
      <div className="flex justify-between items-center"><b className="text-sm">Pilihan</b><button type="button" className="btn btn-soft py-1 text-xs" onClick={() => onChange([...value, { name: '', required: 1, multi: 0, choices: [{ name: '' }, { name: '' }] }])}><Plus size={13} /> Kelompok</button></div>
      {!value.length && <p className="text-xs text-ink/60">Contoh: Gula (normal, sedikit, tanpa), Pedas (level 0 sampai 3), Tambahan (+Rp5.000).</p>}
      {value.map((g, i) => (
        <div key={i} className="space-y-1.5 border-t border-pos pt-2 first:border-0 first:pt-0">
          <div className="flex gap-2 items-center">
            <input aria-label="Nama kelompok" className="field !py-1.5" value={g.name} onChange={(e) => upd(i, { name: e.target.value })} placeholder="Gula" />
            <label className="text-xs flex gap-1 whitespace-nowrap"><input type="checkbox" checked={!!g.required} onChange={(e) => upd(i, { required: e.target.checked ? 1 : 0 })} /> Wajib</label>
            <label className="text-xs flex gap-1 whitespace-nowrap"><input type="checkbox" checked={!!g.multi} onChange={(e) => upd(i, { multi: e.target.checked ? 1 : 0 })} /> Bisa banyak</label>
            <button type="button" aria-label="Hapus kelompok" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
          </div>
          {g.choices.map((ch, k) => (
            <div key={k} className="flex gap-2 pl-3">
              <input aria-label="Pilihan" className="field !py-1" value={ch.name} onChange={(e) => upd(i, { choices: g.choices.map((x, z) => (z === k ? { ...x, name: e.target.value } : x)) })} placeholder="Sedikit" />
              <input aria-label="Tambahan harga" className="field !py-1 num !w-28" inputMode="numeric" value={ch.price || ''} onChange={(e) => upd(i, { choices: g.choices.map((x, z) => (z === k ? { ...x, price: +e.target.value.replace(/\D/g, '') || 0 } : x)) })} placeholder="+harga" />
              <button type="button" aria-label="Hapus pilihan" onClick={() => upd(i, { choices: g.choices.filter((_, z) => z !== k) })}><Trash2 size={14} /></button>
            </div>))}
          <button type="button" className="text-xs underline pl-3" onClick={() => upd(i, { choices: [...g.choices, { name: '' }] })}>Tambah pilihan</button>
        </div>))}
    </div>
  )
}
