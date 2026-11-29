import { Routes, Route, Navigate } from 'react-router-dom'
import Masuk from './pages/player/Masuk.jsx'
import Beranda from './pages/player/Beranda.jsx'
import Meja from './pages/player/Meja.jsx'
import Ranking from './pages/player/Ranking.jsx'
import Profil from './pages/player/Profil.jsx'
import Gantungan from './pages/player/Gantungan.jsx'
import Kartu from './pages/player/Kartu.jsx'
import Pesan from './pages/player/Pesan.jsx'
import Aturan from './pages/player/Aturan.jsx'
import { AcaraList, AcaraDetail } from './pages/player/Acara.jsx'
import Tv from './pages/Tv.jsx'
import PosApp from './pages/pos/PosApp.jsx'

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Beranda />} />
      <Route path="/masuk" element={<Masuk />} />
      <Route path="/m/:code" element={<Meja />} />
      <Route path="/m/:code/pesan" element={<Pesan />} />
      <Route path="/main" element={<Meja />} />
      <Route path="/aturan" element={<Aturan />} />
      <Route path="/acara" element={<AcaraList />} />
      <Route path="/acara/:id" element={<AcaraDetail />} />
      <Route path="/kartu" element={<Kartu />} />
      <Route path="/ranking" element={<Ranking />} />
      <Route path="/p/:nick" element={<Profil />} />
      <Route path="/k/:code" element={<Gantungan />} />
      <Route path="/tv" element={<Tv />} />
      <Route path="/pos/*" element={<PosApp />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
