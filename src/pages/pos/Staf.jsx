import { useState } from 'react'
import { Clock, LogIn, LogOut, Plus } from 'lucide-react'
import { post, rupiah, jam, tanggal, durasi } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Err, Field, Modal, MoneyInput, Panel, Pill, Row, Title, addDay, useAct } from './kit.jsx'

const ROLE = { owner: 'Pemilik', kasir: 'Kasir', floor: 'Staf lantai' }
const ROLE_NOTE = { kasir: 'Buka meja, tagihan, bayar, deposit, tutup shift.', floor: 'Buka meja, pesanan, skor, antrian. Tidak bisa menerima uang.' }

// Shift kasir: modal laci saat buka, hitung uang saat tutup. Dipakai di halaman Staf dan Tutup hari.
export function ShiftCard() {
  const { data, reload } = usePoll('/pos/shifts/me', 15000)
  const [cash, setCash] = useState('')
  const [note, setNote] = useState('')
  const [res, setRes] = useState(null)
  const [err, act] = useAct()
  if (!data) return null
  if (!data.open) return (
    <Panel title="Shift kasir">
      <Err>{err}</Err>
      {res && <p className={`rounded-lg p-3 text-sm font-semibold mb-3 ${res.diff ? 'bg-gold' : 'bg-bamboo text-white'}`}>Shift ditutup. Seharusnya {rupiah(res.expected)}, dihitung {rupiah(res.counted)}{res.diff ? `, selisih ${rupiah(res.diff)}` : ', pas'}.</p>}
      <p className="text-sm mb-2">Hitung uang di laci sebelum mulai melayani.</p>
      <Field label="Modal laci"><MoneyInput label="Modal laci" value={cash} onChange={setCash} /></Field>
      <button className="btn btn-main w-full mt-3" onClick={() => act(async () => { await post('/pos/shifts/open', { opening_cash: +cash || 0 }); setRes(null); reload() })}><LogIn size={16} /> Buka shift</button>
    </Panel>
  )
  const diff = cash === '' ? null : +cash - data.expected
  return (
    <Panel title="Shift kasir" right={<Pill tone="green">sejak {jam(data.shift.opened_at)}</Pill>}>
      <Err>{err}</Err>
      <Row k="Modal laci" v={rupiah(data.shift.opening_cash)} />
      <Row k="Uang tunai masuk dan keluar" v={rupiah(data.cash_moves)} />
      <Row k="Seharusnya di laci" v={rupiah(data.expected)} strong />
      {data.payments.length > 0 && <p className="text-xs text-ink/60 mt-1">{data.payments.map((p) => `${p.method} ${p.n}x ${rupiah(p.amount)}`).join(', ')}</p>}
      <div className="border-t border-pos mt-3 pt-3 space-y-2">
        <Field label="Uang dihitung saat tutup"><MoneyInput label="Uang dihitung" value={cash} onChange={setCash} /></Field>
        {diff !== null && diff !== 0 && <><p className="text-sm font-semibold text-red-dot">Selisih {rupiah(diff)}. Isi catatan.</p>
          <input aria-label="Catatan selisih" className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Misalnya kembalian kurang ke meja 3" /></>}
        <button disabled={cash === ''} className="btn btn-main w-full" onClick={() => act(async () => { setRes(await post('/pos/shifts/close', { counted: +cash, note })); setCash(''); setNote(''); reload() })}><LogOut size={16} /> Tutup shift</button>
      </div>
    </Panel>
  )
}

export default function Staf({ me }) {
  const owner = me.role === 'owner'
  const { data: att, reload: ra } = usePoll('/pos/attendance', 30000)
  const [err, act] = useAct()
  return (
    <>
      <Title>{owner ? 'Staf & absen' : 'Absen & shift'}</Title>
      <Err>{err}</Err>
      <div className="grid xl:grid-cols-2 gap-4 items-start">
        <Panel title="Absen hari ini" right={att && <button className={`btn py-1.5 ${att.mine ? 'btn-soft' : 'btn-main'}`} onClick={() => act(async () => { await post('/pos/attendance/clock'); ra() })}>{att.mine ? <><LogOut size={15} /> Absen pulang</> : <><LogIn size={15} /> Absen masuk</>}</button>}>
          {att?.mine && <p className="text-sm mb-2 rounded-lg bg-pos px-3 py-2">Kamu masuk jam {jam(att.mine.clock_in)}.</p>}
          <ul className="divide-y divide-pos text-sm">{att?.rows.map((r) => (
            <li key={r.id} className="py-2 flex justify-between gap-2"><span><b>{r.name}</b> <span className="text-ink/60">{ROLE[r.role]}</span></span>
              <span className="num"><Clock size={12} className="inline" /> {jam(r.clock_in)}{r.clock_out ? `-${jam(r.clock_out)}, ${durasi((r.clock_out - r.clock_in) / 60000)}` : ', masih di venue'}</span></li>))}</ul>
          {att && !att.rows.length && <p className="text-sm text-ink/60">Belum ada yang absen.</p>}
        </Panel>
        {me.role !== 'floor' && <ShiftCard />}
        {owner && <StaffList me={me} />}
        {owner && <Summary today={me.today} />}
        {owner && <Shifts />}
      </div>
    </>
  )
}

function StaffList({ me }) {
  const { data, reload } = usePoll('/pos/staff', 0)
  const [edit, setEdit] = useState(null)
  const [err, act] = useAct()
  return (
    <Panel title="Akun staf" right={<button className="btn btn-main py-1.5 text-sm" onClick={() => setEdit({ name: '', phone: '', role: 'kasir', supervisor: false, pin: '' })}><Plus size={15} /> Staf</button>}>
      <ul className="divide-y divide-pos">{data?.map((s) => (
        <li key={s.id} className={`py-2.5 flex items-center gap-3 ${s.active ? '' : 'opacity-50'}`}>
          <span className="size-9 rounded-full bg-felt text-tile grid place-items-center font-bold">{s.name[0]}</span>
          <span className="flex-1 min-w-0"><b>{s.name}</b> {s.supervisor && s.role !== 'owner' ? <Pill tone="gold">supervisor</Pill> : null}{!s.active && <Pill>nonaktif</Pill>}
            <span className="block text-xs text-ink/60">{ROLE[s.role]}{s.phone ? `, ${s.phone}` : ''}</span></span>
          <button className="text-sm underline" onClick={() => setEdit({ ...s, supervisor: !!s.supervisor, active: !!s.active, pin: '' })}>Ubah</button>
        </li>))}</ul>
      <p className="text-xs text-ink/60 mt-2">Supervisor bisa menyetujui diskon besar, pembatalan tagihan, dan perubahan diskon dengan PIN-nya sendiri.</p>
      {edit && <Modal title={edit.id ? `Ubah ${edit.name}` : 'Staf baru'} onClose={() => setEdit(null)}>
        <Err>{err}</Err>
        <div className="space-y-3">
          <Field label="Nama"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Nomor HP" hint="Bisa dipakai untuk masuk"><input className="field num" inputMode="tel" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
          {edit.role !== 'owner' && <>
            <div className="grid grid-cols-2 gap-2">{['kasir', 'floor'].map((r) => <button key={r} onClick={() => setEdit({ ...edit, role: r })} className={`rounded-xl p-3 text-left border-2 ${edit.role === r ? 'border-felt bg-felt text-tile' : 'border-pos'}`}><b className="block">{ROLE[r]}</b><span className="text-xs opacity-80">{ROLE_NOTE[r]}</span></button>)}</div>
            <label className="flex gap-2 text-sm"><input type="checkbox" checked={edit.supervisor} onChange={(e) => setEdit({ ...edit, supervisor: e.target.checked })} /> Supervisor</label>
          </>}
          <Field label={edit.id ? 'PIN baru (kosongkan kalau tidak diganti)' : 'PIN 6 angka'}><input className="field num tracking-widest" inputMode="numeric" maxLength={6} value={edit.pin} onChange={(e) => setEdit({ ...edit, pin: e.target.value.replace(/\D/g, '') })} /></Field>
          {edit.id && edit.id !== me.id && <label className="flex gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Aktif</label>}
          <button className="btn btn-main w-full" onClick={() => act(async () => { await post('/pos/staff', { ...edit, pin: edit.pin || undefined }); setEdit(null); reload() })}>Simpan</button>
        </div>
      </Modal>}
    </Panel>
  )
}

function Summary({ today }) {
  const [from, setFrom] = useState(today.slice(0, 7) + '-01')
  const { data } = usePoll(`/pos/attendance/summary?from=${from}&to=${today}`, 0)
  return (
    <Panel title="Rekap kehadiran" right={<div className="flex gap-1">{[[today.slice(0, 7) + '-01', 'Bulan ini'], [addDay(today, -6), '7 hari']].map(([f, l]) => <button key={l} onClick={() => setFrom(f)} className={`btn py-1 text-xs ${from === f ? 'btn-main' : 'btn-soft'}`}>{l}</button>)}</div>}>
      <table className="w-full text-sm"><thead><tr className="text-left text-ink/60"><th className="py-1">Staf</th><th>Hari</th><th className="text-right">Jam kerja</th></tr></thead>
        <tbody>{data?.map((r) => <tr key={r.name} className="border-t border-pos"><td className="py-1.5 font-semibold">{r.name}</td><td className="num">{r.days}</td><td className="text-right num">{durasi(r.minutes)}</td></tr>)}</tbody></table>
      {data && !data.length && <p className="text-sm text-ink/60">Belum ada data.</p>}
    </Panel>
  )
}

function Shifts() {
  const { data } = usePoll('/pos/shifts', 0)
  return (
    <Panel title="Riwayat shift">
      <ul className="divide-y divide-pos text-sm max-h-96 overflow-y-auto">{data?.map((s) => {
        const diff = s.closed_at ? s.counted_cash - s.expected_cash : null
        return <li key={s.id} className="py-2 flex justify-between gap-2"><span><b>{s.staff_name}</b> {tanggal(s.opened_at)} {jam(s.opened_at)}{s.closed_at ? `-${jam(s.closed_at)}` : ', masih buka'}{s.note ? <span className="block text-xs text-ink/60">{s.note}</span> : null}</span>
          {diff !== null && <b className={`num ${diff < 0 ? 'text-red-dot' : diff > 0 ? 'text-bamboo' : ''}`}>{diff ? rupiah(diff) : 'pas'}</b>}</li>
      })}</ul>
      {data && !data.length && <p className="text-sm text-ink/60">Belum ada shift.</p>}
    </Panel>
  )
}
