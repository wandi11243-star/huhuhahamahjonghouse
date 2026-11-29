import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, useNavigate } from 'react-router-dom'
import '../index.css'
import AppRoutes from '../App.jsx'
import { startBackend } from './backend.js'
import { jar } from './cookie.js'
import { DEMO_TAG } from './seed.js'
import { Nfc, RotateCcw } from 'lucide-react'
import { LOGO } from '../pages/player/ui.jsx'

const VIEW = window.__HH_VIEW || 'mobile'

function Step({ n, title, note, onClick, active }) {
  return (
    <button onClick={onClick} className={`w-full text-left rounded-xl p-3 flex gap-3 ${active ? 'bg-tile text-ink' : 'bg-felt-deep text-tile'}`}>
      <b className="font-display text-xl num w-5 shrink-0">{n}</b>
      <span className="min-w-0"><b className="block leading-tight">{title}</b><span className="text-sm opacity-85">{note}</span></span>
    </button>
  )
}

function Guide({ be, onDone }) {
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [note, setNote] = useState('')
  const go = (n, fn) => async () => { setStep(n); setNote(''); await fn(); onDone?.() }
  const lain = async () => {
    const r = await be.as('m2', 'member', '/play/hand', { code: 'm3-t8d3', kind: 'menang', winner: 0, from: null, input: { mode: 'combos', picks: { 2: 1, 20: 1 } } })
    setNote(r.error ? r.error : 'Koh Ahong mencatat menang sendiri 4 Trio + Naga Merah, 6 poin. Skornya langsung masuk ke semua HP di meja.')
  }
  return (
    <div className="space-y-2">
      <Step n={1} active={step === 1} title="Tempel gantungan NFC" note="Masuk cukup dengan PIN 123456" onClick={go(1, async () => { jar.current = {}; nav(`/k/${DEMO_TAG}`) })} />
      <Step n={2} active={step === 2} title="Lihat profil" note="Form, skor, hand terbaik" onClick={go(2, async () => { jar.current = { hh_member: 'm1' }; nav('/') })} />
      <Step n={3} active={step === 3} title="Tempel HP ke NFC Meja 3" note="Duduk di kursi kosong, sama seperti scan QR" onClick={go(3, async () => { jar.current = { hh_member: 'm1' }; nav('/m/m3-t8d3') })} />
      <Step n={4} active={step === 4} title="Pemain lain mencatat hand" note="Atau tekan Siapa yang menang dan pilih ubin sendiri" onClick={go(4, lain)} />
      <Step n={5} active={step === 5} title="Pesan minum dari meja" note="Pilihan gula dan suhu, kasir tinggal terima" onClick={go(5, async () => { jar.current = { hh_member: 'm1' }; nav('/m/m3-t8d3/pesan') })} />
      <Step n={6} active={step === 6} title="Lihat peringkat" note="Malam ini, minggu, bulan, musim" onClick={go(6, async () => nav('/ranking'))} />
      <Step n={7} active={step === 7} title="Kartu member" note="Deposit, jam main, voucher, tukar poin" onClick={go(7, async () => { jar.current = { hh_member: 'm1' }; nav('/kartu') })} />
      <Step n={8} active={step === 8} title="Panduan poin 108" note="35 kombinasi dengan contoh ubin" onClick={go(8, async () => nav('/aturan'))} />
      <Step n={9} active={step === 9} title="Daftar turnamen" note="Acara venue, hadiah non-uang" onClick={go(9, async () => { jar.current = { hh_member: 'm1' }; nav('/acara') })} />
      <Step n={10} active={step === 10} title="Daftar member baru" note="Isian dan aturan rumah" onClick={go(10, async () => { jar.current = {}; nav('/masuk?mode=daftar') })} />
      {note && <p className="text-sm text-gold font-semibold">{note}</p>}
    </div>
  )
}

function Mobile({ be }) {
  const [sheet, setSheet] = useState(false)
  useEffect(() => { jar.current = { hh_member: 'm1' } }, [])
  const wide = window.innerWidth >= 760
  if (!wide) return (
    <HashRouter>
      <AppRoutes />
      <button onClick={() => setSheet(!sheet)} aria-label="Panduan demo" className="fixed right-3 top-16 z-40 size-12 rounded-full bg-gold text-ink shadow-lg grid place-items-center"><Nfc /></button>
      {sheet && <div className="fixed inset-x-0 bottom-0 z-50 max-h-[80vh] overflow-y-auto bg-festive p-4 rounded-t-2xl">
        <button className="btn btn-soft w-full mb-3" onClick={() => setSheet(false)}>Tutup panduan</button>
        <Guide be={be} onDone={() => setSheet(false)} /></div>}
    </HashRouter>
  )
  return (
    <HashRouter>
      <div className="min-h-screen bg-festive text-tile flex items-center justify-center gap-10 p-6">
        <aside className="w-80">
          <h1><img src={LOGO} alt="Huhuhaha Mahjong House" className="h-36 w-auto drop-shadow-[0_6px_14px_rgba(0,0,0,.35)]" /></h1>
          <p className="mt-1 mb-5 text-tile/85">Demo web app pemain. Klik langkahnya, atau pakai aplikasinya langsung di layar HP.</p>
          <Guide be={be} />
          <button className="mt-4 flex items-center gap-2 underline text-sm" onClick={() => location.reload()}><RotateCcw size={15} /> Ulang demo dari awal</button>
        </aside>
        <div className="relative rounded-[46px] bg-black p-3 shadow-2xl" style={{ width: 414, height: 868, maxHeight: 'calc(100vh - 32px)', transform: 'translateZ(0)' }}>
          <div className="h-full rounded-[36px] overflow-hidden" style={{ transform: 'translateZ(0)' }}>
            <div className="h-full overflow-y-auto"><AppRoutes /></div>
          </div>
        </div>
      </div>
    </HashRouter>
  )
}

function WebTabs() {
  const nav = useNavigate()
  const [tab, setTab] = useState(location.hash.startsWith('#/tv') ? 'tv' : 'pos')
  const open = (k, to) => { setTab(k); nav(to) }
  return (
    <div className="fixed bottom-3 right-3 z-40 flex gap-0.5 rounded-full bg-black/80 p-1 shadow-lg print:hidden">
      {[['pos', 'Kasir', '/pos'], ['tv', 'Layar TV', '/tv'], ['meja', 'HP pemain', '/m/m3-t8d3'], ['rank', 'Peringkat', '/ranking'], ['aturan', 'Panduan', '/aturan']].map(([k, t, to]) => (
        <button key={k} onClick={() => open(k, to)} className={`rounded-full px-3 py-1.5 text-xs font-bold ${tab === k ? 'bg-gold text-ink' : 'text-white'}`}>{t}</button>
      ))}
    </div>
  )
}
function Web() {
  useEffect(() => { jar.current = { hh_staff: 's1', hh_member: 'm1' } }, [])
  return <HashRouter><Start to="/pos" /><AppRoutes /><WebTabs /></HashRouter>
}
function Start({ to }) {
  const nav = useNavigate()
  useEffect(() => { if (!location.hash || location.hash === '#/') nav(to, { replace: true }) }, [nav, to])
  return null
}

const boot = (msg, pct) => {
  const m = document.getElementById('boot-msg'), b = document.getElementById('boot-bar'), h = document.getElementById('boot-hint')
  if (m) m.textContent = msg
  if (b && pct != null) b.style.width = pct + '%'
  if (h) h.textContent = 'Sebentar, biasanya beberapa detik.'
}
boot('Menyiapkan database...', 6)
;(async () => {
  const be = await startBackend((day) => boot(day > 30 ? 'Menyiapkan meja hari ini' : window.__HH_SNAP ? 'Memuat data 30 hari' : `Membuat data contoh, hari ke ${day} dari 30`, 8 + Math.round((day / 31) * 90)))
  if (!be) return
  jar.current = VIEW === 'mobile' ? { hh_member: 'm1' } : { hh_staff: 's1', hh_member: 'm1' }
  createRoot(document.getElementById('root')).render(VIEW === 'mobile' ? <Mobile be={be} /> : <Web />)
})().catch((e) => {
  boot('Demo gagal dimuat: ' + e.message, null)
  const h = document.getElementById('boot-hint'); if (h) h.textContent = 'Coba buka ulang dengan Chrome atau Safari versi terbaru.'
})
