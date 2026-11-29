import { Hono } from 'hono'
import { seasonKey, normalizePhone, hashPin, newToken } from './lib.js'
import {
  Fail, fail, onError, all, one, run, body, now, int, settings, audit, AVATARS,
  startSession, endSession, whoami, member, staff, owner, cashier, verifyPin, validPin, createMember, today,
} from './core.js'
import { registerPos } from './pos.js'
import { registerFinance } from './finance.js'
import { registerOps } from './ops.js'
import { registerGame, playerCard, boards, liveInfo } from './game.js'
import { memberWallet } from './wallet.js'

const app = new Hono().basePath('/api')
app.onError(onError)

// ---------- member ----------
app.post('/member/register', async (c) => {
  const input = await body(c)
  try {
    const id = await createMember(c, input)
    await startSession(c, 'member', id)
  } catch (e) {
    if (e instanceof Fail && e.message === 'Nomor HP ini sudah terdaftar.') fail(409, 'Nomor HP ini sudah terdaftar. Silakan masuk.')
    throw e
  }
  return c.json({ ok: true })
})
app.get('/member/wallet', member, async (c) => c.json(await memberWallet(c, c.get('member').id)))
app.post('/member/login', async (c) => {
  const { phone, pin } = await body(c)
  const row = await one(c, 'SELECT * FROM members WHERE phone=?', normalizePhone(phone))
  if (!row) fail(401, 'Nomor HP atau PIN salah.')
  await verifyPin(c, 'members', row, pin)
  if (row.blocked) fail(403, 'Akun ini dinonaktifkan. Hubungi kasir.')
  await startSession(c, 'member', row.id)
  return c.json({ ok: true })
})
app.post('/member/login-tag', async (c) => {
  const { code, pin } = await body(c)
  const row = await one(c, `SELECT m.* FROM nfc_tags t JOIN members m ON m.id=t.member_id WHERE t.code=?`, String(code || ''))
  if (!row) fail(404, 'Gantungan ini belum terhubung ke member. Minta kasir menghubungkan.')
  try { await verifyPin(c, 'members', row, pin) } catch (e) {
    if (e instanceof Fail && e.status === 401) fail(401, 'PIN salah.')
    throw e
  }
  if (row.blocked) fail(403, 'Akun ini dinonaktifkan. Hubungi kasir.')
  await startSession(c, 'member', row.id)
  return c.json({ ok: true })
})
app.post('/member/avatar', member, async (c) => {
  const { avatar } = await body(c)
  if (!AVATARS.includes(avatar)) fail(400, 'Pilih tile yang tersedia.')
  await run(c, 'UPDATE members SET avatar=? WHERE id=?', avatar, c.get('member').id)
  return c.json({ ok: true })
})
app.post('/member/logout', async (c) => { await endSession(c, 'member'); return c.json({ ok: true }) })
app.get('/member/me', member, async (c) => {
  const m = c.get('member')
  const seat = await one(c, `SELECT t.code FROM game_seats gs JOIN games g ON g.id=gs.game_id JOIN tables_ t ON t.id=g.table_id
    WHERE gs.member_id=? AND gs.left_at IS NULL AND g.status='main'`, m.id)
  return c.json({ ...(await playerCard(c, m)), id: m.id, name: m.name, phone: m.phone, active_table: seat?.code || null })
})
app.get('/public/player/:nick', async (c) => {
  const m = await one(c, 'SELECT id,nickname,avatar,created_at FROM members WHERE nickname=? AND blocked=0', c.req.param('nick'))
  if (!m) fail(404, 'Pemain tidak ditemukan.')
  return c.json(await playerCard(c, m))
})
app.get('/public/tag/:code', async (c) => {
  const m = await one(c, `SELECT m.id,m.nickname,m.avatar,m.created_at FROM nfc_tags t JOIN members m ON m.id=t.member_id
    WHERE t.code=? AND m.blocked=0`, c.req.param('code'))
  if (!m) return c.json({ linked: false })
  return c.json({ linked: true, member_id: m.id, ...(await playerCard(c, m)) })
})
app.get('/public/venue', async (c) => {
  const s = await settings(c)
  return c.json({ name: s.venue_name, tagline: s.venue_tagline, address: s.venue_address, logo: s.venue_logo, whatsapp: s.venue_whatsapp, rule: s.game_ruleset })
})
app.get('/public/tv', async (c) => {
  const t = now()
  const [board, live, champs, s, next] = await Promise.all([
    boards(c),
    all(c, `SELECT t.name, g.started_at, g.id AS game_id,
        (SELECT COUNT(*) FROM game_seats x WHERE x.game_id=g.id AND x.left_at IS NULL) AS players,
        (SELECT COUNT(*) FROM hands h WHERE h.game_id=g.id AND h.status!='batal' AND h.kind IN ('menang','seri')) AS hands
      FROM games g JOIN tables_ t ON t.id=g.table_id WHERE g.status='main' ORDER BY t.sort, t.id`),
    all(c, `SELECT a.season,a.prize,m.nickname FROM season_awards a JOIN members m ON m.id=a.member_id WHERE a.rank=1 ORDER BY a.season DESC LIMIT 1`),
    settings(c),
    one(c, `SELECT id,name,starts_at,kind FROM events WHERE status IN ('daftar','main') AND starts_at>=? ORDER BY starts_at LIMIT 1`, t - 6 * 3600e3),
  ])
  return c.json({
    venue: s.venue_name, tagline: s.venue_tagline, now: t, ...board, season_key: seasonKey(t), live, live_info: await liveInfo(c),
    champion: champs[0] || null, next_event: next || null,
    tables: (await one(c, 'SELECT COUNT(*) AS n FROM tables_ WHERE active=1')).n,
  })
})

// ---------- staf ----------
app.get('/staff/status', async (c) => {
  const n = (await one(c, 'SELECT COUNT(*) AS n FROM staff')).n
  const id = await whoami(c, 'staff')
  const me = id ? await one(c, 'SELECT id,name,role,supervisor FROM staff WHERE id=? AND active=1', id) : null
  const names = n ? await all(c, 'SELECT id,name,role FROM staff WHERE active=1 ORDER BY id') : []
  const s = await settings(c)
  return c.json({ needs_setup: n === 0, me, names, today: await today(c), venue: s.venue_name, cutoff: s.day_cutoff })
})
app.post('/staff/setup', async (c) => {
  if ((await one(c, 'SELECT COUNT(*) AS n FROM staff')).n) fail(409, 'Pemilik sudah dibuat.')
  const { name, pin, phone } = await body(c)
  if (String(name || '').trim().length < 2) fail(400, 'Isi nama pemilik.')
  if (!validPin(pin)) fail(400, 'PIN harus 6 angka.')
  const r = await run(c, `INSERT INTO staff(name,role,phone,supervisor,pin_hash,created_at) VALUES (?,'owner',?,1,?,?)`,
    String(name).trim(), phone ? normalizePhone(phone) : '', await hashPin(String(pin)), now())
  await startSession(c, 'staff', r.meta.last_row_id)
  return c.json({ ok: true })
})
app.post('/staff/login', async (c) => {
  const { id, phone, pin } = await body(c)
  const row = phone
    ? await one(c, 'SELECT * FROM staff WHERE phone=? AND active=1', normalizePhone(phone))
    : await one(c, 'SELECT * FROM staff WHERE id=? AND active=1', int(id))
  if (!row) fail(401, phone ? 'Nomor HP tidak terdaftar sebagai staf.' : 'Pilih nama staf.')
  try { await verifyPin(c, 'staff', row, pin) } catch (e) {
    if (e instanceof Fail && e.status === 401) fail(401, 'PIN salah.')
    throw e
  }
  await startSession(c, 'staff', row.id)
  return c.json({ ok: true })
})
app.post('/staff/logout', async (c) => { await endSession(c, 'staff'); return c.json({ ok: true }) })

const pos = new Hono()
pos.use('*', staff)
// Staf lantai mengurus meja, pesanan, dan skor. Uang hanya kasir dan pemilik.
for (const path of ['/finance/*', '/report/*', '/bills/:id/pay', '/bills/:id/discount', '/bills/:id/void', '/members/:id/topup',
  '/members/:id/refund', '/members/:id/hours', '/purchases', '/shifts/*', '/reservations/:id/dp', '/partners/:id/settle']) pos.use(path, cashier)

registerPos(pos)
registerFinance(pos)
registerOps(app, pos)
registerGame(app, pos)

pos.get('/staff', async (c) => c.json(await all(c, `SELECT s.id,s.name,s.role,s.phone,s.supervisor,s.active,
    (SELECT MAX(expires_at) FROM auth_tokens a WHERE a.kind='staff' AND a.ref_id=s.id) AS last_token FROM staff s ORDER BY s.active DESC, s.id`)))
pos.post('/staff', owner, async (c) => {
  const { id, name, role, pin, active, phone, supervisor } = await body(c)
  const r = ['owner', 'kasir', 'floor'].includes(role) ? role : 'kasir'
  const ph = phone ? normalizePhone(phone) : ''
  if (id) {
    if (pin && !validPin(pin)) fail(400, 'PIN harus 6 angka.')
    if (active === false && int(id) === c.get('staff').id) fail(409, 'Akun yang sedang dipakai tidak bisa dinonaktifkan.')
    const cur = await one(c, 'SELECT * FROM staff WHERE id=?', int(id))
    if (!cur) fail(404, 'Staf tidak ditemukan.')
    await run(c, 'UPDATE staff SET name=?,role=?,phone=?,supervisor=?,active=? WHERE id=?',
      String(name || cur.name).trim(), cur.role === 'owner' ? 'owner' : r, phone === undefined ? cur.phone : ph,
      cur.role === 'owner' ? 1 : supervisor === undefined ? cur.supervisor : supervisor ? 1 : 0, active === false ? 0 : 1, int(id))
    if (pin) await run(c, 'UPDATE staff SET pin_hash=?,failed=0,locked_until=0 WHERE id=?', await hashPin(String(pin)), int(id))
  } else {
    if (String(name || '').trim().length < 2) fail(400, 'Isi nama staf.')
    if (!validPin(pin)) fail(400, 'PIN harus 6 angka.')
    await run(c, 'INSERT INTO staff(name,role,phone,supervisor,pin_hash,created_at) VALUES (?,?,?,?,?,?)',
      String(name).trim(), r, ph, supervisor ? 1 : 0, await hashPin(String(pin)), now())
  }
  await audit(c, 'ubah_staf', String(name || id))
  return c.json({ ok: true })
})
pos.post('/members/:id/tag', async (c) => {
  const id = int(c.req.param('id'))
  if (!(await one(c, 'SELECT 1 FROM members WHERE id=?', id))) fail(404, 'Member tidak ditemukan.')
  // Gantungan hilang diganti kode baru, jadi yang lama otomatis tidak berlaku.
  await run(c, 'DELETE FROM nfc_tags WHERE member_id=?', id)
  const code = newToken().replace(/[-_]/g, '').slice(0, 10)
  await run(c, 'INSERT INTO nfc_tags(code,member_id,created_at) VALUES (?,?,?)', code, id, now())
  await audit(c, 'hubungkan_nfc', id)
  return c.json({ code })
})
pos.post('/members/:id/tag/remove', async (c) => {
  await run(c, 'DELETE FROM nfc_tags WHERE member_id=?', int(c.req.param('id')))
  return c.json({ ok: true })
})
pos.post('/members/:id/pin', async (c) => {
  const { pin } = await body(c)
  if (!validPin(pin)) fail(400, 'PIN harus 6 angka.')
  const id = int(c.req.param('id'))
  await run(c, 'UPDATE members SET pin_hash=?,failed=0,locked_until=0 WHERE id=?', await hashPin(String(pin)), id)
  await run(c, `DELETE FROM auth_tokens WHERE kind='member' AND ref_id=?`, id)
  await audit(c, 'reset_pin_member', id)
  return c.json({ ok: true })
})
pos.post('/members/:id/block', owner, async (c) => {
  const { blocked, reason } = await body(c)
  const id = int(c.req.param('id'))
  await run(c, 'UPDATE members SET blocked=? WHERE id=?', blocked ? 1 : 0, id)
  if (blocked) await run(c, `DELETE FROM auth_tokens WHERE kind='member' AND ref_id=?`, id)
  await audit(c, blocked ? 'blokir_member' : 'buka_blokir_member', `${id}: ${reason || ''}`)
  return c.json({ ok: true })
})

app.route('/pos', pos)
export default app
