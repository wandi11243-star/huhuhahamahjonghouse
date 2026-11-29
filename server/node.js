// Server untuk hosting biasa (cPanel "Setup Node.js App" di Rumahweb).
// Menyajikan halaman dari folder public/ dan API dari server/app.js, dengan database SQLite di file.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'
import app from './app.js'
import { openD1 } from './d1-sqlite.js'
import schema from '../migrations/0001_init.sql'

// Hasil build berformat CommonJS (Passenger di cPanel menjalankan app.js sebagai CommonJS).
const here = typeof __dirname !== 'undefined' ? __dirname : dirname(fileURLToPath(import.meta.url))
const PUBLIC = join(here, 'public')
// Database di luar folder aplikasi dan public_html, supaya tidak ikut tertimpa saat deploy dan tidak bisa diunduh.
const DB_FILE = process.env.HH_DB || join(homedir(), 'huhuhaha-data', 'huhuhaha.db')
const DB = openD1(DB_FILE, schema)
console.log('database:', DB_FILE)

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
}

async function sendFile(res, file, cache) {
  const data = await readFile(file)
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] || 'application/octet-stream',
    'cache-control': cache ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  res.end(data)
}

async function serveStatic(req, res) {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const file = normalize(join(PUBLIC, path))
  if (file.startsWith(PUBLIC + sep)) {
    try {
      if ((await stat(file)).isFile()) return sendFile(res, file, path.startsWith('/assets/'))
    } catch {}
  }
  // Semua alamat lain (/pos, /m/kode, /k/kode, ...) dibuka oleh aplikasi React.
  return sendFile(res, join(PUBLIC, 'index.html'), false)
}

async function serveApi(req, res) {
  const proto = req.headers['x-forwarded-proto']?.split(',')[0] || (req.socket.encrypted ? 'https' : 'http')
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost'
  const url = `${proto}://${host}${req.url}`
  const method = req.method || 'GET'
  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
  const init = { method, headers }
  if (method !== 'GET' && method !== 'HEAD') { init.body = Readable.toWeb(req); init.duplex = 'half' }
  const r = await app.fetch(new Request(url, init), { DB })
  const out = {}
  r.headers.forEach((v, k) => { if (k !== 'set-cookie') out[k] = v })
  const cookies = r.headers.getSetCookie?.() || []
  if (cookies.length) out['set-cookie'] = cookies
  res.writeHead(r.status, out)
  if (r.body && method !== 'HEAD') Readable.fromWeb(r.body).pipe(res)
  else res.end()
}

const server = createServer(async (req, res) => {
  try {
    if (req.url === '/api' || req.url.startsWith('/api/') || req.url.startsWith('/api?')) await serveApi(req, res)
    else await serveStatic(req, res)
  } catch (e) {
    console.error(e)
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain' })
    res.end('Terjadi gangguan di server.')
  }
})
server.listen(process.env.PORT || 3000, () => console.log('Huhu Haha jalan di port', server.address().port))
