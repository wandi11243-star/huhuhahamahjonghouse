import { useEffect, useState } from 'react'
import { Gift, Plus } from 'lucide-react'
import { post, rupiah, durasi } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Err, Field, Modal, MoneyInput, Ok, Panel, Row, Title, useAct } from './kit.jsx'

// Form angka pengaturan yang dipakai di halaman Loyalty dan Pengaturan.
export function SettingsForm({ title, fields, s, onSaved, note }) {
  const [f, setF] = useState({})
  const [err, act] = useAct()
  const [ok, setOk] = useState('')
  useEffect(() => { if (s) setF(Object.fromEntries(fields.map(([k]) => [k, s[k] ?? '']))) }, [s])
  return (
    <Panel title={title}>
      <Err>{err}</Err><Ok>{ok}</Ok>
      <div className="grid sm:grid-cols-2 gap-3">{fields.map(([k, label, kind, hint]) => (
        <Field key={k} label={label} hint={hint}>
          {kind === 'rp' ? <MoneyInput label={label} value={f[k] ?? ''} onChange={(v) => setF({ ...f, [k]: v })} />
            : kind === 'text' ? <input className="field" value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            : <input className="field num" inputMode="decimal" value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}
        </Field>))}</div>
      {note && <p className="text-xs mt-3">{note}</p>}
      <button className="btn btn-main mt-3" onClick={() => act(async () => { const r = await post('/pos/settings', f); setOk('Tersimpan.'); onSaved?.(r) })}>Simpan</button>
    </Panel>
  )
}

export default function Loyalty() {
  const { data: sum } = usePoll('/pos/loyalty/summary', 0)
  const { data: rewards, reload } = usePoll('/pos/rewards', 0)
  const { data: products } = usePoll('/pos/products', 0)
  const { data: s, setData } = usePoll('/pos/settings', 0)
  const [edit, setEdit] = useState(null)
  const [err, act] = useAct()
  if (!s || !sum) return <Title>Loyalty & voucher</Title>
  const valueOf = (r) => (r.kind === 'potongan' ? r.value : r.kind === 'jam' ? Math.round(((r.minutes || 0) / 60) * 50000) : r.product_price || 0)
  const SRC = { belanja: 'Belanja', datang: 'Datang ke venue', jam: 'Jam main', game: 'Game selesai', bonus: 'Bonus paket', koreksi: 'Koreksi staf', tukar: 'Ditukar', batal: 'Batal tagihan' }
  const back = (r) => (r.points && s.points_per_rp ? ((valueOf(r) / (r.points * s.points_per_rp)) * 100).toFixed(1) : '-')
  return (
    <>
      <Title sub="Deposit, poin belanja, dan tier member. Terpisah dari skor permainan.">Loyalty</Title>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {[['Member', sum.tiers.member], ['Silver', sum.tiers.silver], ['Gold', sum.tiers.gold]].map(([k, v]) => (
          <div key={k} className="bg-white rounded-2xl p-4"><p className="text-sm">Tier {k}</p><p className="font-display text-2xl font-extrabold num">{v}</p></div>))}
        <div className="bg-white rounded-2xl p-4"><p className="text-sm">Poin beredar</p><p className="font-display text-2xl font-extrabold num">{sum.points.outstanding}</p>
          <p className="text-xs">Diberikan {sum.points.earned}, ditukar {sum.points.redeemed}</p></div>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4 mb-4">
        <Panel title="Hadiah tukar poin" right={<button className="btn btn-main py-1.5" onClick={() => setEdit({ name: '', points: '', kind: 'produk', value: '', product_id: '' })}><Plus size={16} /> Tambah</button>}>
          <ul className="text-sm">{rewards?.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2 border-t border-pos first:border-0">
              <span className="flex items-center gap-2"><Gift size={16} className="text-red-dot shrink-0" /><span><b>{r.name}</b><span className="block text-xs">{r.points} poin, nilai {rupiah(valueOf(r))}, kembali ke tamu {back(r)}% dari belanja</span></span></span>
              <button className="underline" onClick={() => setEdit({ ...r, product_id: r.product_id || '', value: r.value || '' })}>Ubah</button></li>))}</ul>
          <p className="text-xs mt-3">Persen kembali dihitung dari aturan {rupiah(s.points_per_rp)} = 1 poin. Di atas 10% mulai menggerus margin minuman.</p>
        </Panel>
        <div className="space-y-4">
          <Panel title="Asal poin">
            {sum.by_source.map((r) => <Row key={r.kind} k={SRC[r.kind] || r.kind} v={`${r.points > 0 ? '+' : ''}${r.points}`} />)}
            <p className="text-xs mt-2">Tidak ada poin dari menang atau skor. Ini sengaja, supaya peringkat tidak berubah jadi taruhan terselubung.</p>
          </Panel>
          <Panel title="Paling sering ditukar">
            {sum.top_rewards.map((r) => <Row key={r.name} k={r.name} v={`${r.n} kali`} />)}
            {!sum.top_rewards.length && <p className="text-sm">Belum ada penukaran.</p>}
            <Row k="Voucher aktif" v={`${sum.vouchers.n}, ${rupiah(sum.vouchers.value)}`} />
            <Row k="Jam main prabayar beredar" v={durasi(sum.hours.minutes)} />
          </Panel>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <SettingsForm title="Aturan deposit" s={s} onSaved={setData} fields={[
          ['deposit_min_topup', 'Minimal isi', 'rp'], ['deposit_max', 'Saldo maksimal', 'rp', 'Batasi supaya uang titipan tamu tidak menumpuk.'],
          ['deposit_bonus_from', 'Bonus mulai dari', 'rp'], ['deposit_bonus_pct', 'Bonus (%)'],
        ]} note="Bonus dicatat sebagai biaya promosi saat isi deposit. Deposit tidak bisa dipindah antar member dan hanya untuk membayar di sini." />
        <SettingsForm title="Aturan poin" s={s} onSaved={setData} fields={[
          ['points_per_rp', 'Belanja per 1 poin', 'rp'], ['points_visit', 'Poin tiap datang main', 'num', 'Sekali per hari usaha'], ['points_per_hour', 'Poin tiap jam main'], ['points_per_game', 'Poin tiap game selesai', 'num', 'Sama untuk menang atau kalah'], ['points_on_partner', 'Poin dari makanan tetangga (1 ya, 0 tidak)', 'num', 'Biasanya 0, karena margin kita dari makanan tetangga hanya komisi.'],
        ]} note="Poin dari belanja dan kehadiran, tidak pernah dari skor atau kemenangan. Poin tidak bisa ditukar uang." />
        <SettingsForm title="Aturan tier" s={s} onSaved={setData} fields={[
          ['tier_window_days', 'Dihitung dari belanja berapa hari terakhir'], ['tier_silver_spend', 'Belanja untuk Silver', 'rp'], ['tier_silver_disc', 'Diskon Silver (%)'],
          ['tier_gold_spend', 'Belanja untuk Gold', 'rp'], ['tier_gold_disc', 'Diskon Gold (%)'],
        ]} note="Diskon tier berlaku untuk sewa meja dan minuman kita, otomatis di tagihan bila member dipasang." />
      </div>

      {edit && <Modal title={edit.id ? 'Ubah hadiah' : 'Tambah hadiah'} onClose={() => setEdit(null)}>
        <Err>{err}</Err>
        <div className="space-y-3">
          <Field label="Nama hadiah"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Poin yang dibutuhkan"><input className="field num" inputMode="numeric" value={edit.points} onChange={(e) => setEdit({ ...edit, points: e.target.value.replace(/\D/g, '') })} /></Field>
          <div className="grid grid-cols-3 gap-2">{[['produk', 'Menu gratis'], ['potongan', 'Potongan tagihan'], ['jam', 'Jam main']].map(([k, t]) => <button key={k} onClick={() => setEdit({ ...edit, kind: k })} className={`btn ${edit.kind === k ? 'btn-main' : 'btn-soft'}`}>{t}</button>)}</div>
          {edit.kind === 'produk'
            ? <Field label="Minuman"><select className="field" value={edit.product_id} onChange={(e) => setEdit({ ...edit, product_id: e.target.value })}><option value="">Pilih</option>
                {products?.filter((p) => !p.partner_id).map((p) => <option key={p.id} value={p.id}>{p.name} ({rupiah(p.price)})</option>)}</select></Field>
            : edit.kind === 'jam' ? <Field label="Menit jam main"><input className="field num" inputMode="numeric" value={edit.minutes || ''} onChange={(e) => setEdit({ ...edit, minutes: e.target.value.replace(/\D/g, '') })} /></Field>
            : <Field label="Nilai potongan"><MoneyInput label="Nilai potongan" value={edit.value} onChange={(v) => setEdit({ ...edit, value: v })} /></Field>}
          <p className="text-xs">Hadiah berupa uang tunai, saldo, atau deposit ditolak sistem.</p>
          <button className="btn btn-main w-full" onClick={() => act(async () => { await post('/pos/rewards', edit); setEdit(null); reload() })}>Simpan</button>
          {edit.id && <button className="btn btn-soft w-full" onClick={() => act(async () => { await post('/pos/rewards', { ...edit, active: false }); setEdit(null); reload() })}>Hapus hadiah</button>}
        </div>
      </Modal>}
    </>
  )
}
