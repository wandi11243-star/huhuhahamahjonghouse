import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, ChefHat, CupSoda, Maximize2, Phone, Soup, X } from 'lucide-react'
import { post, jam } from '../../lib/api.js'
import { useNow, usePoll } from '../../lib/hooks.js'
import { Empty, Err, Pill, Title, useAct } from './kit.jsx'

const STATIONS = [['', 'Semua', ChefHat], ['bar', 'Bar', CupSoda], ['dapur', 'Dapur', ChefHat], ['tetangga', 'Tetangga', Soup]]
const NEXT = { baru: ['proses', 'Mulai buat'], proses: ['siap', 'Siap'], siap: ['diantar', 'Sudah diantar'] }
const LABEL = { menunggu: 'Menunggu', baru: 'Baru', proses: 'Dibuat', siap: 'Siap', diantar: 'Diantar', ditolak: 'Ditolak' }

// Kelompokkan per tagihan dan status, supaya satu tiket = satu meja.
function tickets(rows) {
  const map = new Map()
  for (const r of rows) {
    const k = `${r.bill_id}-${r.status}-${r.station}`
    if (!map.has(k)) map.set(k, { key: k, bill_id: r.bill_id, place: r.place, status: r.status, station: r.station, at: r.added_at, items: [], partner: r.partner_name, phone: r.partner_phone })
    const t = map.get(k)
    t.items.push(r); t.at = Math.min(t.at, r.added_at)
  }
  return [...map.values()].sort((a, b) => a.at - b.at)
}

export default function Pesanan() {
  const [sp, setSp] = useSearchParams()
  const screen = sp.get('layar')
  const [station, setStation] = useState(screen === 'dapur' ? 'dapur' : screen === 'bar' ? 'bar' : '')
  const [scope, setScope] = useState('aktif')
  const { data, reload } = usePoll(`/pos/orders?scope=${scope}${station ? `&station=${station}` : ''}`, 4000)
  const t = useNow(15000)
  const [err, act] = useAct()
  if (!data) return null
  const waiting = data.rows.filter((r) => r.status === 'menunggu')
  const active = tickets(data.rows.filter((r) => r.status !== 'menunggu'))
  const lateMin = data.late_min
  const move = (ids, status) => act(async () => { await post('/pos/orders/status', { ids, status }); reload() })
  const confirm = (ids, accept) => act(async () => { await post('/pos/orders/confirm', { ids, accept, reason: accept ? '' : 'Ditolak staf' }); reload() })

  const board = (
    <>
      {waiting.length > 0 && scope === 'aktif' && (
        <section className={`mb-5 rounded-2xl p-4 ${screen ? 'bg-gold text-ink' : 'bg-gold/30'}`}>
          <h2 className="text-xl font-extrabold mb-2">Pesanan dari HP tamu, perlu dikonfirmasi</h2>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{tickets(waiting).map((k) => (
            <div key={k.key} className="rounded-xl bg-white p-3 text-ink">
              <p className="font-bold">{k.place} <span className="font-normal text-sm text-ink/60">{jam(k.at)}</span></p>
              <ul className="text-sm my-1">{k.items.map((i) => <li key={i.id}><b>{i.qty}x</b> {i.name}{i.options ? ` (${i.options})` : ''}{i.note ? <span className="block text-xs text-ink/70">{i.note}</span> : null}</li>)}</ul>
              <div className="flex gap-2"><button className="btn btn-main flex-1 py-1.5" onClick={() => confirm(k.items.map((i) => i.id), true)}><Check size={15} /> Terima</button>
                <button className="btn btn-soft py-1.5" onClick={() => confirm(k.items.map((i) => i.id), false)}><X size={15} /> Tolak</button></div>
            </div>))}</div>
        </section>
      )}
      {!active.length && <Empty dark={!!screen}>{scope === 'aktif' ? 'Tidak ada pesanan yang perlu dibuat.' : 'Belum ada pesanan selesai hari ini.'}</Empty>}
      <div className={`grid gap-3 ${screen ? 'sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4' : 'sm:grid-cols-2 xl:grid-cols-3'}`}>
        {active.map((k) => {
          const age = Math.round((t - k.at) / 60000)
          const late = scope === 'aktif' && age >= lateMin && k.status !== 'siap'
          const nx = NEXT[k.status]
          return (
            <article key={k.key} className={`rounded-2xl p-4 flex flex-col ${late ? 'bg-red-dot text-white' : k.status === 'siap' ? 'bg-bamboo text-white' : screen ? 'bg-tile text-ink' : 'bg-white'}`}>
              <div className="flex items-start justify-between gap-2">
                <div><h3 className="text-2xl font-extrabold leading-none">{k.place}</h3><p className="text-xs opacity-80 mt-1">{k.station === 'tetangga' ? k.partner : k.station === 'bar' ? 'Bar' : 'Dapur'} · masuk {jam(k.at)}</p></div>
                <div className="text-right"><Pill tone={late ? 'white' : 'soft'}>{LABEL[k.status]}</Pill><p className={`num font-bold mt-1 ${screen ? 'text-2xl' : ''}`}>{age} mnt</p></div>
              </div>
              <ul className={`mt-3 space-y-1 flex-1 ${screen ? 'text-lg' : ''}`}>{k.items.map((i) => (
                <li key={i.id}><b className="num">{i.qty}x</b> {i.name}{i.source === 'tamu' && <span className="ml-1 text-xs opacity-70">dari HP</span>}
                  {(i.options || i.note) && <span className="block text-sm opacity-80 pl-6">{[i.options, i.note].filter(Boolean).join(', ')}</span>}</li>))}</ul>
              {k.station === 'tetangga' && k.phone && k.status === 'baru' && (
                <a className="btn btn-soft mt-3" target="_blank" rel="noreferrer" href={`https://wa.me/${k.phone.replace(/^0/, '62')}?text=${encodeURIComponent(`Pesanan ${k.place}:\n${k.items.map((i) => `${i.qty}x ${i.name}${i.options ? ` (${i.options})` : ''}${i.note ? `, ${i.note}` : ''}`).join('\n')}`)}`}><Phone size={15} /> Kirim WA ke {k.partner}</a>
              )}
              {nx && <button className={`btn mt-3 py-3 ${late || k.status === 'siap' ? 'bg-white text-ink' : 'btn-main'}`} onClick={() => move(k.items.map((i) => i.id), nx[0])}>{nx[1]}</button>}
            </article>
          )
        })}
      </div>
    </>
  )

  if (screen) return (
    <div className="fixed inset-0 z-50 bg-felt-deep text-tile overflow-y-auto p-5">
      <div className="flex items-center gap-3 mb-4">
        <h1 className="text-3xl font-extrabold flex-1">Layar {station === 'bar' ? 'bar' : station === 'dapur' ? 'dapur' : 'pesanan'}</h1>
        <div className="flex gap-1 rounded-xl bg-felt p-1">{STATIONS.map(([k, l]) => <button key={k} onClick={() => setStation(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${station === k ? 'bg-tile text-ink' : ''}`}>{l}</button>)}</div>
        <button className="btn btn-soft" onClick={() => setSp({})}>Keluar</button>
      </div>
      <Err>{err}</Err>
      {board}
    </div>
  )
  return (
    <>
      <Title sub={`Merah berarti lebih dari ${lateMin} menit belum siap. Pesanan dari HP tamu tidak memotong stok sebelum diterima.`}
        right={<button className="btn btn-soft" onClick={() => setSp({ layar: station || 'dapur' })}><Maximize2 size={16} /> Layar penuh</button>}>Pesanan & dapur</Title>
      <Err>{err}</Err>
      <div className="flex flex-wrap gap-2 mb-4">
        <div className="flex gap-1 rounded-xl bg-white p-1">{STATIONS.map(([k, l, Icon]) => <button key={k} onClick={() => setStation(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold flex items-center gap-1.5 ${station === k ? 'bg-felt text-tile' : ''}`}><Icon size={15} /> {l}</button>)}</div>
        <div className="flex gap-1 rounded-xl bg-white p-1">{[['aktif', 'Berjalan'], ['selesai', 'Selesai 24 jam']].map(([k, l]) => <button key={k} onClick={() => setScope(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${scope === k ? 'bg-felt text-tile' : ''}`}>{l}</button>)}</div>
      </div>
      {board}
    </>
  )
}
