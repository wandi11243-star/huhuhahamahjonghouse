// Menjalankan API asli di dalam proses Node dengan SQLite di memori (sql.js), tanpa wrangler.
// Pakai: node tests/mem.mjs tests/finance.mjs
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const require = createRequire(import.meta.url)
const initSqlJs = require('sql.js')
const SQL = await initSqlJs()
const db = new SQL.Database()
db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'))
class Stmt {
  constructor(sql, args = []) { this.sql = sql; this.args = args }
  bind(...args) { return new Stmt(this.sql, args) }
  rows() {
    const s = db.prepare(this.sql); s.bind(this.args.map((a) => (a === undefined ? null : a)))
    const out = []; while (s.step()) out.push(s.getAsObject()); s.free()
    return out
  }
  meta() { return { changes: db.getRowsModified(), last_row_id: db.exec('SELECT last_insert_rowid()')[0].values[0][0] } }
  async all() { const results = this.rows(); return { results, meta: this.meta() } }
  async first() { return this.rows()[0] ?? null }
  async run() { this.rows(); return { meta: this.meta() } }
}
const DB = { prepare: (sql) => new Stmt(sql), batch: async (list) => { for (const s of list) await s.run() } }
const { default: app } = await import('../server/app.js')
const realFetch = globalThis.fetch
globalThis.fetch = (url, init) => (String(url).startsWith('http://mem') ? app.fetch(new Request(url, init), { DB }) : realFetch(url, init))
globalThis.__memdb = db
process.env.BASE = 'http://mem'
for (const f of process.argv.slice(2)) await import(pathToFileURL(f).href)
