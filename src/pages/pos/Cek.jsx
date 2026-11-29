import { useState } from 'react'
import { Link } from 'react-router-dom'
import { post, rupiah, jam, tanggal } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Empty, Err, Modal, Panel, Pill, Tabs, Title, useAct } from './kit.jsx'

export default function Cek() {
  const [tab, setTab] = useState('uang')
  const [days, setDays] = useState(7)
  const { data: m } = usePoll(`/pos/checks/money?days=${days}`, 30000)
  const { data: g, reload } = usePoll('/pos/checks/game', 30000)
  const [err, act] = useAct()
  const [decide, setDecide] = useState(null)
  const nMoney = m ? m.discounts.length + m.voids.length + m.refunds.length + m.reduced.length + m.cash_diff.length + m.shift_diff.length + m.dp.length + m.stale_bills.length : 0
  const nGame = g ? g.rows.filter((r) => r.decision === 'baru').length + g.pending.length : 0
  return (
    <>
      <Title sub="Hal yang tidak salah secara sistem tapi layak dilihat pemilik. Tidak ada yang otomatis dihukum.">Perlu dicek</Title>
      <Err>{err}</Err>
      <Tabs value={tab} onChange={setTab} items={[['uang', `Uang & operasional${nMoney ? ` (${nMoney})` : ''}`], ['main', `Pola main${nGame ? ` (${nGame})` : ''}`]]} />
      {tab === 'uang' && m && (
        <>
          <div className="flex gap-1 mb-4">{[[1, 'Hari ini'], [7, '7 hari'], [30, '30 hari']].map(([k, l]) => <button key={k} onClick={() => setDays(k)} className={`btn py-1.5 text-sm ${days === k ? 'btn-main' : 'btn-soft'}`}>{l}</button>)}</div>
          {!nMoney && !m.stock.length && <Empty>Tidak ada yang perlu dicek di periode ini.</Empty>}
          <div className="grid lg:grid-cols-2 gap-4">
            {m.discounts.length > 0 && <Panel title={`Diskon ${m.rule.pct}% ke atas`}><ul className="text-sm divide-y divide-pos">{m.discounts.map((d) => <li key={d.id} className="py-1.5 flex justify-between gap-2"><span><Link className="underline" to={`/pos/tagihan/${d.bill_id}`}>#{d.bill_id}</Link> {d.label}, disetujui {d.approved_name || '-'}</span><span className="num">{rupiah(d.amount)} ({Math.round((d.amount / d.base) * 100)}%)</span></li>)}</ul></Panel>}
            {m.voids.length > 0 && <Panel title="Tagihan dibatalkan"><ul className="text-sm divide-y divide-pos">{m.voids.map((v) => <li key={v.id} className="py-1.5 flex justify-between gap-2"><span><Link className="underline" to={`/pos/tagihan/${v.id}`}>#{v.id}</Link> {v.place}: {v.void_reason}</span><span className="num">{rupiah(v.total)}</span></li>)}</ul></Panel>}
            {m.reduced.length > 0 && <Panel title="Item sudah diantar lalu dikurangi"><ul className="text-sm divide-y divide-pos">{m.reduced.map((r) => <li key={r.id} className="py-1.5">{r.detail}, {r.staff_name} {tanggal(r.at)} {jam(r.at)}</li>)}</ul></Panel>}
            {m.refunds.length > 0 && <Panel title="Deposit dikembalikan"><ul className="text-sm divide-y divide-pos">{m.refunds.map((r) => <li key={r.id} className="py-1.5 flex justify-between"><span>{r.nickname}, {r.business_day}</span><span className="num">{rupiah(-r.amount)}</span></li>)}</ul></Panel>}
            {(m.cash_diff.length > 0 || m.shift_diff.length > 0) && <Panel title="Selisih uang laci">
              <ul className="text-sm divide-y divide-pos">
                {m.shift_diff.map((s) => <li key={`s${s.id}`} className="py-1.5 flex justify-between gap-2"><span>Shift {s.name}, {tanggal(s.closed_at)}{s.note ? `: ${s.note}` : ''}</span><b className={`num ${s.diff < 0 ? 'text-red-dot' : ''}`}>{rupiah(s.diff)}</b></li>)}
                {m.cash_diff.map((s) => <li key={s.day} className="py-1.5 flex justify-between gap-2"><span>Tutup hari {s.day}{s.note ? `: ${s.note}` : ''}</span><b className={`num ${s.diff < 0 ? 'text-red-dot' : ''}`}>{rupiah(s.diff)}</b></li>)}
              </ul></Panel>}
            {m.dp.length > 0 && <Panel title="DP reservasi lewat jam, belum diurus"><ul className="text-sm divide-y divide-pos">{m.dp.map((r) => <li key={r.id} className="py-1.5 flex justify-between"><span>{r.name}, {tanggal(r.start_at)} {jam(r.start_at)}</span><span className="num">{rupiah(r.dp_amount)}</span></li>)}</ul><Link to="/pos/reservasi" className="text-sm underline">Ke reservasi</Link></Panel>}
            {m.stale_bills.length > 0 && <Panel title="Tagihan terbuka lebih dari sehari"><ul className="text-sm divide-y divide-pos">{m.stale_bills.map((b) => <li key={b.id} className="py-1.5 flex justify-between"><Link className="underline" to={`/pos/tagihan/${b.id}`}>{b.place || `#${b.id}`}, dibuka {tanggal(b.opened_at)}</Link><span className="num">{rupiah(b.total)}</span></li>)}</ul></Panel>}
            {m.stock.length > 0 && <Panel title="Stok menipis"><ul className="text-sm divide-y divide-pos">{m.stock.map((s) => <li key={s.name} className="py-1.5 flex justify-between"><span>{s.name}</span><b className="num text-red-dot">{s.stock}</b></li>)}</ul><Link to="/pos/menu" className="text-sm underline">Catat pembelian</Link></Panel>}
          </div>
        </>
      )}
      {tab === 'main' && g && (
        <div className="space-y-4">
          <Panel title="Pola menang yang tidak biasa">
            <p className="text-sm text-ink/70 mb-3">Member dengan minimal {g.rule.min_hands} hand dalam 30 hari dan tingkat menang {g.rule.win_pct}% ke atas. Bisa jadi memang jago, bisa jadi bermain sepakat dengan teman yang sama. Lihat siapa lawan yang paling sering, lalu putuskan.</p>
            {!g.rows.length && <p className="text-sm">Tidak ada pola yang perlu dicek.</p>}
            <ul className="divide-y divide-pos">{g.rows.map((r) => (
              <li key={r.member_id} className="py-3 flex flex-wrap gap-3 items-center">
                <div className="flex-1 min-w-48"><p className="font-bold">{r.nickname} <Pill tone={r.decision === 'baru' ? 'gold' : r.decision === 'keluarkan' ? 'red' : 'soft'}>{r.decision === 'baru' ? 'belum dicek' : r.decision === 'keluarkan' ? 'dikeluarkan musim ini' : 'diabaikan'}</Pill></p>
                  <p className="text-sm text-ink/70">{r.wins} menang dari {r.hands} hand ({r.rate}%). Paling sering semeja dengan {r.partners.join(', ')}.</p></div>
                {r.decision === 'baru' && <><button className="btn btn-soft py-1.5" onClick={() => setDecide({ r, decision: 'abaikan' })}>Wajar, abaikan</button>
                  <button className="btn btn-red py-1.5" onClick={() => setDecide({ r, decision: 'keluarkan' })}>Keluarkan dari peringkat</button></>}
              </li>))}</ul>
          </Panel>
          {g.pending.length > 0 && <Panel title="Hand besar menunggu persetujuan"><p className="text-sm">{g.pending.length} hand. <Link to="/pos/game" className="underline">Buka Game & skor</Link>, tab Perlu disetujui.</p></Panel>}
          {g.excluded.length > 0 && (
            <Panel title="Dikeluarkan dari peringkat">
              <ul className="divide-y divide-pos text-sm">{g.excluded.map((x) => (
                <li key={`${x.member_id}-${x.season}`} className="py-2 flex justify-between gap-3"><span><b>{x.nickname}</b>, musim {x.season}: {x.reason} ({x.staff_name})</span>
                  <button className="underline" onClick={() => act(async () => { await post('/pos/checks/exclusion/remove', { member_id: x.member_id, season: x.season }); reload() })}>Kembalikan</button></li>))}</ul>
            </Panel>
          )}
        </div>
      )}
      {decide && <Decide d={decide} onClose={() => setDecide(null)} onDone={() => { setDecide(null); reload() }} />}
    </>
  )
}

function Decide({ d, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [err, act] = useAct()
  return (
    <Modal title={d.decision === 'keluarkan' ? `Keluarkan ${d.r.nickname}?` : `Abaikan pola ${d.r.nickname}?`} onClose={onClose}>
      <Err>{err}</Err>
      <p className="text-sm mb-2">{d.decision === 'keluarkan' ? 'Skor tetap tersimpan, tapi tidak tampil di peringkat dan tidak bisa juara musim ini. Bisa dikembalikan kapan saja.' : 'Pola ini tidak muncul lagi sampai 30 hari ke depan.'}</p>
      <input aria-label="Alasan" className="field" placeholder="Catatan, misalnya sudah dicek langsung di meja" value={reason} onChange={(e) => setReason(e.target.value)} />
      <button className={`btn w-full mt-3 ${d.decision === 'keluarkan' ? 'btn-red' : 'btn-main'}`} onClick={() => act(async () => { await post('/pos/checks/pattern', { member_id: d.r.member_id, decision: d.decision, reason }); onDone() })}>Simpan keputusan</button>
    </Modal>
  )
}
