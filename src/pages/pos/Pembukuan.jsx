import { useState } from 'react'
import { Download, Plus, Printer, Trash2 } from 'lucide-react'
import { post, rupiah, tanggal, jam } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Err, Field, Modal, MoneyInput, Ok, Panel, RangePicker, Row, Tabs, Title, downloadCsv, useAct } from './kit.jsx'

const TYPES = [
  ['biaya', 'Bayar biaya', 'Gaji, listrik, sewa, gas, sabun, dan pengeluaran rutin lain.'],
  ['modal', 'Setor modal', 'Uang pribadi pemilik masuk ke usaha.'],
  ['prive', 'Ambil uang pemilik', 'Pemilik mengambil uang usaha untuk keperluan pribadi.'],
  ['pindah', 'Pindah kas dan bank', 'Setor tunai ke bank, atau tarik dari bank ke laci.'],
  ['pendapatan', 'Pendapatan lain', 'Uang masuk di luar penjualan, misalnya sewa tempat untuk acara.'],
]
const REF = {
  tagihan: 'Penjualan', batal_tagihan: 'Batal tagihan', topup: 'Isi deposit', refund: 'Pengembalian deposit',
  pembelian: 'Belanja bahan', stok: 'Koreksi stok', setor_tetangga: 'Setor tetangga', selisih_kas: 'Selisih kas',
  biaya: 'Biaya', modal: 'Modal', prive: 'Prive', pindah: 'Pindah kas', pendapatan: 'Pendapatan lain', manual: 'Jurnal manual',
}
const TYPE_NAME = { aset: 'Aset', kewajiban: 'Kewajiban', modal: 'Modal', pendapatan: 'Pendapatan', beban: 'Beban' }

export default function Pembukuan({ me }) {
  const owner = me.role === 'owner'
  const [tab, setTab] = useState(owner ? 'labarugi' : 'catat')
  const [range, setRange] = useState([me.today.slice(0, 7) + '-01', me.today])
  const items = owner
    ? [['labarugi', 'Laba rugi'], ['neraca', 'Neraca'], ['aruskas', 'Arus kas'], ['catat', 'Catat transaksi'], ['jurnal', 'Jurnal'], ['buku', 'Buku besar'], ['akun', 'Daftar akun']]
    : [['catat', 'Catat biaya']]
  return (
    <div className="print-area">
      <Title sub={owner ? 'Semua penjualan, deposit, belanja, dan setoran tercatat otomatis.' : 'Catat pengeluaran yang dibayar dari laci.'}
        right={owner && <button className="btn btn-soft print:hidden" onClick={() => window.print()}><Printer size={16} /> Cetak</button>}>{owner ? 'Pembukuan' : 'Catat biaya'}</Title>
      {owner && <div className="print:hidden"><Tabs value={tab} onChange={setTab} items={items} /></div>}
      {owner && ['labarugi', 'aruskas', 'jurnal', 'buku'].includes(tab) && <div className="mb-4"><RangePicker today={me.today} value={range} onChange={setRange} /></div>}
      {tab === 'catat' && <Catat me={me} />}
      {tab === 'labarugi' && <LabaRugi range={range} />}
      {tab === 'neraca' && <Neraca today={me.today} />}
      {tab === 'aruskas' && <ArusKas range={range} />}
      {tab === 'jurnal' && <Jurnal range={range} />}
      {tab === 'buku' && <Buku range={range} />}
      {tab === 'akun' && <Akun />}
    </div>
  )
}

function Catat({ me }) {
  const owner = me.role === 'owner'
  const { data: accounts } = usePoll('/pos/finance/accounts', 0)
  const [f, setF] = useState({ type: 'biaya', account: '', amount: '', method: 'tunai', direction: 'ke_bank', memo: '' })
  const [err, act] = useAct()
  const [msg, setMsg] = useState('')
  const beban = (accounts || []).filter((a) => a.type === 'beban' && a.active && !['5-100', '5-200', '6-700', '6-800', '6-950'].includes(a.code))
  const types = owner ? TYPES : TYPES.slice(0, 1)
  const submit = () => act(async () => {
    await post('/pos/finance/cash', { ...f, amount: +f.amount })
    setMsg(`${types.find((t) => t[0] === f.type)[1]} ${rupiah(+f.amount)} tercatat.`)
    setF({ ...f, amount: '', memo: '' })
  })
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-4">
      <Panel title="Jenis transaksi">
        <div className="space-y-2">{types.map(([k, t, d]) => (
          <button key={k} onClick={() => setF({ ...f, type: k })} className={`w-full text-left rounded-xl p-3 border-2 ${f.type === k ? 'border-felt bg-felt text-tile' : 'border-pos bg-white'}`}>
            <b>{t}</b><span className="block text-sm opacity-85">{d}</span></button>))}</div>
      </Panel>
      <Panel title="Rincian">
        <Err>{err}</Err><Ok>{msg}</Ok>
        <div className="space-y-3">
          {f.type === 'biaya' && <Field label="Akun biaya"><select className="field" value={f.account} onChange={(e) => setF({ ...f, account: e.target.value })}>
            <option value="">Pilih</option>{beban.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</select></Field>}
          <Field label="Jumlah"><MoneyInput label="Jumlah" value={f.amount} onChange={(v) => setF({ ...f, amount: v })} /></Field>
          {f.type === 'pindah'
            ? <div className="grid grid-cols-2 gap-2">{[['ke_bank', 'Setor tunai ke bank'], ['ke_kas', 'Tarik bank ke laci']].map(([k, t]) => <button key={k} onClick={() => setF({ ...f, direction: k })} className={`btn ${f.direction === k ? 'btn-main' : 'btn-soft'}`}>{t}</button>)}</div>
            : <div className="grid grid-cols-2 gap-2">{[['tunai', f.type === 'modal' || f.type === 'pendapatan' ? 'Masuk ke laci' : 'Dari laci tunai'], ['bank', f.type === 'modal' || f.type === 'pendapatan' ? 'Masuk ke bank' : 'Dari bank']].map(([k, t]) => <button key={k} onClick={() => setF({ ...f, method: k })} className={`btn ${f.method === k ? 'btn-main' : 'btn-soft'}`}>{t}</button>)}</div>}
          <Field label="Keterangan" hint="Contoh: token listrik November, gaji Rina minggu 2."><input className="field" value={f.memo} onChange={(e) => setF({ ...f, memo: e.target.value })} /></Field>
          <button disabled={!f.amount} className="btn btn-main w-full" onClick={submit}>Simpan transaksi</button>
          <p className="text-xs">Simpan nota atau foto bukti di map harian. Transaksi yang salah dibetulkan pemilik lewat jurnal manual, tidak dihapus.</p>
        </div>
      </Panel>
    </div>
  )
}

function LabaRugi({ range }) {
  const { data: p } = usePoll(`/pos/finance/pl?from=${range[0]}&to=${range[1]}`, 0)
  if (!p) return null
  const list = (rows) => rows.filter((r) => r.balance).map((r) => <Row key={r.code} k={r.name} v={rupiah(r.balance)} />)
  const margin = (n) => (p.total_revenue ? `${Math.round((n / p.total_revenue) * 100)}%` : '-')
  return (
    <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4">
      <Panel title={`Laba rugi ${p.from} sampai ${p.to}`}>
        <h3 className="font-bold mt-1">Pendapatan</h3>{list(p.revenue)}<Row k="Total pendapatan bersih" v={rupiah(p.total_revenue)} strong />
        <h3 className="font-bold mt-4">Harga pokok</h3>{list(p.cogs)}<Row k="Laba kotor" v={`${rupiah(p.gross)} (${margin(p.gross)})`} strong />
        <h3 className="font-bold mt-4">Biaya operasional</h3>{list(p.opex)}<Row k="Total biaya" v={rupiah(p.total_opex)} strong />
        <div className={`mt-4 rounded-xl p-3 ${p.net >= 0 ? 'bg-bamboo/15' : 'bg-red-dot/10'}`}><Row k="Laba bersih" v={`${rupiah(p.net)} (${margin(p.net)})`} strong /></div>
        <button className="btn btn-soft mt-3 print:hidden" onClick={() => downloadCsv(`laba-rugi-${p.from}-${p.to}.csv`, [['Akun', 'Nama', 'Saldo'], ...[...p.revenue, ...p.cogs, ...p.opex].map((r) => [r.code, r.name, r.balance]), ['', 'Laba bersih', p.net]])}><Download size={16} /> CSV</button>
      </Panel>
      <Panel title="Cara membaca">
        <p className="text-sm">Pendapatan makanan tetangga hanya komisinya, karena sisanya milik tetangga. Isi deposit tidak dihitung sebagai pendapatan sampai dipakai bermain atau belanja.</p>
        <p className="text-sm mt-2">Diskon dan tukar poin mengurangi pendapatan. Bonus deposit dicatat sebagai biaya promosi, jadi kelihatan berapa harga program loyalty.</p>
        <p className="text-sm mt-2">Gaji, sewa ruko, dan listrik baru muncul kalau dicatat di Catat transaksi. Tanpa itu laba bersih kelihatan lebih besar dari aslinya.</p>
      </Panel>
    </div>
  )
}

function Neraca({ today }) {
  const [to, setTo] = useState(today)
  const { data: b } = usePoll(`/pos/finance/balance?to=${to}`, 0)
  if (!b) return null
  const list = (rows) => rows.map((r) => <Row key={r.code} k={r.name} v={rupiah(r.balance)} />)
  const depOk = b.deposit_check.ledger === b.deposit_check.members
  return (
    <>
      <div className="flex items-center gap-2 mb-3 print:hidden"><span className="text-sm">Per tanggal</span><input aria-label="Per tanggal" type="date" className="field !w-auto !py-1.5" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Aset">{list(b.assets)}<Row k="Total aset" v={rupiah(b.total_assets)} strong /></Panel>
        <Panel title="Kewajiban dan modal">
          {list(b.liabilities)}<Row k="Total kewajiban" v={rupiah(b.total_liabilities)} strong />
          <div className="h-3" />{list(b.equity)}<Row k="Laba berjalan" v={rupiah(b.earnings)} /><Row k="Total modal" v={rupiah(b.total_equity)} strong />
          <Row k="Kewajiban dan modal" v={rupiah(b.total_liabilities + b.total_equity)} strong />
        </Panel>
      </div>
      <div className="grid sm:grid-cols-2 gap-3 mt-4 text-sm">
        <p className={`rounded-xl p-3 ${b.balanced ? 'bg-bamboo/15' : 'bg-red-dot/10'}`}><b>{b.balanced ? 'Neraca seimbang.' : 'Neraca tidak seimbang.'}</b> {b.balanced ? 'Aset sama dengan kewajiban ditambah modal.' : 'Hubungi pembuat sistem.'}</p>
        <p className={`rounded-xl p-3 ${depOk ? 'bg-bamboo/15' : 'bg-red-dot/10'}`}><b>Deposit member {depOk ? 'cocok' : 'tidak cocok'}.</b> Buku {rupiah(b.deposit_check.ledger)}, saldo semua kartu {rupiah(b.deposit_check.members)}.</p>
      </div>
    </>
  )
}

function ArusKas({ range }) {
  const { data: f } = usePoll(`/pos/finance/cashflow?from=${range[0]}&to=${range[1]}`, 0)
  if (!f) return null
  const groups = {}
  for (const r of f.rows) {
    const g = (groups[r.ref_type] ||= { masuk: 0, keluar: 0, kas: 0, bank: 0 })
    g.masuk += r.masuk; g.keluar += r.keluar
    g[r.account === '1-100' ? 'kas' : 'bank'] += r.masuk - r.keluar
  }
  const rows = Object.entries(groups).filter(([k]) => k !== 'pindah')
  const totalIn = rows.reduce((a, [, g]) => a + g.masuk, 0), totalOut = rows.reduce((a, [, g]) => a + g.keluar, 0)
  return (
    <Panel title="Arus kas dan bank">
      <Row k={`Saldo awal ${f.from}`} v={rupiah(f.opening)} />
      <table className="w-full text-sm my-2">
        <thead><tr className="text-left"><th className="py-1">Sumber</th><th className="py-1 text-right">Masuk</th><th className="py-1 text-right">Keluar</th><th className="py-1 text-right">Bersih</th></tr></thead>
        <tbody>{rows.map(([k, g]) => <tr key={k} className="border-t border-pos"><td className="py-1.5">{REF[k] || k}</td><td className="py-1.5 text-right num">{rupiah(g.masuk)}</td><td className="py-1.5 text-right num">{rupiah(g.keluar)}</td><td className="py-1.5 text-right num">{rupiah(g.masuk - g.keluar)}</td></tr>)}</tbody>
      </table>
      <Row k="Total masuk" v={rupiah(totalIn)} /><Row k="Total keluar" v={rupiah(-totalOut)} />
      <Row k={`Saldo akhir ${f.to}`} v={rupiah(f.opening + totalIn - totalOut)} strong />
      <p className="text-xs mt-2">Pindah kas ke bank tidak dihitung karena uangnya tetap milik usaha.</p>
    </Panel>
  )
}

function Jurnal({ range }) {
  const { data, reload } = usePoll(`/pos/finance/journals?from=${range[0]}&to=${range[1]}`, 0)
  const [manual, setManual] = useState(false)
  const [filter, setFilter] = useState('')
  const list = (data || []).filter((j) => !filter || j.ref_type === filter)
  return (
    <>
      <div className="flex flex-wrap gap-2 mb-3 print:hidden">
        <select aria-label="Saring jenis" className="field !w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Semua jenis</option>{Object.entries(REF).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        <button className="btn btn-main" onClick={() => setManual(true)}><Plus size={16} /> Jurnal manual</button>
      </div>
      <div className="space-y-2">{list.map((j) => (
        <div key={j.id} className="bg-white rounded-xl p-3 text-sm">
          <p className="flex justify-between gap-2"><b>#{j.id} {REF[j.ref_type] || j.ref_type}{j.ref_id ? ` ${j.ref_id}` : ''}</b><span>{j.business_day}, {jam(j.at)}{j.staff_name ? `, ${j.staff_name}` : ''}</span></p>
          {j.memo && <p className="text-ink/80">{j.memo}</p>}
          <table className="w-full mt-1"><tbody>{j.lines.map((l) => <tr key={l.id}><td className={l.credit ? 'pl-6' : ''}>{l.account} {l.name}</td><td className="text-right num w-32">{l.debit ? rupiah(l.debit) : ''}</td><td className="text-right num w-32">{l.credit ? rupiah(l.credit) : ''}</td></tr>)}</tbody></table>
        </div>))}
        {data && !list.length && <p className="text-sm">Belum ada jurnal di rentang ini.</p>}
      </div>
      {manual && <Manual onClose={() => setManual(false)} onDone={() => { setManual(false); reload() }} />}
    </>
  )
}

function Manual({ onClose, onDone }) {
  const { data: accounts } = usePoll('/pos/finance/accounts', 0)
  const [memo, setMemo] = useState('')
  const [lines, setLines] = useState([{ account: '', debit: '', credit: '' }, { account: '', debit: '', credit: '' }])
  const [err, act] = useAct()
  const d = lines.reduce((a, l) => a + (+l.debit || 0), 0), cr = lines.reduce((a, l) => a + (+l.credit || 0), 0)
  const set = (i, k, v) => setLines(lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)))
  return (
    <Modal title="Jurnal manual" onClose={onClose} wide>
      <Err>{err}</Err>
      <p className="text-sm mb-3">Untuk koreksi dan transaksi yang tidak ada di menu lain, misalnya beli meja baru atau membayar pajak. Total debit harus sama dengan kredit.</p>
      <Field label="Keterangan"><input className="field" value={memo} onChange={(e) => setMemo(e.target.value)} /></Field>
      <div className="space-y-2 mt-3">{lines.map((l, i) => (
        <div key={i} className="grid grid-cols-[1fr_8rem_8rem_auto] gap-2">
          <select aria-label="Akun" className="field" value={l.account} onChange={(e) => set(i, 'account', e.target.value)}>
            <option value="">Pilih akun</option>{accounts?.filter((a) => a.active).map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select>
          <MoneyInput label="Debit" placeholder="Debit" value={l.debit} onChange={(v) => set(i, 'debit', v)} />
          <MoneyInput label="Kredit" placeholder="Kredit" value={l.credit} onChange={(v) => set(i, 'credit', v)} />
          <button aria-label="Hapus baris" className="btn btn-soft" disabled={lines.length <= 2} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
        </div>))}</div>
      <button className="btn btn-soft mt-2" onClick={() => setLines([...lines, { account: '', debit: '', credit: '' }])}><Plus size={16} /> Tambah baris</button>
      <p className={`text-sm mt-3 font-semibold ${d === cr && d ? 'text-bamboo' : 'text-red-dot'}`}>Debit {rupiah(d)}, kredit {rupiah(cr)}{d !== cr ? `, selisih ${rupiah(d - cr)}` : ''}</p>
      <button disabled={d !== cr || !d} className="btn btn-main w-full mt-3" onClick={() => act(async () => { await post('/pos/finance/manual', { memo, lines: lines.filter((l) => l.account).map((l) => ({ account: l.account, debit: +l.debit || 0, credit: +l.credit || 0 })) }); onDone() })}>Simpan jurnal</button>
    </Modal>
  )
}

function Buku({ range }) {
  const { data: accounts } = usePoll('/pos/finance/accounts', 0)
  const [code, setCode] = useState('1-100')
  const { data: g } = usePoll(`/pos/finance/ledger?account=${code}&from=${range[0]}&to=${range[1]}`, 0)
  return (
    <Panel title="Buku besar" right={<select aria-label="Akun" className="field !w-auto" value={code} onChange={(e) => setCode(e.target.value)}>
      {accounts?.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select>}>
      {g && <>
        <Row k={`Saldo awal ${g.from}`} v={rupiah(g.opening)} />
        <div className="overflow-x-auto"><table className="w-full text-sm my-2">
          <thead><tr className="text-left"><th className="py-1">Tanggal</th><th className="py-1">Keterangan</th><th className="py-1 text-right">Debit</th><th className="py-1 text-right">Kredit</th><th className="py-1 text-right">Saldo</th></tr></thead>
          <tbody>{g.lines.map((l, i) => <tr key={i} className="border-t border-pos"><td className="py-1.5 whitespace-nowrap">{l.day}</td><td className="py-1.5">{l.memo || REF[l.ref_type]}</td>
            <td className="py-1.5 text-right num">{l.debit ? rupiah(l.debit) : ''}</td><td className="py-1.5 text-right num">{l.credit ? rupiah(l.credit) : ''}</td><td className="py-1.5 text-right num">{rupiah(l.balance)}</td></tr>)}</tbody>
        </table></div>
        <Row k={`Saldo akhir ${g.to}`} v={rupiah(g.closing)} strong />
      </>}
    </Panel>
  )
}

function Akun() {
  const { data, reload } = usePoll('/pos/finance/accounts', 0)
  const [edit, setEdit] = useState(null)
  const [err, act] = useAct()
  const groups = {}
  for (const a of data || []) (groups[a.type] ||= []).push(a)
  return (
    <>
      <div className="flex justify-end mb-3"><button className="btn btn-main" onClick={() => setEdit({ create: true, code: '6-', name: '', type: 'beban' })}><Plus size={16} /> Tambah akun</button></div>
      <div className="grid lg:grid-cols-2 gap-4">{Object.entries(groups).map(([t, rows]) => (
        <Panel key={t} title={TYPE_NAME[t]}>
          {rows.map((a) => <div key={a.code} className="flex justify-between gap-2 py-1.5 border-t border-pos first:border-0 text-sm">
            <span className={a.active ? '' : 'line-through opacity-60'}>{a.code} {a.name}{a.system ? <span className="text-xs"> (sistem)</span> : ''}</span>
            <span className="flex gap-3"><span className="num">{rupiah(a.balance)}</span><button className="underline" onClick={() => setEdit({ ...a })}>Ubah</button></span></div>)}
        </Panel>))}</div>
      {edit && <Modal title={edit.create ? 'Tambah akun' : `Ubah ${edit.code}`} onClose={() => setEdit(null)}>
        <Err>{err}</Err>
        <div className="space-y-3">
          {edit.create && <><Field label="Kode" hint="Format 6-123. Awalan 1 aset, 2 kewajiban, 3 modal, 4 pendapatan, 5 dan 6 beban."><input className="field num" value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></Field>
            <Field label="Jenis"><select className="field" value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>{Object.entries(TYPE_NAME).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field></>}
          <Field label="Nama"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          {!edit.create && !edit.system && <label className="flex gap-2 text-sm"><input type="checkbox" checked={!!edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Aktif</label>}
          <button className="btn btn-main w-full" onClick={() => act(async () => { await post('/pos/finance/accounts', { ...edit, active: edit.active !== 0 && edit.active !== false }); setEdit(null); reload() })}>Simpan</button>
        </div>
      </Modal>}
    </>
  )
}
