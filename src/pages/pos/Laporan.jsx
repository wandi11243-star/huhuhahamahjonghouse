import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Printer } from 'lucide-react'
import { rupiah, jam, durasi } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Bars, Meter, Panel, RangePicker, Row, Tabs, Title, downloadCsv } from './kit.jsx'
import { Heat } from './Dashboard.jsx'

const METHOD = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer', edc: 'Kartu EDC', deposit: 'Deposit member', jam: 'Jam main member', dp: 'DP reservasi' }
const MODE = { terbuka: 'Jam terbuka', jam: 'Jam tetap', paket: 'Paket' }
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null)
const shortDay = (d) => `${+d.slice(8)}/${+d.slice(5, 7)}`

function Kpi({ label, value, prev, sub }) {
  const p = prev === undefined ? null : pct(typeof value === 'number' ? value : 0, prev)
  return (
    <div className="bg-white rounded-2xl p-4">
      <p className="text-sm">{label}</p>
      <p className="font-display text-2xl font-extrabold num mt-1">{typeof value === 'number' ? rupiah(value) : value}</p>
      {p !== null && <p className={`text-xs font-semibold ${p >= 0 ? 'text-bamboo' : 'text-red-dot'}`}>{p >= 0 ? 'Naik' : 'Turun'} {Math.abs(p)}% dari periode sebelumnya</p>}
      {sub && <p className="text-xs">{sub}</p>}
    </div>
  )
}

export default function Laporan({ me }) {
  const owner = me.role === 'owner'
  const [range, setRange] = useState([me.today, me.today])
  const [tab, setTab] = useState('ringkas')
  const { data: r } = usePoll(`/pos/report/sales?from=${range[0]}&to=${range[1]}`, 30000)
  const [billDay, setBillDay] = useState(me.today)
  const { data: bills } = usePoll(tab === 'tagihan' ? `/pos/bills/history?day=${billDay}` : null, 0)
  const nav = useNavigate()
  if (!r) return <Title>Laporan</Title>
  const t = r.totals, single = r.from === r.to
  const fnb = t.self + t.other + t.partner
  const hours = Array.from({ length: 24 }, (_, h) => ({ label: String(h), value: r.hours.find((x) => x.hour === h)?.total || 0 })).filter((_, h) => h >= 8 || r.hours.some((x) => x.hour === h && x.total))
  const exportCsv = () => downloadCsv(`omzet-${r.from}-${r.to}.csv`, [
    ['Tanggal', 'Tagihan', 'Omzet', 'Sewa meja', 'Makanan dan minuman'],
    ...r.series.map((d) => [d.day, d.bills, d.total, d.tables, d.fnb]),
    [], ['Produk', 'Qty', 'Penjualan', 'Modal'], ...r.items.map((i) => [i.name, i.qty, i.sales, i.partner ? '' : i.cost]),
  ])
  return (
    <div className="print-area">
      <Title sub={single ? `Hari usaha ${r.from}` : `${r.from} sampai ${r.to}, ${r.days} hari`} right={<div className="flex gap-2 print:hidden">
        <button className="btn btn-soft" onClick={() => window.print()}><Printer size={16} /> Cetak</button>
        {owner && <button className="btn btn-soft" onClick={exportCsv}><Download size={16} /> CSV</button>}</div>}>Laporan</Title>
      <div className="mb-4"><RangePicker today={me.today} value={range} onChange={setRange} owner={owner} /></div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Kpi label="Omzet" value={t.total} prev={r.prev?.total} />
        <Kpi label="Tagihan lunas" value={String(t.bills)} sub={`Rata-rata ${rupiah(t.avg)} per tagihan`} />
        <Kpi label="Sewa meja" value={t.tables} prev={r.prev?.tables} sub={`${durasi(t.minutes)} bermain`} />
        <Kpi label="Makanan dan minuman" value={fnb} prev={r.prev ? r.prev.self + r.prev.other + r.prev.partner : undefined} />
      </div>

      <div className="print:hidden"><Tabs value={tab} onChange={setTab} items={[['ringkas', 'Ringkasan'], ['meja', 'Meja & jam ramai'], ['produk', 'Menu'], ['shift', 'Shift kasir'], ['tagihan', 'Daftar tagihan']]} /></div>

      {tab === 'ringkas' && <div className="grid lg:grid-cols-3 gap-4">
        <Panel title={single ? 'Omzet per jam' : 'Omzet per hari'} className="lg:col-span-2">
          <Bars label="Grafik omzet" data={single ? hours.map((h) => ({ ...h, label: `${h.label}` })) : r.series.map((d) => ({ label: shortDay(d.day), value: d.total }))} />
        </Panel>
        <Panel title="Rincian omzet">
          <Row k="Sewa meja" v={rupiah(t.tables)} />
          <Row k="Minuman kita" v={rupiah(t.self)} />
          <Row k="Lain-lain" v={rupiah(t.other)} />
          <Row k="Makanan tetangga" v={rupiah(t.partner)} muted />
          <Row k="Diskon dan tukar poin" v={rupiah(-t.discount)} />
          {t.tax > 0 && <Row k="Pajak daerah" v={rupiah(t.tax)} />}
          <Row k="Total dibayar tamu" v={rupiah(t.total)} strong />
          <p className="text-xs mt-2">Makanan tetangga adalah uang titipan. Yang jadi pendapatan Huhu Haha hanya komisinya.</p>
        </Panel>
        <Panel title="Cara bayar">
          {r.by_method.map((m) => <Row key={m.method} k={`${METHOD[m.method] || m.method} (${m.n})`} v={rupiah(m.amount)} />)}
          {!r.by_method.length && <p className="text-sm">Belum ada pembayaran.</p>}
          {r.by_method.some((m) => m.fee) && <p className="text-xs mt-2">Potongan QRIS {rupiah(r.by_method.reduce((a, m) => a + (m.fee || 0), 0))}.</p>}
        </Panel>
        <Panel title="Deposit member">
          <Row k="Isi deposit masuk" v={rupiah(r.deposit.topup)} />
          <Row k="Bonus diberikan" v={rupiah(r.deposit.bonus)} />
          <Row k="Dipakai bayar" v={rupiah(r.deposit.used)} />
          <Row k="Dikembalikan" v={rupiah(r.deposit.refund)} />
          <Row k={`Saldo member (${r.deposit.members} orang)`} v={rupiah(r.deposit.outstanding)} strong />
          <p className="text-xs mt-2">Saldo ini uang tamu yang belum dipakai. Di pembukuan tercatat sebagai utang, bukan pendapatan.</p>
        </Panel>
        <Panel title="Lain-lain">
          <Row k="Member baru" v={r.new_members} />
          <Row k="Tagihan dengan member" v={`${t.member_bills} dari ${t.bills}`} />
          <Row k="Game selesai" v={r.rounds} />
          <Row k="Hand dimainkan" v={r.hands} />
          <Row k="Reservasi" v={`${r.reservations.n}, ${r.reservations.came} datang, ${r.reservations.noshow} tidak datang`} />
          <Row k="Tagihan dibatalkan" v={r.voids.n ? `${r.voids.n}, ${rupiah(r.voids.total)}` : '0'} />
          {owner && r.by_staff.map((s) => <Row key={s.name} k={`Kasir ${s.name}`} v={`${s.bills} tagihan, ${rupiah(s.total)}`} muted />)}
        </Panel>
        {owner && <Panel title={`Pajak daerah ${r.fnb_month.month}`} className="lg:col-span-3">
          <Meter value={r.fnb_month.value} max={15000000} />
          <p className="text-sm mt-2">Penjualan makanan dan minuman bulan ini {rupiah(r.fnb_month.value)} dari batas {rupiah(15000000)}.
            {r.fnb_month.value > 15000000 ? ' Sudah lewat batas. Bicarakan dengan Bapenda soal kewajiban pajak restoran 10%.' : ' Di bawah batas ini, menurut Perda Pekanbaru 1/2024, makanan dan minuman tidak kena pajak restoran. Pastikan lagi ke Bapenda.'}</p>
        </Panel>}
      </div>}

      {tab === 'meja' && <div className="grid lg:grid-cols-3 gap-4 mb-4">
        <Panel title="Peta jam ramai" className="lg:col-span-3"><Heat heat={r.heat} /><p className="text-xs mt-2">Kotak gelap berarti hampir semua meja terpakai di jam itu. Kotak terang berulang di jam yang sama adalah kandidat happy hour.</p></Panel>
        <Panel title="Cara sewa">{r.modes.map((m) => <Row key={m.mode} k={`${MODE[m.mode] || m.mode} (${m.n})`} v={rupiah(m.amount)} />)}{!r.modes.length && <p className="text-sm">Belum ada.</p>}</Panel>
        <Panel title="Jenis meja">{r.types.map((m) => <Row key={m.type} k={`${m.type} (${m.n}, ${durasi(m.minutes)})`} v={rupiah(m.amount)} />)}{!r.types.length && <p className="text-sm">Belum ada.</p>}</Panel>
        <Panel title="Happy hour"><Row k="Sewa dengan tarif happy hour" v={rupiah(r.happy_hour)} /><p className="text-xs mt-2">Bandingkan dengan peta jam ramai: kalau jam happy hour tetap sepi, tarifnya tidak menarik tamu baru dan hanya memotong margin.</p></Panel>
      </div>}
      {tab === 'meja' && <Panel title={`Pemakaian meja, buka ${r.open_hours} jam per hari`}>
        <ul className="space-y-3">{r.tables.map((x) => (
          <li key={x.id}><div className="flex justify-between text-sm"><b>{x.name}</b><span className="num">{x.sessions} sesi, {durasi(x.minutes)}, {rupiah(x.revenue)}, terpakai {x.utilization}%</span></div>
            <Meter value={x.utilization} max={100} className="mt-1" /></li>
        ))}</ul>
        <p className="text-xs mt-3">Meja yang terpakai di bawah 20% terus-menerus bisa diganti promo jam sepi atau dipakai untuk turnamen kecil.</p>
      </Panel>}

      {tab === 'produk' && <div className="grid lg:grid-cols-3 gap-4 mb-4">
        <Panel title="Per kategori">{r.categories.map((x) => <Row key={x.category} k={`${x.category || 'Lainnya'} (${x.qty})`} v={rupiah(x.sales)} />)}</Panel>
        <Panel title="Asal pesanan">{r.source.map((x) => <Row key={x.source} k={`${x.source === 'tamu' ? 'Dari HP tamu' : 'Dicatat staf'} (${x.n})`} v={rupiah(x.sales)} />)}
          <p className="text-xs mt-2">Pesanan dari HP mengurangi bolak-balik staf ke meja.</p></Panel>
        <Panel title="Paling lama dibuat">{r.slow.map((x) => <Row key={x.name} k={x.name} v={`${x.minutes} menit`} />)}{!r.slow.length && <p className="text-sm">Belum ada data.</p>}
          {r.unsold.length > 0 && <p className="text-xs mt-3"><b>Tidak terjual sama sekali:</b> {r.unsold.join(', ')}.</p>}</Panel>
      </div>}
      {tab === 'shift' && <Panel title="Shift di periode ini">
        <table className="w-full text-sm"><thead><tr className="text-left text-ink/60"><th className="py-1">Kasir</th><th>Buka</th><th>Tutup</th><th className="text-right">Modal</th><th className="text-right">Seharusnya</th><th className="text-right">Dihitung</th><th className="text-right">Selisih</th></tr></thead>
          <tbody>{r.shifts.map((x) => { const d = x.closed_at ? x.counted_cash - x.expected_cash : null; return (
            <tr key={x.id} className="border-t border-pos"><td className="py-1.5 font-semibold">{x.staff_name}</td><td className="num">{jam(x.opened_at)}</td><td className="num">{x.closed_at ? jam(x.closed_at) : 'buka'}</td>
              <td className="text-right num">{rupiah(x.opening_cash)}</td><td className="text-right num">{x.closed_at ? rupiah(x.expected_cash) : '-'}</td><td className="text-right num">{x.closed_at ? rupiah(x.counted_cash) : '-'}</td>
              <td className={`text-right num font-bold ${d < 0 ? 'text-red-dot' : ''}`}>{d === null ? '-' : d ? rupiah(d) : 'pas'}</td></tr>) })}</tbody></table>
        {!r.shifts.length && <p className="text-sm">Tidak ada shift.</p>}
      </Panel>}
      {tab === 'produk' && <div className="bg-white rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left"><th className="p-3">Produk</th><th className="p-3 text-right">Terjual</th><th className="p-3 text-right">Penjualan</th>{owner && <th className="p-3 text-right">Laba kotor</th>}</tr></thead>
          <tbody>{r.items.map((i) => (
            <tr key={i.name + i.partner} className="border-t border-pos"><td className="p-3">{i.name}{i.partner ? <span className="text-xs"> (tetangga)</span> : ''}</td>
              <td className="p-3 text-right num">{i.qty}</td><td className="p-3 text-right num">{rupiah(i.sales)}</td>
              {owner && <td className="p-3 text-right num">{i.partner ? '-' : rupiah(i.sales - i.cost)}</td>}</tr>
          ))}{!r.items.length && <tr><td className="p-3" colSpan={4}>Belum ada penjualan.</td></tr>}</tbody>
        </table>
      </div>}

      {tab === 'tagihan' && <Panel title="Tagihan selesai" right={owner && <input aria-label="Tanggal" type="date" className="field !w-auto !py-1.5" value={billDay} onChange={(e) => setBillDay(e.target.value)} />}>
        <ul className="text-sm">{bills?.map((b) => (
          <li key={b.id} className="flex justify-between gap-3 py-1.5 border-t border-pos first:border-0">
            <button className="underline text-left" onClick={() => nav(`/pos/tagihan/${b.id}`)}>#{b.id} {b.place}{b.member ? `, ${b.member}` : ''}</button>
            <span className="num shrink-0">{b.paid_at ? jam(b.paid_at) : ''} {b.status === 'void' ? <b className="text-red-dot">Dibatalkan</b> : `${METHOD[b.method] || 'Campuran'} ${rupiah(b.total)}`}</span>
          </li>))}{bills && !bills.length && <li>Belum ada tagihan selesai.</li>}</ul>
      </Panel>}
    </div>
  )
}
