import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CalendarClock, Check, ChefHat, Clock, Grid2x2, Trophy, Users } from 'lucide-react'
import { rupiah, jam } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { TileAvatar } from '../player/ui.jsx'
import { Bars, Panel, Stat, Tabs } from './kit.jsx'

const delta = (a, b) => {
  if (!b) return null
  const d = Math.round(((a - b) / b) * 100)
  return <b className="font-bold">{d >= 0 ? '▲ naik' : '▼ turun'} {Math.abs(d)}%</b>
}
const salam = () => { const h = new Date(Date.now() + 7 * 3600e3).getUTCHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 19 ? 'Selamat sore' : 'Selamat malam' }

export default function Dashboard({ me }) {
  const owner = me.role === 'owner'
  const [period, setPeriod] = useState('hari')
  const { data: d } = usePoll(`/pos/dashboard?period=${period}`, 30000)
  if (!d) return null
  const t = d.sales?.totals
  const must = d.checklist.filter((c) => c.must)
  const left = must.filter((c) => !c.done).length
  const live = [
    ['Meja jalan', `${d.now.running}/${d.now.tables}`, Grid2x2, '/pos/meja', d.now.soon ? `${d.now.soon} hampir habis` : null],
    ['Pesanan menunggu', d.now.pending_orders, ChefHat, '/pos/pesanan', d.now.late ? `${d.now.late} terlambat` : null],
    ['Reservasi sisa hari ini', d.now.reservations, CalendarClock, '/pos/reservasi', d.now.queue ? `${d.now.queue} antre` : null],
    ['Hand perlu disetujui', d.alerts.pending_hands, AlertTriangle, '/pos/game', null],
  ]
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm text-ink/60">{salam()}, {me.name}</p><h1 className="text-4xl font-extrabold leading-tight">Hari ini di venue</h1></div>
        {owner && <Tabs value={period} onChange={setPeriod} items={[['hari', 'Hari ini'], ['kemarin', 'Kemarin'], ['7', '7 hari'], ['bulan', 'Bulan ini']]} />}
      </div>

      {owner && left > 0 && (
        <section className="rounded-2xl bg-felt text-tile p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-2xl font-extrabold">Siap buka</h2><p className="text-sm text-tile/80">{must.length - left} dari {must.length} langkah wajib selesai.</p></div>
            <div className="h-2.5 w-48 rounded-full bg-felt-deep overflow-hidden"><div className="h-full bg-gold" style={{ width: `${((must.length - left) / must.length) * 100}%` }} /></div>
          </div>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-4">{d.checklist.map((c) => (
            <li key={c.key}><Link to={c.to} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${c.done ? 'bg-felt-deep text-tile/70' : 'bg-tile text-ink font-semibold'}`}>
              <span className={`size-5 rounded-full grid place-items-center shrink-0 ${c.done ? 'bg-bamboo' : 'border-2 border-ink/30'}`}>{c.done && <Check size={13} />}</span>
              {c.label}{!c.must && !c.done && <span className="ml-auto text-xs font-normal text-ink/50">bisa nanti</span>}</Link></li>))}</ul>
        </section>
      )}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {live.map(([label, v, Icon, to, warn]) => (
          <Link key={label} to={to} className="rounded-2xl bg-white p-4 hover:shadow-[0_3px_0_var(--color-line)]">
            <div className="flex items-center justify-between text-ink/60"><span className="text-sm">{label}</span><Icon size={18} aria-hidden /></div>
            <p className="font-display text-3xl font-extrabold num mt-1">{v}</p>
            <p className="text-xs font-semibold text-red-dot h-4">{warn}</p>
          </Link>
        ))}
      </section>

      {t && (
        <section className="grid lg:grid-cols-3 gap-3">
          <Stat tone="felt" label="Omzet" value={rupiah(t.total)} sub={<>{t.bills} tagihan, rata-rata {rupiah(t.avg)} {d.week_ago ? <>· {delta(t.total, d.week_ago.total)} dari minggu lalu</> : d.sales.prev ? <>· {delta(t.total, d.sales.prev.total)} dari periode sebelumnya</> : null}</>} />
          <Stat label="Sewa meja" value={rupiah(t.tables)} sub={`${Math.round(t.minutes / 60)} jam main${d.sales.happy_hour ? `, happy hour ${rupiah(d.sales.happy_hour)}` : ''}`} />
          <Stat label="Minuman dan makanan" value={rupiah(t.self + t.other + t.partner)} sub={`Tetangga ${rupiah(t.partner)}`} />
        </section>
      )}

      <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4 items-start">
        <div className="space-y-4">
          {d.sales && d.sales.days > 1 && <Panel title="Omzet per hari"><Bars data={d.sales.series.map((x) => ({ label: x.day.slice(8), value: x.total }))} label="Omzet per hari" /></Panel>}
          {d.sales?.heat && (
            <Panel title="Pemakaian meja" right={<span className="text-sm text-ink/60">rata-rata {d.occupancy}%</span>}>
              <Heat heat={d.sales.heat} />
              {d.busiest.length > 0 && <p className="text-sm mt-2">Paling ramai jam {d.busiest.map((b) => `${String(b.hour).padStart(2, '0')}.00`).join(', ')}.</p>}
            </Panel>
          )}
          {d.sales && (
            <Panel title="Menu terlaris">
              <ol className="text-sm">{d.sales.items.slice(0, 6).map((i, k) => <li key={i.name} className="flex justify-between py-1.5 border-t border-pos first:border-0"><span><b className="num mr-2 text-ink/50">{k + 1}</b>{i.name}</span><span className="num">{i.qty}x, {rupiah(i.sales)}</span></li>)}</ol>
              {!d.sales.items.length && <p className="text-sm text-ink/60">Belum ada penjualan.</p>}
            </Panel>
          )}
        </div>
        <div className="space-y-4">
          <Panel title="Peringkat malam ini" right={<Link to="/pos/game" className="text-sm underline">Game</Link>}>
            <p className="text-sm text-ink/60 mb-2">{d.games.games} game selesai, {d.games.players} pemain.</p>
            <ol className="space-y-1">{d.board.map((r) => <li key={r.member_id} className="flex items-center gap-2"><b className="num w-5">{r.rank}</b><TileAvatar id={r.avatar} size={22} /><span className="flex-1 truncate">{r.nickname}</span><b className="num">{r.points}</b></li>)}</ol>
            {!d.board.length && <p className="text-sm">Belum ada skor malam ini.</p>}
          </Panel>
          {d.next_event && (
            <Link to={`/pos/acara/${d.next_event.id}`} className="block rounded-2xl bg-gold p-4">
              <p className="text-sm font-semibold flex items-center gap-1.5"><Trophy size={16} /> Acara berikutnya</p>
              <p className="font-display text-xl font-extrabold">{d.next_event.name}</p>
              <p className="text-sm">{new Date(d.next_event.starts_at).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })}, {d.next_event.players} pendaftar</p>
            </Link>
          )}
          <Panel title="Staf hari ini" right={<Link to="/pos/staf" className="text-sm underline">Absen</Link>}>
            <ul className="text-sm space-y-1">{d.staff.map((s, i) => <li key={i} className="flex justify-between"><span className="flex items-center gap-1.5"><Users size={14} /> {s.name}</span><span className="num text-ink/70"><Clock size={12} className="inline" /> {jam(s.clock_in)}{s.clock_out ? `-${jam(s.clock_out)}` : ', masih di venue'}</span></li>)}</ul>
            {!d.staff.length && <p className="text-sm text-ink/60">Belum ada yang absen masuk.</p>}
          </Panel>
          {owner && (d.alerts.low_stock > 0 || d.vouchers > 0) && (
            <Panel title="Catatan">
              <ul className="text-sm space-y-1">
                {d.alerts.low_stock > 0 && <li><Link to="/pos/menu" className="underline">{d.alerts.low_stock} menu stoknya menipis</Link></li>}
                {d.vouchers > 0 && <li>{d.vouchers} voucher member masih aktif</li>}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  )
}

// Peta panas: baris hari, kolom jam (mulai dari jam pergantian hari usaha).
export function Heat({ heat, cutoff = 4 }) {
  const rows = heat.slice(-14)
  const cols = Array.from({ length: 24 }, (_, i) => (i + cutoff) % 24)
  const tone = (v) => v >= 80 ? 'bg-jade-deep' : v >= 50 ? 'bg-jade' : v >= 25 ? 'bg-jade/55' : v > 0 ? 'bg-jade/20' : 'bg-pos'
  return (
    <div className="overflow-x-auto">
      <table className="text-[10px] border-separate border-spacing-[2px]" aria-label="Persen meja terpakai per jam">
        <thead><tr><th />{cols.map((h, i) => <th key={i} className="font-normal text-ink/60 w-5">{i % 3 === 0 ? h : ''}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.day}><th className="font-normal text-ink/60 pr-1 text-right whitespace-nowrap">{r.day.slice(5)}</th>
            {r.hours.map((v, i) => <td key={i} title={`${r.day} jam ${cols[i]}: ${v}%`} className={`size-5 rounded ${tone(v)}`} />)}</tr>))}</tbody>
      </table>
      <p className="flex items-center gap-2 text-xs text-ink/60 mt-1">Sepi <span className="size-3 rounded bg-pos" /><span className="size-3 rounded bg-jade/20" /><span className="size-3 rounded bg-jade/55" /><span className="size-3 rounded bg-jade" /><span className="size-3 rounded bg-jade-deep" /> Penuh</p>
    </div>
  )
}
