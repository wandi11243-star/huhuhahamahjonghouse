import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3, BookOpen, Boxes, CalendarDays, ChefHat, ClipboardCheck, Clock, Gift, Grid2x2, Home, LogOut, Menu, Search, Settings,
  ShieldAlert, Soup, Tag, Trophy, Tv, UserCog, Users, X, Lock, Dices,
} from 'lucide-react'
import { api, post, jam } from '../../lib/api.js'
import { usePoll } from '../../lib/hooks.js'
import { Badge, MemberPicker } from './kit.jsx'
import { useLogo } from '../player/ui.jsx'
import Dashboard from './Dashboard.jsx'
import MejaPage from './MejaPage.jsx'
import Tagihan from './Tagihan.jsx'
import Pesanan from './Pesanan.jsx'
import Tetangga from './Tetangga.jsx'
import Produk from './Produk.jsx'
import Laporan from './Laporan.jsx'
import Member from './Member.jsx'
import Pengaturan from './Pengaturan.jsx'
import Reservasi from './Reservasi.jsx'
import Pembukuan from './Pembukuan.jsx'
import TutupHari from './TutupHari.jsx'
import Loyalty from './Loyalty.jsx'
import Game from './Game.jsx'
import Cek from './Cek.jsx'
import AcaraAdmin from './AcaraAdmin.jsx'
import Harga from './Harga.jsx'
import Staf from './Staf.jsx'

const ROLE = { owner: 'Pemilik', kasir: 'Kasir', floor: 'Staf lantai' }

function groups(me, b) {
  const owner = me.role === 'owner'
  const money = me.role !== 'floor'
  return [
    ['Tiap hari', [
      ['/pos', 'Beranda', Home, { end: true }],
      ['/pos/meja', 'Meja & kasir', Grid2x2, { badge: (b?.calls || 0) + (b?.alarm || 0), tone: 'gold' }],
      ['/pos/pesanan', 'Pesanan & dapur', ChefHat, { badge: (b?.pending || 0) + (b?.late || 0) }],
      ['/pos/reservasi', 'Reservasi & antrian', CalendarDays, { badge: b?.queue, tone: 'gold' }],
      ['/pos/game', 'Game & skor', Dices, { badge: b?.hands }],
      ['/pos/member', 'Member', Users],
      ['/pos/acara', 'Acara', Trophy],
      money && ['/pos/tutup', 'Tutup hari', Lock],
    ]],
    ['Uang & laporan', [
      money && ['/pos/laporan', 'Laporan', BarChart3],
      money && ['/pos/pembukuan', owner ? 'Pembukuan' : 'Catat biaya', BookOpen],
      owner && ['/pos/cek', 'Perlu dicek', ShieldAlert],
    ]],
    owner && ['Atur venue', [
      ['/pos/harga', 'Harga & paket', Tag],
      ['/pos/menu', 'Menu & stok', Boxes],
      ['/pos/tetangga', 'Tetangga', Soup],
      ['/pos/loyalty', 'Loyalty & voucher', Gift],
      ['/pos/staf', 'Staf & absen', UserCog],
      ['/pos/pengaturan', 'Pengaturan', Settings],
    ]],
    !owner && ['Saya', [['/pos/staf', 'Absen & shift', Clock]]],
  ].filter(Boolean).map(([g, items]) => [g, items.filter(Boolean)]).filter(([, items]) => items.length)
}

export default function PosApp() {
  const [st, setSt] = useState(null)
  const load = () => api('/staff/status').then(setSt).catch(() => setSt({ names: [], me: null }))
  useEffect(() => { load(); const id = setInterval(load, 5 * 60e3); return () => clearInterval(id) }, [])
  if (!st) return <div className="h-full bg-felt" />
  if (!st.me) return <Masuk st={st} done={load} />
  return <Shell st={st} reload={load} />
}

function Shell({ st, reload }) {
  const logo = useLogo()
  const me = { ...st.me, today: st.today }
  const owner = me.role === 'owner'
  const { data: b } = usePoll('/pos/badges', 8000)
  const [open, setOpen] = useState(false)
  const [find, setFind] = useState(false)
  const nav = useNavigate()
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])
  const g = groups(me, b)
  const current = g.flatMap(([, items]) => items).filter(([to]) => to === '/pos' ? loc.pathname === '/pos' : loc.pathname.startsWith(to)).pop()
  const logout = async () => { await post('/staff/logout'); reload() }
  const side = (
    <div className="flex flex-col h-full">
      <Link to="/pos" className="flex items-center gap-3 px-5 pt-5 pb-4">
        <img src={logo.src} alt="" className="h-14 w-auto shrink-0 drop-shadow-[0_3px_6px_rgba(0,0,0,.35)]" />
        <span className="min-w-0"><span className="block font-display font-extrabold text-base leading-tight">{st.venue || logo.name}</span><span className="block text-xs text-tile/75 mt-0.5 num">Hari usaha {me.today}</span></span>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 pb-3 space-y-5" aria-label="Menu kasir">
        {g.map(([title, items]) => (
          <div key={title}>
            <p className="px-3 mb-1 text-xs font-semibold text-tile/55">{title}</p>
            <ul className="space-y-0.5">{items.map(([to, label, Icon, o = {}]) => (
              <li key={to}><NavLink to={to} end={o.end} className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold ${isActive ? 'bg-tile text-ink shadow-[0_3px_0_var(--color-cinnabar)]' : 'text-tile/90 hover:bg-white/10'}`}>
                <Icon size={18} aria-hidden /> <span className="truncate">{label}</span><Badge n={o.badge} tone={o.tone} />
              </NavLink></li>))}</ul>
          </div>
        ))}
        <div>
          <p className="px-3 mb-1 text-xs font-semibold text-tile/55">Layar</p>
          <ul className="space-y-0.5">
            <li><a href={location.href.includes('#') ? '#/tv' : '/tv'} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-tile/85 hover:bg-felt-light/40"><Tv size={18} aria-hidden /> Papan TV</a></li>
            <li><a href={location.href.includes('#') ? '#/pos/pesanan?layar=semua' : '/pos/pesanan?layar=semua'} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-tile/85 hover:bg-felt-light/40"><ClipboardCheck size={18} aria-hidden /> Layar dapur</a></li>
          </ul>
        </div>
      </nav>
      <div className="p-4 border-t border-tile/10 flex items-center gap-3">
        <span className="size-9 rounded-full bg-felt-light grid place-items-center font-bold">{me.name[0]}</span>
        <span className="flex-1 min-w-0 text-sm"><b className="block truncate">{me.name}</b><span className="text-tile/70 text-xs">{ROLE[me.role]}{me.supervisor && !owner ? ', supervisor' : ''}</span></span>
        <button aria-label="Keluar" className="p-2 rounded-lg hover:bg-felt-light/40" onClick={logout}><LogOut size={18} /></button>
      </div>
    </div>
  )
  return (
    <div className="min-h-full bg-pos lg:flex">
      <aside className="hidden lg:block w-64 shrink-0 bg-festive-side text-tile h-screen sticky top-0 print:hidden border-r-4 border-cinnabar">{side}</aside>
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 print:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button aria-label="Tutup menu" className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-festive-side text-tile">{side}
            <button aria-label="Tutup menu" className="absolute top-4 right-3 p-2 text-tile" onClick={() => setOpen(false)}><X size={20} /></button></aside>
        </div>
      )}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-pos/95 backdrop-blur border-b border-[var(--color-line)] print:hidden">
          <div className="flex items-center gap-2 px-4 md:px-6 h-14">
            <button aria-label="Buka menu" className="lg:hidden p-2 -ml-2" onClick={() => setOpen(true)}><Menu size={22} /></button>
            <p className="font-display font-extrabold text-lg truncate">{current?.[1] || 'Kasir'}</p>
            <span className="flex-1" />
            {me.role !== 'floor' && (b?.shift
              ? <Link to="/pos/tutup" className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-bamboo/15 text-bamboo px-3 py-1 text-xs font-bold"><span className="size-2 rounded-full bg-bamboo" /> Shift sejak {jam(b.shift.opened_at)}</Link>
              : <Link to="/pos/tutup" className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-gold px-3 py-1 text-xs font-bold">Shift belum dibuka</Link>)}
            {b?.calls > 0 && <Link to="/pos/meja" className="inline-flex items-center gap-1.5 rounded-full bg-red-dot text-white px-3 py-1 text-xs font-bold motion-safe:animate-pulse">{b.calls} panggilan</Link>}
            <button onClick={() => setFind(true)} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm text-ink/70 border border-[var(--color-line)] md:w-64"><Search size={16} /><span className="hidden md:inline">Cari member</span></button>
          </div>
        </header>
        <main className="flex-1 min-w-0 p-4 md:p-6">
          <Routes>
            <Route index element={<Dashboard me={me} />} />
            <Route path="meja" element={<MejaPage me={me} />} />
            <Route path="tagihan/:id" element={<Tagihan me={me} />} />
            <Route path="pesanan" element={<Pesanan me={me} />} />
            <Route path="reservasi" element={<Reservasi me={me} />} />
            <Route path="game" element={<Game me={me} />} />
            <Route path="game/:id" element={<Game me={me} />} />
            <Route path="member" element={<Member me={me} />} />
            <Route path="member/:id" element={<Member me={me} />} />
            <Route path="acara" element={<AcaraAdmin me={me} />} />
            <Route path="acara/:id" element={<AcaraAdmin me={me} />} />
            <Route path="staf" element={<Staf me={me} />} />
            {me.role !== 'floor' && <>
              <Route path="laporan" element={<Laporan me={me} />} />
              <Route path="pembukuan" element={<Pembukuan me={me} />} />
              <Route path="tutup" element={<TutupHari me={me} />} />
            </>}
            {owner && <>
              <Route path="cek" element={<Cek />} />
              <Route path="harga" element={<Harga />} />
              <Route path="menu" element={<Produk me={me} />} />
              <Route path="tetangga" element={<Tetangga me={me} />} />
              <Route path="loyalty" element={<Loyalty />} />
              <Route path="pengaturan" element={<Pengaturan />} />
              <Route path="tampilan" element={<Pengaturan tab="venue" />} />
            </>}
            <Route path="*" element={<Navigate to="/pos" replace />} />
          </Routes>
        </main>
      </div>
      {find && <MemberPicker title="Cari member" onClose={() => setFind(false)} onPick={(m) => { setFind(false); nav(`/pos/member/${m.id}`) }} />}
    </div>
  )
}

function Masuk({ st, done }) {
  const logo = useLogo()
  const nav = useNavigate()
  const [by, setBy] = useState(st.names.length ? 'nama' : 'hp')
  const [f, setF] = useState({ id: st.names[0]?.id || '', name: '', phone: '', pin: '' })
  const [err, setErr] = useState('')
  async function submit(e) {
    e.preventDefault(); setErr('')
    try {
      if (st.needs_setup) await post('/staff/setup', { name: f.name, phone: f.phone, pin: f.pin })
      else await post('/staff/login', by === 'hp' ? { phone: f.phone, pin: f.pin } : { id: f.id, pin: f.pin })
      await done(); nav('/pos')
    } catch (x) { setErr(x.message) }
  }
  return (
    <div className="min-h-full bg-festive grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between p-10 text-tile">
        <p className="font-display text-xl font-bold text-tile/80">{st.venue || logo.name}</p>
        <div>
          <img src={logo.src} alt={st.venue || logo.name} className="w-80 max-w-full h-auto mb-6 drop-shadow-[0_10px_24px_rgba(0,0,0,.4)]" />
          <h1 className="text-5xl font-extrabold leading-tight">Meja, kasir, skor, dan pembukuan dalam satu layar.</h1>
          <p className="mt-3 text-tile/80 max-w-md">Masuk dengan PIN staf. Pemilik bisa membuat akun kasir dan staf lantai di menu Staf.</p>
        </div>
        <p className="text-xs text-tile/60">Skor hanya untuk peringkat. Tidak ada taruhan.</p>
      </div>
      <div className="flex items-center justify-center p-4">
        <form onSubmit={submit} className="tile p-6 w-full max-w-sm space-y-3">
          <img src={logo.src} alt="" className="lg:hidden h-28 w-auto mx-auto -mt-2" />
          <h2 className="text-3xl font-extrabold">{st.needs_setup ? 'Buat akun pemilik' : 'Masuk staf'}</h2>
          {st.needs_setup
            ? <>
                <p className="text-sm">Pertama kali dipakai. Akun ini memegang semua pengaturan.</p>
                <label className="block text-sm font-semibold space-y-1"><span>Nama pemilik</span><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
                <label className="block text-sm font-semibold space-y-1"><span>Nomor HP</span><input className="field num" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
              </>
            : <>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-pos p-1">{[['nama', 'Pilih nama'], ['hp', 'Nomor HP']].map(([k, l]) =>
                  <button type="button" key={k} onClick={() => setBy(k)} className={`rounded-lg py-2 text-sm font-semibold ${by === k ? 'bg-felt text-tile' : ''}`}>{l}</button>)}</div>
                {by === 'nama'
                  ? <label className="block text-sm font-semibold space-y-1"><span>Staf</span>
                      <select className="field" value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })}>{st.names.map((n) => <option key={n.id} value={n.id}>{n.name}, {ROLE[n.role]}</option>)}</select></label>
                  : <label className="block text-sm font-semibold space-y-1"><span>Nomor HP</span><input className="field num" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required /></label>}
              </>}
          <label className="block text-sm font-semibold space-y-1"><span>PIN 6 angka</span>
            <input className="field num tracking-[0.5em] text-center text-xl" type="password" inputMode="numeric" maxLength={6} value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, '') })} required /></label>
          {err && <p role="alert" className="rounded-lg bg-red-dot text-white px-3 py-2 text-sm font-semibold">{err}</p>}
          <button className="btn btn-main w-full py-3">{st.needs_setup ? 'Buat akun' : 'Masuk'}</button>
        </form>
      </div>
    </div>
  )
}
