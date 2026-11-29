import { useState } from 'react'
import { Link } from 'react-router-dom'
import { post, rupiah, tanggal, jam } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Err, Field, Modal, Panel, Title } from './kit.jsx'

export default function Tetangga({ me }) {
  const { data, reload } = usePoll('/pos/partners', 15000)
  const [err, setErr] = useState('')
  const [edit, setEdit] = useState(null)
  const [settle, setSettle] = useState(null)
  const act = async (fn) => { setErr(''); try { await fn(); reload() } catch (e) { setErr(e.message) } }
  return (
    <>
      <Title right={me.role === 'owner' && <button className="btn btn-main" onClick={() => setEdit({ name: '', phone: '', commission_pct: 10 })}>Tambah tetangga</button>}>Tetangga</Title>
      <Err>{err}</Err>
      <p className="text-sm mb-5 rounded-xl bg-white p-3">Pesanan makanan tetangga sekarang ada di menu <Link to="/pos/pesanan" className="underline font-semibold">Pesanan & dapur</Link>, tab Tetangga, lengkap dengan tombol kirim WhatsApp.</p>
      <h2 className="text-xl font-bold mb-2">Setoran</h2>
      <p className="text-sm mb-2">Saldo dihitung dari tagihan yang sudah lunas dan belum disetor.</p>
      <div className="bg-white rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left"><th className="p-3">Tetangga</th><th className="p-3">Komisi</th><th className="p-3 text-right">Penjualan</th><th className="p-3 text-right">Bagian kita</th><th className="p-3 text-right">Disetor</th><th className="p-3" /></tr></thead>
          <tbody>{data?.partners.map((p) => (
            <tr key={p.id} className="border-t border-pos">
              <td className="p-3 font-semibold">{p.name}</td><td className="p-3 num">{p.commission_pct}%</td>
              <td className="p-3 text-right num">{rupiah(p.gross)}</td><td className="p-3 text-right num">{rupiah(p.commission)}</td>
              <td className="p-3 text-right num font-bold">{rupiah(p.payable)}</td>
              <td className="p-3 text-right whitespace-nowrap">{me.role === 'owner' && <>
                <button className="underline mr-3" onClick={() => setEdit(p)}>Ubah</button>
                <button disabled={!p.gross} className="btn btn-gold py-1.5" onClick={() => setSettle(p)}>Catat setor</button></>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {data?.history.length > 0 && (
        <Panel title="Riwayat setor" className="mt-5">
          <ul className="text-sm">{data.history.map((h) => <li key={h.id} className="flex justify-between py-1"><span>{tanggal(h.at)} {jam(h.at)}, {h.name}</span><span className="num">{rupiah(h.paid)} {h.method === 'bank' ? 'transfer' : 'tunai'}</span></li>)}</ul>
        </Panel>
      )}
      {settle && (
        <Modal title={`Setor ke ${settle.name}`} onClose={() => setSettle(null)}>
          <div className="space-y-3">
            <div className="rounded-xl bg-pos p-3 text-sm space-y-1">
              <p className="flex justify-between"><span>Penjualan makanan</span><b className="num">{rupiah(settle.gross)}</b></p>
              <p className="flex justify-between"><span>Komisi Huhu Haha {settle.commission_pct}%</span><b className="num">-{rupiah(settle.commission)}</b></p>
              <p className="flex justify-between text-lg"><span>Dibayar ke tetangga</span><b className="num">{rupiah(settle.payable)}</b></p>
            </div>
            <p className="text-sm">Bayar dari mana?</p>
            <div className="grid grid-cols-2 gap-2">
              <button className="btn btn-main" onClick={() => act(async () => { await post(`/pos/partners/${settle.id}/settle`, { method: 'tunai' }); setSettle(null) })}>Kas tunai</button>
              <button className="btn btn-main" onClick={() => act(async () => { await post(`/pos/partners/${settle.id}/settle`, { method: 'bank' }); setSettle(null) })}>Transfer bank</button>
            </div>
            <p className="text-xs">Tercatat sebagai pelunasan utang ke tetangga di pembukuan.</p>
          </div>
        </Modal>
      )}
      {edit && (
        <Modal title={edit.id ? 'Ubah tetangga' : 'Tambah tetangga'} onClose={() => setEdit(null)}>
          <div className="space-y-3">
            <Field label="Nama"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Nomor WhatsApp"><input className="field num" inputMode="tel" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <Field label="Komisi untuk Huhu Haha (%)"><input className="field num" inputMode="decimal" value={edit.commission_pct} onChange={(e) => setEdit({ ...edit, commission_pct: e.target.value })} /></Field>
            <button className="btn btn-main w-full" onClick={() => act(async () => { await post('/pos/partners', edit); setEdit(null) })}>Simpan</button>
          </div>
        </Modal>
      )}
    </>
  )
}
