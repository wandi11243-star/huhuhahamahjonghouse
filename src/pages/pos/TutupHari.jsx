import { useState } from 'react'
import { Lock, Printer, Unlock } from 'lucide-react'
import { post, rupiah, jam, tanggal } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Err, Field, MoneyInput, Ok, Panel, Receipt, Row, Title, printNow, useAct } from './kit.jsx'
import { ShiftCard } from './Staf.jsx'

const NOTES = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500]
const REF = { tagihan: 'Penjualan tunai', topup: 'Isi deposit tunai', refund: 'Pengembalian deposit', pembelian: 'Belanja bahan', biaya: 'Biaya',
  setor_tetangga: 'Setor tetangga', modal: 'Setor modal', prive: 'Ambil pemilik', pindah: 'Pindah ke atau dari bank', pendapatan: 'Pendapatan lain',
  batal_tagihan: 'Batal tagihan', selisih_kas: 'Selisih kas', manual: 'Jurnal manual' }
const METHOD = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer', edc: 'Kartu EDC', deposit: 'Deposit', jam: 'Jam main', dp: 'DP reservasi' }

export default function TutupHari({ me }) {
  const owner = me.role === 'owner'
  const [day, setDay] = useState(me.today)
  const { data: p, reload } = usePoll(`/pos/finance/close?day=${day}`, 0)
  const { data: s } = usePoll('/pos/settings', 0)
  const { data: history, reload: rh } = usePoll(owner ? '/pos/finance/closes' : null, 0)
  const [count, setCount] = useState({})
  const [manual, setManual] = useState('')
  const [qris, setQris] = useState('')
  const [note, setNote] = useState('')
  const [err, act] = useAct()
  const [msg, setMsg] = useState('')
  if (!p) return <Title>Tutup hari</Title>
  const counted = manual !== '' ? +manual : NOTES.reduce((a, n) => a + n * (+count[n] || 0), 0)
  const hasCount = manual !== '' || Object.values(count).some((v) => v !== '' && v !== undefined)
  const diff = counted - p.cash_system
  const todayNet = p.cash_moves.reduce((a, m) => a + m.masuk - m.keluar, 0)
  const closed = !!p.record?.closed
  const t = p.sales.totals
  const rec = closed ? p.record : null
  const z = [
    ['Tagihan lunas', String(t.bills)], ['Sewa meja', rupiah(t.tables)], ['Minuman', rupiah(t.self)], ['Lain-lain', rupiah(t.other)],
    ['Makanan tetangga', rupiah(t.partner)], ['Diskon', rupiah(-t.discount)], '-', ['OMZET', rupiah(t.total), true], '-',
    ...p.sales.by_method.map((m) => [METHOD[m.method] || m.method, rupiah(m.amount)]),
    '-', ['Isi deposit', rupiah(p.sales.deposit.topup)], ['Bonus deposit', rupiah(p.sales.deposit.bonus)],
    '-', ['Kas menurut sistem', rupiah(rec?.cash_system ?? p.cash_system)], ...(rec ? [['Kas dihitung', rupiah(rec.cash_counted)], ['Selisih', rupiah(rec.cash_counted - rec.cash_system), true],
      ['QRIS sistem', rupiah(rec.qris_system)], ['QRIS di aplikasi', rupiah(rec.qris_counted)]] : []),
    ...(p.sales.voids.n ? [['Dibatalkan', `${p.sales.voids.n}, ${rupiah(p.sales.voids.total)}`]] : []),
  ]
  const close = () => act(async () => {
    if (p.running.length || p.open_bills.length) { if (!confirm('Masih ada meja jalan atau tagihan belum dibayar. Tetap tutup hari? Tagihan itu akan masuk hari berikutnya.')) return }
    await post('/pos/finance/close', { day, cash_counted: counted, qris_counted: qris === '' ? p.qris_system : +qris, note })
    setMsg('Hari ditutup. Transaksi baru akan masuk hari usaha berikutnya setelah jam pergantian hari.'); reload(); rh && rh()
  })
  return (
    <>
      <Title sub={`Hari usaha ${day}. Pergantian hari jam ${String(s?.day_cutoff ?? 4).padStart(2, '0')}.00.`}
        right={owner && <input aria-label="Hari usaha" type="date" className="field !w-auto" value={day} max={me.today} onChange={(e) => { setDay(e.target.value); setMsg('') }} />}>Tutup hari</Title>
      <Err>{err}</Err><Ok>{msg}</Ok>
      {!closed && (p.running.length > 0 || p.open_bills.length > 0) && <div className="rounded-xl border-2 border-gold bg-gold/15 p-3 text-sm mb-4">
        <b>Selesaikan dulu sebelum menutup.</b>
        {p.running.length > 0 && <p>Meja masih jalan: {p.running.map((r) => `${r.name} sejak ${jam(r.started_at)}`).join(', ')}.</p>}
        {p.open_bills.length > 0 && <p>Tagihan belum dibayar: {p.open_bills.map((b) => `#${b.id} ${b.place} ${rupiah(b.total)}`).join(', ')}.</p>}
      </div>}

      {p.open_shifts?.length > 0 && <div className="rounded-xl bg-white p-3 text-sm mb-4">Shift masih terbuka: {p.open_shifts.map((x) => `${x.staff_name} sejak ${jam(x.opened_at)}`).join(', ')}. Sebaiknya setiap kasir menutup shift dulu.</div>}
      <div className="grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-4">
        <div className="space-y-4">
          {day === me.today && <ShiftCard />}
          <Panel title="Uang tunai di laci">
            <Row k="Saldo laci sebelum hari ini" v={rupiah(p.cash_system - todayNet)} muted />
            {p.cash_moves.map((m) => <Row key={m.ref_type} k={REF[m.ref_type] || m.ref_type} v={rupiah(m.masuk - m.keluar)} />)}
            <Row k="Seharusnya ada di laci" v={rupiah(closed ? rec.cash_system : p.cash_system)} strong />
            {!closed && <>
              <h3 className="font-bold mt-4 mb-2">Hitung uang</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{NOTES.map((n) => (
                <label key={n} className="text-sm"><span className="num">{n >= 1000 ? `${n / 1000}rb` : n}</span>
                  <input aria-label={`Lembar ${n}`} className="field num" inputMode="numeric" placeholder="0" value={count[n] ?? ''} onChange={(e) => { setManual(''); setCount({ ...count, [n]: e.target.value.replace(/\D/g, '') }) }} /></label>))}</div>
              <Field label="Atau ketik total langsung"><MoneyInput label="Total uang di laci" value={manual} onChange={setManual} placeholder={rupiah(counted)} /></Field>
              {hasCount && <p className={`mt-3 rounded-xl p-3 font-bold ${diff === 0 ? 'bg-bamboo/15' : 'bg-red-dot/10 text-red-dot'}`}>
                Dihitung {rupiah(counted)}. {diff === 0 ? 'Pas.' : diff > 0 ? `Lebih ${rupiah(diff)}.` : `Kurang ${rupiah(-diff)}.`}</p>}
            </>}
            {closed && <><Row k="Dihitung saat tutup" v={rupiah(rec.cash_counted)} /><Row k="Selisih" v={rupiah(rec.cash_counted - rec.cash_system)} strong /></>}
          </Panel>
          <Panel title="QRIS">
            <Row k="QRIS menurut sistem (bayar dan isi deposit)" v={rupiah(p.qris_system)} />
            {!closed ? <Field label="Total di aplikasi bank atau QRIS hari ini" hint="Buka mutasi di aplikasi, jumlahkan uang masuk hari ini.">
              <MoneyInput label="Total QRIS di aplikasi" value={qris} onChange={setQris} placeholder={rupiah(p.qris_system)} /></Field>
              : <Row k="Di aplikasi saat tutup" v={rupiah(rec.qris_counted)} />}
            {!closed && qris !== '' && +qris !== p.qris_system && <p className="text-sm text-red-dot font-semibold mt-2">Beda {rupiah(+qris - p.qris_system)}. Cocokkan transaksi satu per satu sebelum tutup.</p>}
          </Panel>
          {!closed ? <Panel title="Tutup">
            <Field label="Catatan" hint="Wajib diisi bila ada selisih."><textarea className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <button disabled={!hasCount || (diff !== 0 && note.trim().length < 3)} className="btn btn-main w-full mt-3" onClick={close}><Lock size={17} /> Tutup hari {day}</button>
            <p className="text-xs mt-2">Setelah ditutup, transaksi hari ini terkunci. Selisih kas dicatat ke akun selisih kas. Hanya pemilik yang bisa membuka kembali.</p>
          </Panel> : <Panel title="Sudah ditutup">
            <p className="text-sm">Ditutup {rec.staff_name} pada {tanggal(rec.at)} {jam(rec.at)}.{rec.note ? ` Catatan: ${rec.note}` : ''}</p>
            {owner && <button className="btn btn-soft mt-3" onClick={() => act(async () => { if (!confirm(`Buka kembali hari ${day}? Transaksi bisa ditambah lagi.`)) return; await post('/pos/finance/reopen', { day }); setMsg('Hari dibuka kembali.'); reload(); rh() })}><Unlock size={16} /> Buka kembali</button>}
          </Panel>}
        </div>
        <div className="space-y-4">
          <Panel title="Laporan tutup hari" right={<button className="btn btn-soft py-1.5" onClick={printNow}><Printer size={16} /> Cetak</button>}>
            {z.map((r, i) => r === '-' ? <hr key={i} className="my-1 border-pos" /> : <Row key={i} k={r[0]} v={r[1]} strong={r[2]} />)}
          </Panel>
          <Receipt hidden s={s} title={`TUTUP HARI ${day}`} meta={[closed ? `Ditutup ${rec.staff_name}, ${tanggal(rec.at)} ${jam(rec.at)}` : 'Belum ditutup']} rows={z} />
          {owner && history?.length > 0 && <Panel title="Riwayat tutup hari">
            <ul className="text-sm">{history.map((h) => (
              <li key={h.day} className="flex justify-between py-1.5 border-t border-pos first:border-0">
                <button className="underline" onClick={() => setDay(h.day)}>{h.day}</button>
                <span className={`num ${h.cash_counted - h.cash_system ? 'text-red-dot font-semibold' : ''}`}>{h.closed ? `selisih ${rupiah(h.cash_counted - h.cash_system)}` : 'dibuka lagi'}</span></li>))}</ul>
          </Panel>}
        </div>
      </div>
    </>
  )
}
