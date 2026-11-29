// Pengganti Cloudflare D1 di atas SQLite bawaan Node (node:sqlite, Node 22.13 ke atas).
// Dipakai saat aplikasi jalan di hosting biasa (cPanel Node.js), bukan di Cloudflare.
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const READS = /^\s*(SELECT|WITH|PRAGMA|VALUES)\b|\bRETURNING\b/i
const val = (a) => (a === undefined ? null : typeof a === 'boolean' ? (a ? 1 : 0) : a)

export function openD1(file, schema) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  // WAL dan busy_timeout: hosting bisa menjalankan beberapa proses aplikasi sekaligus pada file yang sama.
  db.exec('PRAGMA busy_timeout = 5000')
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  const fresh = !db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='settings'").get()
  if (fresh && schema) {
    db.exec('BEGIN IMMEDIATE')
    try { db.exec(schema); db.exec('COMMIT') } catch (e) { db.exec('ROLLBACK'); throw e }
  }

  const cache = new Map()
  const prep = (sql) => {
    let s = cache.get(sql)
    if (!s) { s = db.prepare(sql); cache.set(sql, s) }
    return s
  }
  class Stmt {
    constructor(sql, args = []) { this.sql = sql; this.args = args.map(val) }
    bind(...args) { return new Stmt(this.sql, args) }
    exec() {
      const s = prep(this.sql)
      // Pernyataan yang tidak mengembalikan baris (INSERT/UPDATE/DELETE tanpa RETURNING) dijalankan dengan run().
      if (!READS.test(this.sql)) {
        const r = s.run(...this.args)
        return { results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }
      }
      const results = s.all(...this.args)
      const meta = { changes: 0, last_row_id: Number(prep('SELECT last_insert_rowid() AS id').get().id) }
      return { results, meta }
    }
    async all() { return this.exec() }
    async first(col) { const row = this.exec().results[0] ?? null; return col && row ? row[col] : row }
    async run() { return this.exec() }
    async raw() { return this.exec().results.map((r) => Object.values(r)) }
  }
  return {
    prepare: (sql) => new Stmt(sql),
    // Sama seperti D1: semua pernyataan dalam satu batch berhasil semua atau batal semua.
    batch: async (list) => {
      db.exec('BEGIN IMMEDIATE')
      try {
        const out = list.map((s) => s.exec())
        db.exec('COMMIT')
        return out
      } catch (e) { db.exec('ROLLBACK'); throw e }
    },
    exec: async (sql) => { db.exec(sql); return { count: 0, duration: 0 } },
    _db: db,
  }
}
