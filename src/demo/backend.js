import initSqlJs from 'sql.js/dist/sql-wasm-inline.js'
import schema from '../../migrations/0001_init.sql?raw'
import app from '../../server/app.js'
import { jar } from './cookie.js'
import { seed, base0 } from './seed.js'

// Statement disimpan dan dipakai ulang: menyiapkan ulang SQL tiap panggilan membuat demo lambat di HP.
const cache = new WeakMap()
function prep(db, sql) {
  let m = cache.get(db)
  if (!m) { m = new Map(); cache.set(db, m) }
  let s = m.get(sql)
  if (!s) { s = db.prepare(sql); m.set(sql, s) }
  return s
}
class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args }
  bind(...args) { return new Stmt(this.db, this.sql, args) }
  rows() {
    const s = prep(this.db, this.sql)
    try {
      s.bind(this.args.map((a) => (a === undefined ? null : a)))
      const out = []; while (s.step()) out.push(s.getAsObject())
      return out
    } finally { s.reset() }
  }
  meta() {
    const id = prep(this.db, 'SELECT last_insert_rowid() AS id')
    try { id.step(); return { changes: this.db.getRowsModified(), last_row_id: id.getAsObject().id } } finally { id.reset() }
  }
  async all() { const results = this.rows(); return { results, meta: { changes: this.db.getRowsModified() } } }
  async first() { return this.rows()[0] ?? null }
  async run() { this.rows(); return { meta: this.meta() } }
}
const d1 = (db) => ({
  prepare: (sql) => new Stmt(db, sql),
  batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out },
})

// Data riwayat 30 hari dibuat sekali saat build (lihat scripts/pack-demo.mjs) lalu digeser ke tanggal hari ini,
// supaya demo terbuka dalam beberapa detik di HP. Hanya kegiatan hari ini yang dibuat saat file dibuka.
function shiftDays(db, days) {
  if (!days) return
  const skip = new Set(['settings', 'holidays'])
  const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")[0].values.map((r) => r[0]).filter((n) => !skip.has(n))
  const far = 40000
  db.exec('BEGIN')
  for (const tb of tables) {
    for (const [, c] of db.exec(`PRAGMA table_info("${tb}")`)[0].values) {
      const q = `"${c}"`
      // Dua langkah lewat tanggal jauh di depan, supaya kolom unik (misalnya hari tutup buku) tidak bertabrakan.
      for (const add of [far, days - far]) {
        db.run(`UPDATE "${tb}" SET ${q}=${q}+? WHERE typeof(${q})='integer' AND ${q}>1500000000000`, [add * 864e5])
        db.run(`UPDATE "${tb}" SET ${q}=date(${q},?) WHERE typeof(${q})='text' AND length(${q})=10 AND ${q} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`, [`${add >= 0 ? '+' : ''}${add} days`])
      }
    }
  }
  db.exec('COMMIT')
}
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) }

export async function startBackend(progress) {
  const SQL = await initSqlJs()
  const snap = window.__HH_SNAP
  let db
  if (snap) {
    progress?.(30)
    const raw = atob(snap.db), bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
    db = new SQL.Database(bytes)
    shiftDays(db, Math.round((base0(Date.now()) - snap.base0) / 864e5))
  } else {
    db = new SQL.Database()
    db.exec(schema)
  }
  const DB = d1(db)
  if (window.__HH_MAKE_SNAP) {
    const r = await seed(db, DB, app, progress, 'history')
    db.exec('VACUUM')
    window.__HH_SNAP_OUT = { db: b64(db.export()), base0: r.base0 }
    return null
  }
  await seed(db, DB, app, progress, snap ? 'today' : 'all')
  const realFetch = window.fetch.bind(window)
  window.fetch = async (url, init = {}) => {
    if (typeof url !== 'string' || !url.startsWith('/api')) return realFetch(url, init)
    return app.fetch(new Request('http://demo' + url, init), { DB })
  }
  // Menjalankan API sebagai perangkat lain, misalnya tiga pemain lain di meja.
  const as = async (token, kind, path, body) => {
    const saved = jar.current
    jar.current = { [kind === 'staff' ? 'hh_staff' : 'hh_member']: token }
    try {
      const r = await window.fetch('/api' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {})
      return await r.json()
    } finally { jar.current = saved }
  }
  return { as, db }
}
