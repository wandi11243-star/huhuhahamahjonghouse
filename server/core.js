import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { DAY, businessDay, normalizePhone, hashPin, checkPin, newToken, sha256 } from './lib.js'

// ---------- util ----------
export class Fail extends Error {
  constructor(status, message) { super(message); this.status = status }
}
export const fail = (status, message) => { throw new Fail(status, message) }
export const onError = (err, c) => {
  if (err instanceof Fail) return c.json({ error: err.message }, err.status)
  if (/UNIQUE constraint/.test(err.message)) return c.json({ error: 'Data ini sudah dipakai.' }, 409)
  console.error(err)
  return c.json({ error: 'Terjadi gangguan di server. Coba lagi.' }, 500)
}

export const db = (c) => c.env.DB
export const all = async (c, sql, ...a) => (await db(c).prepare(sql).bind(...a).all()).results
export const one = (c, sql, ...a) => db(c).prepare(sql).bind(...a).first()
export const run = (c, sql, ...a) => db(c).prepare(sql).bind(...a).run()
export const body = async (c) => { try { return await c.req.json() } catch { return {} } }
export const now = () => Date.now()
export const int = (v, fallback = 0) => (Number.isFinite(+v) ? Math.trunc(+v) : fallback)

export const NUMERIC = ['bill_block', 'min_rent_min', 'grace_min', 'alarm_min', 'tax_pct', 'max_discount_pct', 'kasir_discount_pct',
  'big_hand_faan', 'min_games_season', 'beginner_max', 'check_min_hands', 'check_win_pct',
  'day_cutoff', 'open_hours', 'receipt_width', 'print_kitchen', 'receipt_copies', 'qris_mdr_pct', 'qris_mdr_free_upto', 'edc_fee_pct',
  'deposit_max', 'deposit_min_topup', 'deposit_bonus_from', 'deposit_bonus_pct',
  'points_per_rp', 'points_on_partner', 'points_visit', 'points_per_hour', 'points_per_game',
  'tier_window_days', 'tier_silver_spend', 'tier_gold_spend', 'tier_silver_disc', 'tier_gold_disc',
  'guest_order', 'kitchen_late_min', 'queue_public', 'reserve_dp']
export const TEXT_SETTINGS = ['venue_name', 'venue_tagline', 'venue_address', 'venue_logo', 'venue_whatsapp', 'receipt_footer',
  'prize_1', 'prize_2', 'prize_3', 'qris_image', 'game_ruleset']
export async function settings(c) {
  const out = {}
  for (const r of await all(c, 'SELECT key,value FROM settings')) out[r.key] = NUMERIC.includes(r.key) ? +r.value : r.value
  return out
}
export const audit = (c, action, detail = '') =>
  run(c, 'INSERT INTO audit_log(staff_id,action,detail,at) VALUES (?,?,?,?)', c.get('staff')?.id ?? null, action, String(detail), now())

// ---------- auth ----------
export const AVATARS = ['chun', 'hatsu', 'haku', 'east', 'south', 'west', 'north']
export const COOKIE = { member: 'hh_member', staff: 'hh_staff' }
export const TTL = { member: 90 * DAY, staff: 16 * 3600e3 }

export async function startSession(c, kind, id) {
  const token = newToken()
  const expires = now() + TTL[kind]
  await run(c, 'INSERT INTO auth_tokens(token_hash,kind,ref_id,expires_at) VALUES (?,?,?,?)', await sha256(token), kind, id, expires)
  setCookie(c, COOKIE[kind], token, {
    httpOnly: true, sameSite: 'Lax', path: '/', maxAge: Math.floor(TTL[kind] / 1000),
    secure: new URL(c.req.url).protocol === 'https:',
  })
}
export async function endSession(c, kind) {
  const t = getCookie(c, COOKIE[kind])
  if (t) await run(c, 'DELETE FROM auth_tokens WHERE token_hash=?', await sha256(t))
  deleteCookie(c, COOKIE[kind], { path: '/' })
}
export async function whoami(c, kind) {
  const t = getCookie(c, COOKIE[kind])
  if (!t) return null
  const row = await one(c, 'SELECT ref_id,expires_at FROM auth_tokens WHERE token_hash=? AND kind=?', await sha256(t), kind)
  if (!row || row.expires_at < now()) return null
  return row.ref_id
}
export const member = async (c, next) => {
  const id = await whoami(c, 'member')
  const m = id && (await one(c, 'SELECT id,name,nickname,phone,avatar,created_at,blocked FROM members WHERE id=?', id))
  if (!m) fail(401, 'Masuk dulu untuk melanjutkan.')
  if (m.blocked) fail(403, 'Akun ini dinonaktifkan. Hubungi kasir.')
  c.set('member', m)
  await next()
}
export const staff = async (c, next) => {
  const id = await whoami(c, 'staff')
  const s = id && (await one(c, 'SELECT id,name,role,active,supervisor FROM staff WHERE id=?', id))
  if (!s || !s.active) fail(401, 'Masuk dulu untuk melanjutkan.')
  c.set('staff', s)
  await next()
}
// Kasir dan pemilik. Staf lantai tidak memegang uang.
export const cashier = async (c, next) => {
  if (c.get('staff').role === 'floor') fail(403, 'Staf lantai tidak bisa melakukan ini. Minta kasir.')
  await next()
}
// Tindakan sensitif: pemilik atau supervisor langsung, kasir biasa perlu PIN supervisor.
export async function needSupervisor(c, approval, what) {
  const me = c.get('staff')
  if (me.role === 'owner' || me.supervisor) return me.id
  if (!approval?.staff_id) fail(403, `${what} perlu persetujuan supervisor. Minta supervisor memasukkan PIN.`)
  const sup = await one(c, 'SELECT * FROM staff WHERE id=? AND active=1', int(approval.staff_id))
  if (!sup || !(sup.role === 'owner' || sup.supervisor)) fail(403, 'Yang menyetujui harus pemilik atau supervisor.')
  try { await verifyPin(c, 'staff', sup, approval.pin) } catch (e) {
    if (e instanceof Fail && e.status === 401) fail(401, `PIN ${sup.name} salah.`)
    throw e
  }
  return sup.id
}
export const owner = async (c, next) => {
  if (c.get('staff').role !== 'owner') fail(403, 'Hanya pemilik yang bisa melakukan ini.')
  await next()
}

export async function verifyPin(c, table, row, pin) {
  if (row.locked_until > now()) {
    fail(429, `PIN salah terlalu sering. Coba lagi ${Math.ceil((row.locked_until - now()) / 60000)} menit lagi.`)
  }
  if (await checkPin(String(pin || ''), row.pin_hash)) {
    if (row.failed) await run(c, `UPDATE ${table} SET failed=0,locked_until=0 WHERE id=?`, row.id)
    return
  }
  const failed = row.failed + 1
  await run(c, `UPDATE ${table} SET failed=?,locked_until=? WHERE id=?`,
    failed >= 5 ? 0 : failed, failed >= 5 ? now() + 15 * 60000 : 0, row.id)
  fail(401, 'Nomor HP atau PIN salah.')
}
export const validPin = (p) => /^\d{6}$/.test(String(p || ''))

export async function today(c) {
  const s = await settings(c)
  return businessDay(now(), s.day_cutoff)
}

// Kode member 6 huruf untuk dicari kasir. Tanpa huruf yang mirip angka.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function memberCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('')
}
export async function createMember(c, { name, nickname, phone, pin, agreed }) {
  const n = String(name || '').trim(), nick = String(nickname || '').trim(), ph = normalizePhone(phone)
  if (n.length < 2) fail(400, 'Isi nama lengkap.')
  if (nick.length < 2 || nick.length > 16) fail(400, 'Nama panggilan 2 sampai 16 huruf.')
  if (!/^62\d{8,13}$/.test(ph)) fail(400, 'Nomor HP tidak valid.')
  if (!validPin(pin)) fail(400, 'PIN harus 6 angka.')
  if (!agreed) fail(400, 'Setujui aturan rumah untuk mendaftar.')
  if (await one(c, 'SELECT 1 FROM members WHERE phone=?', ph)) fail(409, 'Nomor HP ini sudah terdaftar.')
  if (await one(c, 'SELECT 1 FROM members WHERE nickname=?', nick)) fail(409, 'Nama panggilan sudah dipakai. Pilih yang lain.')
  const t = now()
  let code = memberCode()
  while (await one(c, 'SELECT 1 FROM members WHERE member_code=?', code)) code = memberCode()
  const r = await run(c, 'INSERT INTO members(name,nickname,phone,member_code,pin_hash,agreed_at,created_at) VALUES (?,?,?,?,?,?,?)',
    n, nick, ph, code, await hashPin(String(pin)), t, t)
  return r.meta.last_row_id
}
