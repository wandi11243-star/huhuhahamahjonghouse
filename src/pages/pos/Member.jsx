import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Gift, Printer, Ticket, UserPlus } from 'lucide-react'
import { post, rupiah, tanggal, jam, durasi } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { TileAvatar } from '../player/ui.jsx'
import { Err, Field, Modal, MoneyInput, Ok, Pill, Receipt, Stat, Tabs, TierChip, Title, printNow, useAct } from './kit.jsx'

const KIND = { topup: 'Isi deposit', bonus: 'Bonus', bayar: 'Bayar', refund: 'Pengembalian', batal: 'Batal tagihan' }

export default function Member({ me }) {
  const { id } = useParams()
  return id ? <Detail id={id} me={me} /> : <List me={me} />
}

function List({ me }) {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('baru')
  const { data, reload } = usePoll(`/pos/members?q=${encodeURIComponent(q)}${sort === 'main' ? '&sort=main' : ''}`, 0)
  const [adding, setAdding] = useState(false)
  const rows = data || []
  const sum = (k) => rows.reduce((a, m) => a + (m[k] || 0), 0)
  return (
    <>
      <Title right={<button className="btn btn-main" onClick={() => setAdding(true)}><UserPlus size={17} /> Daftarkan member</button>}>Member</Title>
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Stat label="Member" value={rows.length} sub={`${rows.filter((m) => m.tag).length} punya gantungan NFC`} />
        <Stat label="Saldo deposit beredar" value={rupiah(sum('balance'))} sub="Titipan, bukan omzet" />
        <Stat label="Jam main prabayar" value={durasi(sum('hours'))} />
        <Stat label="Poin beredar" value={sum('points').toLocaleString('id-ID')} />
      </section>
      <div className="flex flex-wrap gap-2 mb-3">
        <input aria-label="Cari member" className="field max-w-sm" placeholder="Cari nama, nomor HP, atau kode kartu" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex gap-1 rounded-xl bg-white p-1">{[['baru', 'Terbaru'], ['main', 'Paling sering main']].map(([k, l]) => <button key={k} onClick={() => setSort(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${sort === k ? 'bg-felt text-tile' : ''}`}>{l}</button>)}</div>
      </div>
      <div className="bg-white rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink/60"><th className="p-3">Member</th><th className="p-3">Kode</th><th className="p-3">Tier</th><th className="p-3 text-right">Deposit</th><th className="p-3 text-right">Jam main</th><th className="p-3 text-right">Poin</th><th className="p-3 text-right">Game</th><th className="p-3 text-right">Terakhir main</th></tr></thead>
          <tbody>{rows.map((m) => (
            <tr key={m.id} className="border-t border-pos hover:bg-pos/50 cursor-pointer" onClick={() => nav(`/pos/member/${m.id}`)}>
              <td className="p-3"><div className="flex items-center gap-2"><TileAvatar id={m.avatar} size={26} /><span><b>{m.nickname}</b>{m.blocked ? <Pill tone="red">diblokir</Pill> : null}<span className="block text-xs text-ink/60">{m.name}, {m.phone}</span></span></div></td>
              <td className="p-3 num">{m.member_code}</td><td className="p-3"><TierChip tier={m.tier} /></td>
              <td className="p-3 text-right num">{rupiah(m.balance)}</td><td className="p-3 text-right num">{durasi(m.hours)}</td><td className="p-3 text-right num">{m.points}</td>
              <td className="p-3 text-right num">{m.games}</td><td className="p-3 text-right">{m.last_play ? tanggal(m.last_play) : '-'}</td>
            </tr>
          ))}</tbody>
        </table>
        {data && !rows.length && <p className="p-4 text-sm text-ink/60">Tidak ada member yang cocok.</p>}
      </div>
      {adding && <Daftar onClose={() => setAdding(false)} onDone={(id) => { setAdding(false); reload(); nav(`/pos/member/${id}`) }} />}
    </>
  )
}

function Daftar({ onClose, onDone }) {
  const [f, setF] = useState({ name: '', nickname: '', phone: '', pin: '', agreed: false })
  const [err, act] = useAct()
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  return (
    <Modal title="Daftarkan member" onClose={onClose}>
      <Err>{err}</Err>
      <div className="space-y-3">
        <Field label="Nama lengkap"><input className="field" value={f.name} onChange={set('name')} /></Field>
        <Field label="Nama panggilan di ranking"><input className="field" maxLength={16} value={f.nickname} onChange={set('nickname')} /></Field>
        <Field label="Nomor HP"><input className="field num" inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="PIN 6 angka, diketik sendiri oleh tamu" hint="PIN dipakai untuk masuk aplikasi dan membayar dengan deposit.">
          <input className="field num tracking-widest" type="password" inputMode="numeric" maxLength={6} value={f.pin} onChange={set('pin')} /></Field>
        <label className="flex gap-3 rounded-xl bg-tile-dim p-3 text-sm"><input type="checkbox" className="mt-1 size-5 accent-[#138A3F]" checked={f.agreed} onChange={set('agreed')} />
          <span>Tamu berusia 18 tahun ke atas dan setuju aturan rumah: bermain tanpa taruhan, skor dan poin tidak bisa ditukar uang, deposit hanya untuk membayar di Huhu Haha.</span></label>
        <button className="btn btn-main w-full" onClick={() => act(async () => { const r = await post('/pos/members', f); onDone(r.id) })}>Daftarkan</button>
      </div>
    </Modal>
  )
}

function Detail({ id, me }) {
  const nav = useNavigate()
  const { data: m, reload } = usePoll(`/pos/members/${id}`, 0)
  const { data: s } = usePoll('/pos/settings', 0)
  const [tab, setTab] = useState('deposit')
  const [err, act] = useAct()
  const [msg, setMsg] = useState('')
  const [top, setTop] = useState({ amount: '', method: 'tunai' })
  const [receipt, setReceipt] = useState(null)
  const [refund, setRefund] = useState(null)
  const [tagUrl, setTagUrl] = useState('')
  const owner = me.role === 'owner'
  const money = me.role !== 'floor'
  const { data: rewards } = usePoll('/pos/rewards', 0)
  if (!m) return null
  const bonus = +top.amount >= m.rules.bonus_from ? Math.round((+top.amount * m.rules.bonus_pct) / 100) : 0
  const doTopup = () => act(async () => {
    const r = await post(`/pos/members/${id}/topup`, { amount: +top.amount, method: top.method })
    setReceipt(r); setTop({ amount: '', method: 'tunai' }); setMsg(`Deposit ${rupiah(r.amount)} masuk${r.bonus ? `, bonus ${rupiah(r.bonus)}` : ''}.`); reload()
  })
  return (
    <>
      <Title right={<button className="btn btn-soft" onClick={() => nav('/pos/member')}><ArrowLeft size={16} /> Semua member</button>}
        sub={<span className="flex flex-wrap gap-1.5 items-center"><TierChip tier={m.tier} /><span className="num">{m.member_code}, {m.name}, {m.phone}</span>{m.blocked ? <Pill tone="red">diblokir</Pill> : null}</span>}>
        <span className="flex items-center gap-3"><TileAvatar id={m.avatar} size={40} />{m.nickname}</span></Title>
      <Err>{err}</Err><Ok>{msg}</Ok>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat tone="felt" label="Saldo deposit" value={rupiah(m.balance)} />
        <Stat label="Jam main" value={durasi(m.hours)} sub={`${m.vouchers.length} voucher aktif`} />
        <Stat label="Poin loyalty" value={m.points} />
        <Stat label={`Belanja ${s?.tier_window_days || 90} hari`} value={rupiah(m.tier.spend)} sub={m.tier.next ? `Kurang ${rupiah(m.tier.next.need)} ke ${m.tier.next.name}` : 'Tier tertinggi'} />
      </div>
      <div className="grid xl:grid-cols-2 gap-4 mt-4 items-start">
      <div className="space-y-4">

      {money && <section className="rounded-2xl bg-white p-4 space-y-2">
        <h3 className="font-bold text-lg">Isi deposit</h3>
        <div className="flex flex-wrap gap-1.5">{[100000, 200000, 500000, 1000000].map((v) => <button key={v} className="btn btn-soft py-1.5 text-sm num" onClick={() => setTop({ ...top, amount: String(v) })}>{rupiah(v)}</button>)}</div>
        <div className="grid grid-cols-2 gap-2">
          <MoneyInput label="Nominal isi deposit" value={top.amount} onChange={(v) => setTop({ ...top, amount: v })} placeholder="Nominal" />
          <div className="grid grid-cols-3 gap-1">{[['tunai', 'Tunai'], ['qris', 'QRIS'], ['transfer', 'Transfer']].map(([k, t]) => <button key={k} onClick={() => setTop({ ...top, method: k })} className={`btn ${top.method === k ? 'btn-main' : 'btn-soft'}`}>{t}</button>)}</div>
        </div>
        <p className="text-xs">Minimal {rupiah(m.rules.min)}. Saldo maksimal {rupiah(m.rules.max)}. Bonus {m.rules.bonus_pct}% untuk isi {rupiah(m.rules.bonus_from)} ke atas.{bonus > 0 && <b> Bonus kali ini {rupiah(bonus)}.</b>}</p>
        <button disabled={!top.amount} className="btn btn-main w-full" onClick={doTopup}>Terima {top.amount ? rupiah(+top.amount) : ''} dan isi deposit</button>
        {receipt && <div className="flex items-start gap-3">
          <Receipt s={s} title="ISI DEPOSIT" meta={[`${tanggal(receipt.at)} ${jam(receipt.at)}`, `Member ${receipt.nickname} (${m.member_code})`]}
            rows={[['Isi deposit', rupiah(receipt.amount)], ...(receipt.bonus ? [['Bonus', rupiah(receipt.bonus)]] : []), ['Dibayar', { qris: 'QRIS', transfer: 'Transfer' }[receipt.method] || 'Tunai'], '-', ['Saldo sekarang', rupiah(receipt.balance), true], ['Hanya untuk membayar di sini, tidak bisa dipindah atau ditukar uang.', '']]} />
          <button className="btn btn-soft" onClick={printNow}><Printer size={16} /> Cetak</button></div>}
      </section>}
      {money && <Hours m={m} onDone={(t) => { setMsg(t); reload() }} />}
      <Redeem m={m} rewards={rewards || []} onDone={(t) => { setMsg(t); reload() }} />
      {owner && <GiveVoucher m={m} onDone={(t) => { setMsg(t); reload() }} />}
      </div>
      <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {owner && <button className="btn btn-soft" onClick={() => setRefund({ amount: '', method: 'tunai', reason: '' })}>Kembalikan dana</button>}
        {owner && <button className="btn btn-soft" onClick={() => { const v = prompt('Koreksi poin, misalnya 20 atau -10'); if (v) { const note = prompt('Alasan koreksi'); if (note) act(async () => { await post(`/pos/members/${id}/points`, { points: +v, note }); reload() }) } }}>Koreksi poin</button>}
        <button className="btn btn-soft" onClick={() => { const pin = prompt(`PIN baru 6 angka untuk ${m.nickname}. Cek identitas tamu dulu.`); if (pin) act(async () => { await post(`/pos/members/${id}/pin`, { pin }); setMsg('PIN diatur ulang.') }) }}>Atur ulang PIN</button>
        <button className="btn btn-soft" onClick={() => act(async () => { const r = m.tag ? { code: m.tag } : await post(`/pos/members/${id}/tag`); setTagUrl(`${location.origin}/k/${r.code}`); reload() })}>{m.tag ? 'Gantungan NFC' : 'Hubungkan gantungan NFC'}</button>
        {owner && <button className="btn btn-soft text-red-dot" onClick={() => { const reason = m.blocked ? '' : prompt('Alasan blokir'); if (m.blocked || reason) act(async () => { await post(`/pos/members/${id}/block`, { blocked: !m.blocked, reason }); reload() }) }}>{m.blocked ? 'Buka blokir' : 'Blokir'}</button>}
      </div>
      {tagUrl && <div className="mt-2 text-sm"><p>Tulis alamat ini ke tag NFC:</p><p className="field num break-all select-all">{tagUrl}</p>
        {'NDEFReader' in window && <button className="btn btn-main mt-2" onClick={() => act(async () => { await new window.NDEFReader().write({ records: [{ recordType: 'url', data: tagUrl }] }); setMsg('Gantungan ditulis.') })}>Tempel gantungan untuk menulis</button>}</div>}
      {refund && <div className="mt-3 rounded-xl border-2 border-red-dot p-3 space-y-2">
        <h3 className="font-bold">Kembalikan dana deposit</h3>
        <p className="text-xs">Hanya ke pemilik akun, dengan bukti identitas. Tercatat di log dan pembukuan.</p>
        <MoneyInput label="Nominal pengembalian" value={refund.amount} onChange={(v) => setRefund({ ...refund, amount: v })} placeholder={`Maksimal ${rupiah(m.balance)}`} />
        <div className="grid grid-cols-2 gap-1">{[['tunai', 'Dari kas tunai'], ['bank', 'Transfer bank']].map(([k, t]) => <button key={k} onClick={() => setRefund({ ...refund, method: k })} className={`btn ${refund.method === k ? 'btn-main' : 'btn-soft'}`}>{t}</button>)}</div>
        <input aria-label="Alasan pengembalian" className="field" placeholder="Alasan" value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} />
        <button className="btn btn-red w-full" onClick={() => act(async () => { await post(`/pos/members/${id}/refund`, { ...refund, amount: +refund.amount }); setRefund(null); setMsg('Dana dikembalikan.'); reload() })}>Kembalikan dana</button>
      </div>}

      <section className="bg-white rounded-2xl p-4"><Tabs value={tab} onChange={setTab} items={[['deposit', 'Deposit'], ['jam', 'Jam main'], ['poin', 'Poin'], ['voucher', 'Voucher'], ['tagihan', 'Tagihan']]} />
      {tab === 'deposit' && <ul className="text-sm">{m.moves.map((x) => <li key={x.id} className="flex justify-between py-1.5 border-t border-pos"><span>{tanggal(x.at)} {jam(x.at)}, {KIND[x.kind]}{x.method ? ` ${x.method === 'qris' ? 'QRIS' : x.method}` : ''}{x.bill_id ? ` #${x.bill_id}` : ''}{x.note ? `, ${x.note}` : ''}</span><b className="num">{x.amount > 0 ? '+' : ''}{rupiah(x.amount)}</b></li>)}{!m.moves.length && <li>Belum ada.</li>}</ul>}
      {tab === 'poin' && <ul className="text-sm">{m.point_moves.map((x) => <li key={x.id} className="flex justify-between py-1.5 border-t border-pos"><span>{tanggal(x.at)}, {x.note || x.kind}</span><b className="num">{x.points > 0 ? '+' : ''}{x.points}</b></li>)}{!m.point_moves.length && <li>Belum ada.</li>}</ul>}
      {tab === 'tagihan' && <ul className="text-sm">{m.bills.map((x) => <li key={x.id} className="flex justify-between py-1.5 border-t border-pos"><button className="underline" onClick={() => nav(`/pos/tagihan/${x.id}`)}>#{x.id} {x.place}{x.paid_at ? `, ${tanggal(x.paid_at)}` : ''}</button><span className="num">{x.status === 'paid' ? rupiah(x.total) : x.status === 'void' ? 'Dibatalkan' : 'Belum dibayar'}</span></li>)}{!m.bills.length && <li>Belum ada.</li>}</ul>}
      {tab === 'jam' && <ul className="text-sm">{m.hour_moves.map((x) => <li key={x.id} className="flex justify-between py-1.5 border-t border-pos"><span>{tanggal(x.at)} {jam(x.at)}, {x.note || x.kind}</span><b className="num">{x.minutes > 0 ? '+' : '-'}{durasi(Math.abs(x.minutes))}</b></li>)}{!m.hour_moves.length && <li>Belum ada.</li>}</ul>}
      {tab === 'voucher' && <ul className="text-sm">{m.all_vouchers.map((v) => <li key={v.id} className="flex justify-between gap-2 py-1.5 border-t border-pos"><span><b className="num tracking-wider">{v.code}</b> {v.name}<span className="block text-xs text-ink/60">{tanggal(v.created_at)}{v.expires_at ? `, berlaku sampai ${tanggal(v.expires_at)}` : ''}</span></span><Pill tone={v.status === 'aktif' ? 'green' : 'soft'}>{v.status}</Pill></li>)}{!m.all_vouchers.length && <li>Belum ada.</li>}</ul>}
      </section>
      </div>
      </div>
    </>
  )
}

function Hours({ m, onDone }) {
  const [f, setF] = useState({ pack_id: m.packs[0]?.id || '', method: 'qris' })
  const [err, act] = useAct()
  if (!m.packs.length) return null
  const p = m.packs.find((x) => x.id === +f.pack_id)
  return (
    <section className="rounded-2xl bg-white p-4 space-y-2">
      <h3 className="font-bold text-lg">Jual paket jam main</h3>
      <Err>{err}</Err>
      <div className="grid sm:grid-cols-2 gap-2">{m.packs.map((x) => <button key={x.id} onClick={() => setF({ ...f, pack_id: x.id })} className={`rounded-xl p-3 text-left border-2 ${+f.pack_id === x.id ? 'border-felt bg-tile-dim' : 'border-pos'}`}><b className="block">{x.name}</b><span className="num">{rupiah(x.price)}</span>{x.bonus_points > 0 && <span className="text-xs text-bamboo block">bonus {x.bonus_points} poin</span>}</button>)}</div>
      <div className="grid grid-cols-3 gap-1">{[['tunai', 'Tunai'], ['qris', 'QRIS'], ['transfer', 'Transfer']].map(([k, t]) => <button key={k} onClick={() => setF({ ...f, method: k })} className={`btn ${f.method === k ? 'btn-main' : 'btn-soft'}`}>{t}</button>)}</div>
      <button className="btn btn-main w-full" onClick={() => act(async () => { await post(`/pos/members/${m.id}/hours`, f); onDone(`${p.name} masuk ke saldo jam ${m.nickname}.`) })}>Terima {p ? rupiah(p.price) : ''}</button>
      <p className="text-xs text-ink/60">Dicatat sebagai titipan. Jadi omzet saat jamnya dipakai untuk sewa meja.</p>
    </section>
  )
}
function Redeem({ m, rewards, onDone }) {
  const [err, act] = useAct()
  return (
    <section className="rounded-2xl bg-white p-4">
      <h3 className="font-bold text-lg">Tukar poin ({m.points})</h3>
      <Err>{err}</Err>
      <ul className="space-y-2 mt-2">{rewards.map((r) => (
        <li key={r.id} className="flex items-center gap-3"><Gift size={18} className="text-red-dot" aria-hidden /><span className="flex-1 text-sm">{r.name}</span>
          <button disabled={m.points < r.points} className="btn btn-soft py-1.5 text-sm" onClick={() => act(async () => { const x = await post(`/pos/members/${m.id}/redeem`, { reward_id: r.id }); onDone(x.code ? `Voucher ${x.code} dibuat untuk ${x.name}.` : `${x.name} masuk ke saldo jam.`) })}>{r.points} poin</button></li>))}</ul>
      <p className="text-xs text-ink/60 mt-2">Hasilnya voucher dengan kode (berlaku 30 hari) atau menit jam main. Untuk langsung dipakai di tagihan, tukar dari halaman tagihan.</p>
    </section>
  )
}
function GiveVoucher({ m, onDone }) {
  const [f, setF] = useState({ name: '', kind: 'potongan', value: '', minutes: 60, days: 30 })
  const [open, setOpen] = useState(false)
  const [err, act] = useAct()
  if (!open) return <button className="btn btn-soft w-full" onClick={() => setOpen(true)}><Ticket size={16} /> Beri voucher khusus</button>
  return (
    <section className="rounded-2xl bg-white p-4 space-y-2">
      <h3 className="font-bold text-lg">Voucher khusus</h3>
      <Err>{err}</Err>
      <Field label="Nama"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Misalnya permintaan maaf meja 3" /></Field>
      <div className="grid grid-cols-2 gap-1">{[['potongan', 'Potongan tagihan'], ['jam', 'Jam main gratis']].map(([k, l]) => <button key={k} onClick={() => setF({ ...f, kind: k })} className={`btn ${f.kind === k ? 'btn-main' : 'btn-soft'}`}>{l}</button>)}</div>
      {f.kind === 'potongan' ? <Field label="Nilai potongan"><MoneyInput label="Nilai" value={f.value} onChange={(v) => setF({ ...f, value: v })} /></Field>
        : <Field label="Menit"><input className="field num" inputMode="numeric" value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} /></Field>}
      <button className="btn btn-main w-full" onClick={() => act(async () => { await post(`/pos/members/${m.id}/voucher`, { ...f, value: +f.value, minutes: +f.minutes }); setOpen(false); onDone('Voucher diberikan.') })}>Beri voucher</button>
      <p className="text-xs text-ink/60">Bukan uang dan tidak bisa dicairkan. Tercatat di log.</p>
    </section>
  )
}
