import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { post } from '../../lib/api.js'
import { Felt, Notice, Wordmark } from './ui.jsx'

const RULES = [
  'Saya berusia 18 tahun ke atas.',
  'Saya bermain tanpa taruhan. Uang, chip bernilai uang, dan catatan utang dilarang.',
  'Skor permainan hanya untuk ranking dan tidak bisa ditukar uang. Poin belanja dan deposit hanya untuk membayar di Huhu Haha.',
  'Saya tidak merokok di dalam ruangan.',
]

export default function Masuk() {
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const next = sp.get('next') || '/'
  const [mode, setMode] = useState(sp.get('mode') === 'daftar' ? 'daftar' : 'masuk')
  const [f, setF] = useState({ name: '', nickname: '', phone: '', pin: '', agreed: false })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function submit(e) {
    e.preventDefault()
    setErr(''); setBusy(true)
    try {
      await post(mode === 'daftar' ? '/member/register' : '/member/login', f)
      nav(next, { replace: true })
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <Felt nav={false}>
      <div className="pt-6 pb-8"><Wordmark size="text-5xl" /></div>
      <form onSubmit={submit} className="tile p-5 space-y-3">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-tile-dim p-1" role="tablist">
          {[['masuk', 'Masuk'], ['daftar', 'Daftar member']].map(([k, t]) => (
            <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => { setMode(k); setErr('') }}
              className={`rounded-lg py-2 font-bold text-sm ${mode === k ? 'bg-felt text-white' : 'text-ink'}`}>{t}</button>
          ))}
        </div>
        {mode === 'daftar' && <>
          <Lbl t="Nama lengkap"><input className="field" value={f.name} onChange={set('name')} autoComplete="name" required /></Lbl>
          <Lbl t="Nama panggilan di ranking"><input className="field" value={f.nickname} onChange={set('nickname')} maxLength={16} required /></Lbl>
        </>}
        <Lbl t="Nomor HP"><input className="field num" inputMode="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} placeholder="0812..." required /></Lbl>
        <Lbl t="PIN 6 angka"><input className="field num tracking-widest" type="password" inputMode="numeric" pattern="\d{6}" maxLength={6}
          autoComplete={mode === 'daftar' ? 'new-password' : 'current-password'} value={f.pin} onChange={set('pin')} required /></Lbl>
        {mode === 'daftar' && (
          <label className="flex gap-3 rounded-xl bg-tile-dim p-3 text-sm">
            <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[#138A3F]" checked={f.agreed} onChange={set('agreed')} />
            <span><b>Saya setuju aturan rumah:</b>
              <ul className="mt-1 list-disc pl-4 space-y-0.5">{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
            </span>
          </label>
        )}
        <Notice>{err}</Notice>
        <button disabled={busy} className="btn btn-main w-full py-3.5 text-lg">{mode === 'daftar' ? 'Daftar' : 'Masuk'}</button>
        {mode === 'masuk' && <p className="text-sm text-center">Lupa PIN? Minta kasir mengatur ulang.</p>}
      </form>
    </Felt>
  )
}
const Lbl = ({ t, children }) => <label className="block text-sm font-semibold space-y-1"><span>{t}</span>{children}</label>
