import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, post } from '../../lib/api.js'
import { Felt, Notice, PlayerCard, Wordmark } from './ui.jsx'

// Halaman tujuan saat gantungan NFC ditempel ke HP. Kode gantungan tidak memberi akses: tetap perlu PIN.
export default function Gantungan() {
  const { code } = useParams()
  const nav = useNavigate()
  const [tag, setTag] = useState(null)
  const [pin, setPin] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => {
    (async () => {
      const t = await api(`/public/tag/${code}`)
      const me = await api('/member/me').catch(() => null)
      if (t.linked && me?.id === t.member_id) nav(me.active_table ? '/main' : '/', { replace: true })
      else setTag({ ...t, signedIn: !!me })
    })().catch((e) => setErr(e.message))
  }, [code, nav])
  async function masuk(e) {
    e.preventDefault(); setErr('')
    try { await post('/member/login-tag', { code, pin }); nav('/', { replace: true }) } catch (x) { setErr(x.message) }
  }
  if (!tag) return <Felt nav={false}><Wordmark /><div className="mt-4"><Notice>{err}</Notice></div></Felt>
  if (!tag.linked) return (
    <Felt nav={false}><Wordmark />
      <div className="tile p-5 mt-6"><h2 className="text-2xl font-bold">Gantungan belum terhubung</h2><p className="mt-1">Minta kasir menghubungkan gantungan ini ke akun member kamu.</p></div>
    </Felt>
  )
  return (
    <Felt nav={false}>
      <Wordmark size="text-2xl" />
      <form onSubmit={masuk} className="tile p-4 mt-5 space-y-2">
        <p className="font-bold">Ini gantungan kamu, {tag.nickname}?</p>
        <label className="block text-sm font-semibold space-y-1"><span>PIN 6 angka</span>
          <input className="field num tracking-widest" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value)} required /></label>
        <Notice>{err}</Notice>
        <button className="btn btn-main w-full py-3">Masuk sebagai {tag.nickname}</button>
      </form>
      <div className="mt-6"><PlayerCard card={tag} /></div>
    </Felt>
  )
}
