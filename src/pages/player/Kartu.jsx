import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import QRCode from 'qrcode'
import { Clock, Gift, Ticket } from 'lucide-react'
import { durasi, post, rupiah, tanggal } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Felt, TileAvatar, Wordmark } from './ui.jsx'

const TIER_BG = { gold: 'bg-gold text-ink', silver: 'bg-[#D7DEE3] text-ink', member: 'bg-tile-dim text-ink' }

export default function Kartu() {
  const nav = useNavigate()
  const { data: w, error, reload } = usePoll('/member/wallet', 30000)
  const [qr, setQr] = useState('')
  const [ask, setAsk] = useState(null)
  const [got, setGot] = useState(null)
  const [msg, setMsg] = useState('')
  async function redeem(r) {
    setMsg('')
    try { const x = await post('/member/redeem', { reward_id: r.id }); setGot(x); setAsk(null); reload() } catch (e) { setMsg(e.message) }
  }
  const [tab, setTab] = useState('deposit')
  useEffect(() => { if (error?.status === 401) nav('/masuk?next=/kartu', { replace: true }) }, [error, nav])
  useEffect(() => { if (w?.member_code) QRCode.toDataURL(w.member_code, { width: 360, margin: 1, color: { dark: '#2A1512', light: '#FFFDF2' } }).then(setQr) }, [w?.member_code])
  if (!w) return <Felt nav={false}><Wordmark /></Felt>
  const t = w.tier
  const goal = t.next ? t.spend + t.next.need : t.spend
  return (
    <Felt>
      <Wordmark size="text-2xl" />
      <section className="tile mt-4 p-5" aria-label="Kartu member">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3"><TileAvatar id={w.avatar} size={38} /><div><p className="font-display text-2xl font-extrabold leading-tight">{w.nickname}</p><p className="text-sm">{w.name}</p></div></div>
          <span className={`rounded-full px-3 py-1 text-sm font-bold ${TIER_BG[t.key]}`}>{t.name}</span>
        </div>
        <div className="mt-4 flex items-center gap-4">
          {qr && <img src={qr} alt={`QR kode member ${w.member_code}`} className="w-32 h-32 rounded-lg" />}
          <div>
            <p className="text-sm">Kode member</p>
            <p className="font-display text-3xl font-extrabold tracking-[0.18em] num">{w.member_code}</p>
            <p className="text-xs mt-1">Tunjukkan ke kasir untuk bayar dengan deposit, kumpulkan poin, atau tukar hadiah.</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 mt-7">
        <div className="col-span-2 rounded-2xl bg-felt-deep p-3"><p className="text-xs text-tile/80">Saldo deposit</p><p className="font-display text-2xl font-extrabold num mt-1">{rupiah(w.balance)}</p></div>
        <div className="rounded-2xl bg-felt-deep p-3"><p className="text-xs text-tile/80">Jam main</p><p className="font-display text-lg font-extrabold num mt-1">{durasi(w.hours)}</p></div>
        <div className="rounded-2xl bg-felt-deep p-3"><p className="text-xs text-tile/80">Poin</p><p className="font-display text-lg font-extrabold num mt-1 text-gold">{w.points}</p></div>
      </div>

      {(got || w.vouchers.some((v) => v.usable)) && (
        <section className="mt-6">
          <h2 className="text-xl font-bold mb-2 flex items-center gap-2"><Ticket size={20} aria-hidden /> Voucher kamu</h2>
          {got && <p role="status" className="rounded-xl bg-gold text-ink px-3 py-2 text-sm font-semibold mb-2">{got.kind === 'jam' ? `${got.name} masuk ke saldo jam main.` : `Voucher ${got.name} siap. Tunjukkan kode ${got.code} ke kasir.`}</p>}
          <ul className="space-y-2">{w.vouchers.filter((v) => v.usable).map((v) => (
            <li key={v.id} className="flex items-center gap-3 rounded-xl bg-tile text-ink p-3">
              <span className="flex-1"><b className="block">{v.name}</b>{v.expires_at && <span className="text-xs">Berlaku sampai {tanggal(v.expires_at)}</span>}</span>
              <b className="font-display text-xl tracking-widest num">{v.code}</b>
            </li>))}</ul>
        </section>
      )}

      <section className="mt-4 rounded-2xl bg-felt-deep p-4">
        <p className="text-sm">Belanja {w.rules.window_days} hari terakhir <b className="num">{rupiah(t.spend)}</b></p>
        <div className="h-2.5 rounded-full bg-felt mt-2 overflow-hidden"><div className="h-full bg-gold" style={{ width: `${goal ? Math.min(100, (t.spend / goal) * 100) : 100}%` }} /></div>
        <p className="text-sm mt-2">{t.next ? `Belanja ${rupiah(t.next.need)} lagi untuk naik ke ${t.next.name}, diskon ${t.next.disc}% sewa meja dan minuman.` : `Kamu di tier tertinggi. Diskon ${t.disc}% sewa meja dan minuman.`}</p>
        {t.disc > 0 && t.next && <p className="text-xs mt-1 text-tile/75">Sekarang diskon {t.disc}%.</p>}
      </section>

      <section className="mt-7">
        <h2 className="text-xl font-bold mb-2">Tukar poin</h2>
        <ul className="space-y-2">{w.rewards.map((r) => {
          const ok = w.points >= r.points
          return (
            <li key={r.id} className={`flex items-center gap-3 rounded-xl p-3 ${ok ? 'bg-tile text-ink' : 'bg-felt-deep'}`}>
              <Gift size={20} className={ok ? 'text-red-dot' : 'text-tile/60'} aria-hidden />
              <span className="flex-1">{r.name}</span>
              {ok ? <button onClick={() => setAsk(r)} className="btn btn-main py-1.5 text-sm">Tukar {r.points}</button> : <b className="num text-sm">kurang {r.points - w.points} poin</b>}
            </li>)
        })}</ul>
        {ask && (
          <div className="mt-3 rounded-2xl bg-tile text-ink p-4" role="dialog" aria-label="Konfirmasi tukar poin">
            <p className="font-semibold">Tukar {ask.points} poin dengan {ask.name}?</p>
            <p className="text-sm">{ask.kind === 'jam' ? 'Jam main langsung masuk ke saldo jam kamu.' : 'Kamu dapat kode voucher, berlaku 30 hari. Tunjukkan ke kasir saat bayar.'}</p>
            <div className="flex gap-2 mt-3"><button onClick={() => redeem(ask)} className="btn btn-main flex-1">Tukar</button><button onClick={() => setAsk(null)} className="btn btn-soft">Batal</button></div>
          </div>
        )}
        {msg && <p role="alert" className="mt-2 rounded-xl bg-red-dot text-white px-3 py-2 text-sm font-semibold">{msg}</p>}
        <p className="text-xs text-tile/75 mt-2">Poin dari belanja (1 poin tiap {rupiah(w.rules.points_per_rp)}), datang ke venue (+{w.rules.points_visit}), dan jam main (+{w.rules.points_per_hour} per jam). Tidak pernah dari skor atau kemenangan.</p>
      </section>

      {w.packs?.length > 0 && (
        <section className="mt-7">
          <h2 className="text-xl font-bold mb-2 flex items-center gap-2"><Clock size={20} aria-hidden /> Paket jam main</h2>
          <ul className="grid grid-cols-2 gap-2">{w.packs.map((p) => (
            <li key={p.id} className="rounded-2xl bg-felt-deep p-3"><b className="block">{p.name}</b><span className="num text-lg font-extrabold">{rupiah(p.price)}</span>{p.bonus_points > 0 && <span className="block text-xs text-gold">bonus {p.bonus_points} poin</span>}</li>))}</ul>
          <p className="text-xs text-tile/75 mt-2">Beli di kasir. Jam main dipakai untuk bayar sewa meja, berlaku di semua tipe meja sesuai tarif saat main.</p>
        </section>
      )}

      <section className="mt-7">
        <div className="flex gap-2 mb-2" role="tablist">{[['deposit', 'Deposit'], ['jam', 'Jam main'], ['poin', 'Poin']].map(([k, l]) =>
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-tile text-ink' : 'bg-felt-deep text-tile/85'}`}>{l}</button>)}</div>
        <ul className="divide-y divide-tile/15">
          {({ deposit: w.moves, jam: w.hour_moves, poin: w.point_moves }[tab]).map((x) => {
            const v = tab === 'deposit' ? x.amount : tab === 'jam' ? x.minutes : x.points
            return <li key={x.id} className="flex justify-between py-2.5 text-sm"><span>{x.label}<br /><span className="text-tile/70">{tanggal(x.at)}</span></span>
              <b className={`num ${v > 0 ? 'text-gold' : ''}`}>{v > 0 ? '+' : v < 0 ? '-' : ''}{tab === 'deposit' ? rupiah(Math.abs(v)) : tab === 'jam' ? durasi(Math.abs(v)) : Math.abs(v)}</b></li>
          })}
          {!({ deposit: w.moves, jam: w.hour_moves, poin: w.point_moves }[tab]).length && <li className="py-2.5 text-sm text-tile/75">Belum ada.</li>}
        </ul>
        <p className="text-xs text-tile/75 mt-3">Deposit hanya untuk membayar di Huhu Haha, tidak bisa dipindah ke member lain. Isi maksimal saldo {rupiah(w.rules.deposit_max)}. Bonus {w.rules.bonus_pct}% untuk isi {rupiah(w.rules.bonus_from)} ke atas.</p>
      </section>
    </Felt>
  )
}
