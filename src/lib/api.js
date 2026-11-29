export async function api(path, { method, body } = {}) {
  const res = await fetch('/api' + path, {
    method: method || (body ? 'POST' : 'GET'),
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  })
  let data = null
  try { data = await res.json() } catch { /* respons kosong */ }
  if (!res.ok) {
    const e = new Error(data?.error || 'Tidak bisa terhubung ke server. Cek internet.')
    e.status = res.status
    throw e
  }
  return data
}
export const post = (path, body = {}) => api(path, { method: 'POST', body })

export const rupiah = (n) => (n < 0 ? '-' : '') + 'Rp' + Math.abs(Math.round(n || 0)).toLocaleString('id-ID')
export const fmtPoin = (n) => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
export const jam = (ms) => new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
export const tanggal = (ms) => new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })
export const durasi = (min) => {
  const m = Math.max(0, Math.round(min))
  return m >= 60 ? `${Math.floor(m / 60)}j ${String(m % 60).padStart(2, '0')}m` : `${m}m`
}
export const todayKey = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
export const seasonLabel = (key) => {
  const [y, q] = key.split('-Q')
  return `${['Jan-Mar', 'Apr-Jun', 'Jul-Sep', 'Okt-Des'][+q - 1]} ${y}`
}
