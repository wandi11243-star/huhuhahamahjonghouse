import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Plus, Printer } from 'lucide-react'
import { post, seasonLabel, tanggal, jam } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Err, Field, Modal, Panel, Tabs, Title, useAct } from './kit.jsx'
import { LOGO } from '../player/ui.jsx'
import { SettingsForm } from './Loyalty.jsx'

function quarterKey(ms) {
  const d = new Date(ms + 7 * 3600e3)
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`
}
const prevKey = () => {
  const [y, q] = quarterKey(Date.now()).split('-Q').map(Number)
  return q === 1 ? `${y - 1}-Q4` : `${y}-Q${q - 1}`
}

const AUDIT = {
  batal_ronde: 'Batal ronde', batal_tagihan: 'Batal tagihan', buka_hari: 'Buka kembali hari', daftar_member_kasir: 'Daftar member', diskon: 'Diskon',
  hubungkan_nfc: 'Hubungkan NFC', isi_deposit: 'Isi deposit', item_manual: 'Item manual', jurnal_manual: 'Jurnal manual', koreksi_poin: 'Koreksi poin',
  kurangi_item: 'Kurangi item', pindah_meja: 'Pindah meja', refund_deposit: 'Pengembalian deposit', reset_pin_member: 'Atur ulang PIN member',
  setor_tetangga: 'Setor tetangga', tetapkan_juara: 'Tetapkan juara', transaksi_kas: 'Transaksi kas', tutup_hari: 'Tutup hari', ubah_meja: 'Ubah meja', ubah_pengaturan: 'Ubah pengaturan',
}

export default function Pengaturan({ tab: initial }) {
  const { data: s, setData } = usePoll('/pos/settings', 0)
  const { data: tb } = usePoll('/pos/tables', 0)
  const [tab, setTab] = useState(initial || 'venue')
  useEffect(() => { if (initial) setTab(initial) }, [initial])
  if (!s) return null
  return (
    <>
      <Title>Pengaturan</Title>
      <Tabs value={tab} onChange={setTab} items={[['venue', 'Tampilan venue'], ['usaha', 'Jam dan struk'], ['meja', 'Meja dan denah'], ['skor', 'Skor dan musim'], ['bayar', 'Pembayaran'], ['tamu', 'Layanan tamu'], ['qr', 'QR dan NFC meja'], ['log', 'Log aktivitas']]} />
      <div className="grid lg:grid-cols-2 gap-4">
        {tab === 'venue' && <>
          <SettingsForm title="Identitas venue" s={s} onSaved={setData} fields={[
            ['venue_name', 'Nama venue', 'text'], ['venue_tagline', 'Kalimat singkat di halaman tamu', 'text'],
            ['venue_address', 'Alamat', 'text'], ['venue_whatsapp', 'WhatsApp venue', 'text', 'Untuk tombol hubungi di halaman tamu dan reservasi.'],
          ]} note="Muncul di halaman pemain, papan TV, struk, dan halaman acara." />
          <Logo s={s} onSaved={setData} />
        </>}
        {tab === 'usaha' && <>
          <SettingsForm title="Struk dan printer" s={s} onSaved={setData} fields={[
            ['receipt_footer', 'Tulisan bawah struk', 'text'], ['receipt_width', 'Lebar kertas (58 atau 80 mm)'],
            ['receipt_copies', 'Jumlah salinan struk'], ['print_kitchen', 'Cetak tiket dapur (1 ya, 0 tidak)'],
          ]} note="Printer thermal Bluetooth atau USB dicetak lewat dialog cetak browser. Pilih ukuran kertas yang sama dengan lebar di atas." />
          <SettingsForm title="Jam usaha dan pajak" s={s} onSaved={setData} fields={[
            ['day_cutoff', 'Pergantian hari usaha (jam)', 'num', 'Isi 4 berarti transaksi jam 01.00 masih masuk hari sebelumnya.'],
            ['open_hours', 'Lama buka per hari (jam)', 'num', 'Dipakai untuk menghitung persen pemakaian meja.'],
            ['tax_pct', 'Pajak daerah (%)', 'num', 'Isi 10 kalau sudah wajib PBJT. Biarkan 0 selama di bawah batas.'],
          ]} />
        </>}
        {tab === 'meja' && <MejaAdmin />}
        {tab === 'skor' && <>
          <SettingsForm title="Aturan skor permainan" s={s} onSaved={setData} fields={[
            ['game_ruleset', 'Aturan utama (orama108, chicken, manual)', 'text'], ['big_hand_faan', 'Hand besar ditahan mulai (poin)', 'num', 'Dicatat pemain dari HP, perlu disetujui staf.'],
            ['min_games_season', 'Minimal game untuk juara musim'], ['beginner_max', 'Batas game kategori pemula'],
            ['check_min_hands', 'Cek pola: minimal hand 30 hari'], ['check_win_pct', 'Cek pola: tingkat menang (%)'],
          ]} note="Skor hanya untuk peringkat. Tidak terhubung ke deposit, poin belanja, atau uang." />
          <Panel title="Hadiah juara musim">
            <SettingsForm title="" s={s} onSaved={setData} fields={[['prize_1', 'Juara 1', 'text'], ['prize_2', 'Juara 2', 'text'], ['prize_3', 'Juara 3', 'text']]}
              note="Hanya hadiah non-uang seperti trofi, medali, atau kaus. Uang, voucher, dan saldo ditolak sistem." />
            <TetapkanJuara />
          </Panel>
        </>}
        {tab === 'bayar' && <>
          <Qris s={s} onSaved={setData} />
          <SettingsForm title="Potongan bank" s={s} onSaved={setData} fields={[
            ['qris_mdr_pct', 'Potongan QRIS (%)'], ['qris_mdr_free_upto', 'QRIS gratis sampai nilai', 'rp'], ['edc_fee_pct', 'Potongan kartu EDC (%)'],
            ['reserve_dp', 'DP reservasi standar', 'rp'],
          ]} note="Aturan Bank Indonesia untuk usaha mikro: 0% sampai Rp500.000, 0,3% di atasnya. Cek lagi ke bank penerbit QRIS Anda." />
        </>}
        {tab === 'tamu' && <SettingsForm title="Layanan dari HP tamu" s={s} onSaved={setData} fields={[
          ['guest_order', 'Tamu bisa pesan dari HP (1 ya, 0 tidak)'], ['kitchen_late_min', 'Pesanan dianggap terlambat setelah (menit)'],
          ['queue_public', 'Tampilkan antrian di halaman publik (1 ya, 0 tidak)'], ['alarm_min', 'Alarm meja sebelum waktu habis (menit)'],
        ]} note="Pesanan dari HP masuk sebagai menunggu konfirmasi. Stok baru dipotong setelah staf menerima." />}
        {tab === 'qr' && <QrMeja tables={tb?.tables || []} />}
        {tab === 'log' && <Log />}
      </div>
    </>
  )
}

function Logo({ s, onSaved }) {
  const [img, setImg] = useState(s.venue_logo)
  const [err, act] = useAct()
  const onFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const im = new Image()
    im.onload = () => {
      const k = Math.min(1, 512 / Math.max(im.width, im.height))
      const c = document.createElement('canvas')
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k)
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
      setImg(c.toDataURL('image/webp', 0.9))
    }
    im.src = URL.createObjectURL(file)
  }
  return (
    <Panel title="Logo">
      <Err>{err}</Err>
      <div className="flex items-center gap-4">
        <span className="size-28 rounded-2xl bg-festive grid place-items-center p-2"><img src={img || LOGO} alt="Logo venue" className="max-h-full max-w-full object-contain" /></span>
        <div className="text-sm"><input aria-label="Unggah logo" type="file" accept="image/*" onChange={onFile} className="block" /><p className="text-xs mt-1 text-ink/60">Logo Huhuhaha Mahjong House sudah terpasang. Unggah hanya kalau ingin mengganti. Pakai PNG dengan latar transparan.</p></div>
      </div>
      <div className="flex gap-2 mt-3">
        <button className="btn btn-main" disabled={img === s.venue_logo} onClick={() => act(async () => onSaved(await post('/pos/settings', { venue_logo: img })))}>Simpan logo</button>
        {s.venue_logo && <button className="btn btn-soft" onClick={() => act(async () => { setImg(''); onSaved(await post('/pos/settings', { venue_logo: '' })) })}>Hapus</button>}
      </div>
    </Panel>
  )
}

function Qris({ s, onSaved }) {
  const [img, setImg] = useState(s.qris_image)
  const [err, act] = useAct()
  const onFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const im = new Image()
    im.onload = () => {
      const scale = Math.min(1, 600 / im.width)
      const c = document.createElement('canvas')
      c.width = im.width * scale; c.height = im.height * scale
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
      setImg(c.toDataURL('image/jpeg', 0.85))
    }
    im.src = URL.createObjectURL(file)
  }
  return (
    <Panel title="Gambar QRIS">
      <Err>{err}</Err>
      {img && <img src={img} alt="QRIS terpasang" className="max-h-52 rounded-lg mb-2" />}
      <input aria-label="Unggah gambar QRIS" type="file" accept="image/*" onChange={onFile} className="text-sm block" />
      <p className="text-xs mt-2">Ditampilkan di layar kasir saat tamu memilih bayar QRIS.</p>
      <button className="btn btn-main mt-3" disabled={img === s.qris_image} onClick={() => act(async () => onSaved(await post('/pos/settings', { qris_image: img })))}>Simpan gambar</button>
    </Panel>
  )
}

function MejaAdmin() {
  const { data, reload } = usePoll('/pos/tables/admin', 0)
  const [edit, setEdit] = useState(null)
  const [err, act] = useAct()
  if (!data) return null
  const type = (id) => data.types.find((x) => x.id === id)?.name
  const rows = Math.max(2, ...data.tables.map((t) => (t.pos_y || 0) + 2))
  const at = (x, y) => data.tables.find((t) => t.active && t.pos_x === x && t.pos_y === y)
  const place = (t, x, y) => act(async () => { await post('/pos/tables/admin', { ...t, pos_x: x, pos_y: y, active: !!t.active }); reload() })
  const [moving, setMoving] = [edit?.moving, (t) => setEdit(t ? { moving: t } : null)]
  return (
    <>
      <Panel title="Daftar meja" right={<button className="btn btn-main py-1.5" onClick={() => setEdit({ name: `Meja ${data.tables.length + 1}`, type_id: data.types[0]?.id, pos_x: 0, pos_y: 0 })}><Plus size={16} /> Tambah meja</button>}>
        <Err>{err}</Err>
        <ul className="text-sm">{data.tables.map((t) => (
          <li key={t.id} className="flex justify-between py-1.5 border-t border-pos first:border-0">
            <span className={t.active ? '' : 'line-through opacity-60'}><b>{t.name}</b>, {type(t.type_id)}</span>
            <span className="flex gap-3"><button className="underline" onClick={() => setMoving(t)}>Atur di denah</button><button className="underline" onClick={() => setEdit({ ...t })}>Ubah</button></span></li>))}</ul>
        <p className="text-xs mt-2">Tarif diatur per jenis meja di menu Harga & paket.</p>
      </Panel>
      <Panel title="Denah">
        <p className="text-sm mb-2">{moving ? `Klik kotak untuk menaruh ${moving.name}.` : 'Pilih "Atur di denah" lalu klik kotak tujuan. Denah dipakai di halaman Meja.'}</p>
        <div className="grid grid-cols-4 gap-2">{Array.from({ length: rows * 4 }, (_, i) => {
          const x = i % 4, y = Math.floor(i / 4), t = at(x, y)
          return <button key={i} disabled={!moving} onClick={() => { place(moving, x, y); setMoving(null) }}
            className={`h-16 rounded-xl text-sm font-bold ${t ? 'bg-felt text-tile' : 'border-2 border-dashed border-[var(--color-line)]'} ${moving ? 'hover:ring-2 ring-gold' : ''}`}>{t?.name || ''}</button>
        })}</div>
      </Panel>
      {edit && !edit.moving && <Modal title={edit.id ? `Ubah ${edit.name}` : 'Tambah meja'} onClose={() => setEdit(null)}>
        <div className="space-y-3">
          <Err>{err}</Err>
          <Field label="Nama"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Jenis meja"><select className="field" value={edit.type_id} onChange={(e) => setEdit({ ...edit, type_id: +e.target.value })}>{data.types.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          {edit.id && <label className="flex gap-2 text-sm"><input type="checkbox" checked={edit.active !== 0 && edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Aktif</label>}
          <button className="btn btn-main w-full" onClick={() => act(async () => { await post('/pos/tables/admin', { ...edit, active: edit.active !== 0 && edit.active !== false }); setEdit(null); reload() })}>Simpan</button>
        </div>
      </Modal>}
    </>
  )
}

function Log() {
  const { data } = usePoll('/pos/audit', 0)
  return (
    <Panel title="200 aktivitas terakhir" className="lg:col-span-2">
      <p className="text-sm mb-2">Semua tindakan sensitif tercatat dan tidak bisa dihapus dari layar ini: diskon, pembatalan, pengembalian dana, koreksi poin, buka kembali hari.</p>
      <ul className="text-sm">{data?.map((a) => (
        <li key={a.id} className="flex justify-between gap-3 py-1.5 border-t border-pos first:border-0">
          <span><b>{AUDIT[a.action] || a.action}</b> {a.detail}</span><span className="shrink-0 text-xs">{tanggal(a.at)} {jam(a.at)}, {a.staff_name || 'tamu'}</span></li>))}</ul>
    </Panel>
  )
}

function TetapkanJuara() {
  const key = prevKey()
  const [msg, setMsg] = useState('')
  return (
    <div className="mt-4 border-t border-pos pt-3">
      <button className="btn btn-gold w-full" onClick={async () => { setMsg(''); try { await post(`/pos/seasons/${key}/award`); setMsg('Juara musim ditetapkan.') } catch (e) { setMsg(e.message) } }}>Tetapkan juara {seasonLabel(key)}</button>
      {msg && <p className="text-sm mt-1">{msg}</p>}
    </div>
  )
}
function QrMeja({ tables }) {
  const [codes, setCodes] = useState({})
  useEffect(() => {
    tables.forEach(async (t) => {
      const url = await QRCode.toDataURL(`${location.origin}${location.href.includes('#') ? '/#' : ''}/m/${t.code}`, { width: 480, margin: 1, color: { dark: '#2A1512' } })
      setCodes((c) => ({ ...c, [t.id]: url }))
    })
  }, [tables])
  return (
    <Panel title="QR dan NFC meja" className="lg:col-span-2">
      <p className="text-sm mb-2 print:hidden">Stiker NFC di meja berisi alamat yang sama dengan QR. Tulis dengan aplikasi NFC Tools.</p>
      <button className="btn btn-soft mb-3 print:hidden" onClick={() => window.print()}><Printer size={17} /> Cetak semua QR</button>
      <div className="print-area grid grid-cols-2 sm:grid-cols-4 gap-4">
        {tables.map((t) => (
          <div key={t.id} className="text-center break-inside-avoid">
            {codes[t.id] && <img src={codes[t.id]} alt={`QR ${t.name}`} className="w-full" />}
            <p className="font-display font-extrabold text-xl">{t.name}</p>
            <p className="text-xs">Scan atau tempel HP untuk catat skor</p>
            <p className="text-[10px] break-all print:hidden">{location.origin}/m/{t.code}</p>
          </div>
        ))}
      </div>
    </Panel>
  )
}
