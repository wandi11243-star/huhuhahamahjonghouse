// Pembukuan double-entry, tutup hari, dan laporan omzet.
import { addDays, businessRange } from './lib.js'
import { fail, db, all, one, run, body, now, int, settings, audit, owner, today } from './core.js'

export const ACC = {
  KAS: '1-100', BANK: '1-110', PERSEDIAAN: '1-200',
  UTANG_TETANGGA: '2-100', DEPOSIT: '2-200', PAJAK: '2-300', DP: '2-400', PREPAID: '2-500',
  MODAL: '3-100', PRIVE: '3-200',
  SEWA: '4-100', MINUMAN: '4-200', KOMISI: '4-300', LAIN: '4-400', DISKON: '4-900',
  HPP: '5-100', SELISIH_STOK: '5-200', PROMOSI: '6-700', MDR: '6-800', SELISIH_KAS: '6-950',
}
export const cashAccount = (method) => (method === 'tunai' ? ACC.KAS : ACC.BANK)
export const edcFee = (amount, s) => Math.round((amount * (s.edc_fee_pct || 0)) / 100)

// Biaya QRIS per transaksi: gratis sampai batas tertentu, di atasnya persen dari nilai transaksi.
export const mdrFee = (amount, s) => (amount > s.qris_mdr_free_upto ? Math.round((amount * s.qris_mdr_pct) / 100) : 0)

// Semua tulisan uang mengecek ini dulu: hari usaha yang sudah ditutup tidak boleh bertambah transaksi.
export async function assertOpen(c) {
  const day = await today(c)
  const r = await one(c, 'SELECT closed FROM day_closes WHERE day=?', day)
  if (r?.closed) fail(409, `Hari usaha ${day} sudah ditutup. Pemilik bisa membukanya kembali di menu Tutup hari.`)
  return day
}

export async function postJournal(c, { day, ref_type, ref_id = null, memo = '', lines }) {
  const clean = []
  for (const [account, d = 0, cr = 0] of lines) {
    let debit = Math.round(d), credit = Math.round(cr)
    if (debit < 0) { credit -= debit; debit = 0 }
    if (credit < 0) { debit -= credit; credit = 0 }
    const net = Math.min(debit, credit)
    debit -= net; credit -= net
    if (debit || credit) clean.push([account, debit, credit])
  }
  const d = clean.reduce((a, l) => a + l[1], 0), cr = clean.reduce((a, l) => a + l[2], 0)
  if (d !== cr) throw new Error(`Jurnal ${ref_type} #${ref_id} tidak seimbang: debit ${d}, kredit ${cr}`)
  if (!clean.length) return null
  const j = await run(c, 'INSERT INTO journals(business_day,ref_type,ref_id,memo,staff_id,at) VALUES (?,?,?,?,?,?)',
    day, ref_type, ref_id, memo, c.get('staff')?.id ?? null, now())
  const id = j.meta.last_row_id
  await db(c).batch(clean.map(([a, dd, cc]) =>
    db(c).prepare('INSERT INTO journal_lines(journal_id,account,debit,credit) VALUES (?,?,?,?)').bind(id, a, dd, cc)))
  return id
}

// Membalik semua jurnal milik satu referensi, misalnya saat tagihan lunas dibatalkan.
export async function reverseJournals(c, { day, ref_type, ref_id, new_type, memo }) {
  const lines = await all(c, `SELECT l.account, SUM(l.debit) AS debit, SUM(l.credit) AS credit FROM journal_lines l
    JOIN journals j ON j.id=l.journal_id WHERE j.ref_type=? AND j.ref_id=? GROUP BY l.account`, ref_type, ref_id)
  return postJournal(c, { day, ref_type: new_type, ref_id, memo, lines: lines.map((l) => [l.account, l.credit, l.debit]) })
}

const NORMAL_DEBIT = new Set(['aset', 'beban'])
async function balances(c, where, ...args) {
  const rows = await all(c, `SELECT a.code,a.name,a.type,a.system,a.active,
      COALESCE(SUM(l.debit),0) AS debit, COALESCE(SUM(l.credit),0) AS credit
    FROM accounts a LEFT JOIN journal_lines l ON l.account=a.code
      AND l.journal_id IN (SELECT id FROM journals WHERE ${where})
    GROUP BY a.code ORDER BY a.code`, ...args)
  return rows.map((r) => ({ ...r, balance: NORMAL_DEBIT.has(r.type) ? r.debit - r.credit : r.credit - r.debit }))
}
export async function accountBalance(c, code, uptoDay) {
  const r = await one(c, `SELECT COALESCE(SUM(l.debit-l.credit),0) AS v FROM journal_lines l JOIN journals j ON j.id=l.journal_id
    WHERE l.account=? AND j.business_day<=?`, code, uptoDay)
  return r.v
}

function range(c) {
  const from = c.req.query('from'), to = c.req.query('to')
  const ok = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '')
  if (!ok(from) || !ok(to) || from > to) fail(400, 'Rentang tanggal tidak valid.')
  return [from, to]
}
function daysBetween(from, to) {
  const out = []
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d)
  return out
}

// ---------- laporan omzet ----------
export async function salesReport(c, from, to, withPrev = true) {
  const s = await settings(c)
  const days = daysBetween(from, to)
  const W = `status='paid' AND business_day>=? AND business_day<=?`
  const totals = await one(c, `SELECT COUNT(*) AS bills, COALESCE(SUM(table_amount),0) AS tables, COALESCE(SUM(table_minutes),0) AS minutes,
      COALESCE(SUM(self_amount),0) AS self, COALESCE(SUM(other_amount),0) AS other, COALESCE(SUM(partner_amount),0) AS partner,
      COALESCE(SUM(discount),0) AS discount, COALESCE(SUM(tax),0) AS tax, COALESCE(SUM(total),0) AS total,
      COALESCE(SUM(member_id IS NOT NULL),0) AS member_bills, COALESCE(SUM(CASE WHEN member_id IS NOT NULL THEN total END),0) AS member_total
    FROM bills WHERE ${W}`, from, to)
  totals.avg = totals.bills ? Math.round(totals.total / totals.bills) : 0
  const byMethod = await all(c, `SELECT method, COUNT(*) AS n, SUM(amount) AS amount, SUM(fee) AS fee FROM payments
    WHERE voided=0 AND business_day>=? AND business_day<=? GROUP BY method`, from, to)
  const dep = await one(c, `SELECT
      COALESCE(SUM(CASE WHEN kind='topup' THEN amount END),0) AS topup,
      COALESCE(SUM(CASE WHEN kind='bonus' THEN amount END),0) AS bonus,
      COALESCE(SUM(CASE WHEN kind='bayar' THEN -amount END),0) AS used,
      COALESCE(SUM(CASE WHEN kind='refund' THEN -amount END),0) AS refund,
      COALESCE(SUM(CASE WHEN kind='topup' AND method='tunai' THEN amount END),0) AS topup_tunai,
      COALESCE(SUM(CASE WHEN kind='topup' AND method='qris' THEN amount END),0) AS topup_qris
    FROM deposit_moves WHERE business_day>=? AND business_day<=?`, from, to)
  dep.outstanding = (await one(c, 'SELECT COALESCE(SUM(amount),0) AS v FROM deposit_moves')).v
  dep.members = (await one(c, 'SELECT COUNT(*) AS v FROM (SELECT member_id FROM deposit_moves GROUP BY member_id HAVING SUM(amount)>0)')).v
  const series = await all(c, `SELECT business_day AS day, COUNT(*) AS bills, SUM(total) AS total, SUM(table_amount) AS tables,
      SUM(self_amount+other_amount+partner_amount) AS fnb FROM bills WHERE ${W} GROUP BY business_day`, from, to)
  const map = Object.fromEntries(series.map((r) => [r.day, r]))
  const hours = await all(c, `SELECT CAST(strftime('%H', (paid_at+25200000)/1000, 'unixepoch') AS INTEGER) AS hour,
      COUNT(*) AS bills, SUM(total) AS total FROM bills WHERE ${W} GROUP BY hour ORDER BY hour`, from, to)
  const tables = await all(c, `SELECT t.id, t.name, COUNT(b.id) AS sessions, COALESCE(SUM(b.table_minutes),0) AS minutes,
      COALESCE(SUM(b.table_amount),0) AS revenue
    FROM tables_ t LEFT JOIN table_sessions ts ON ts.table_id=t.id
      LEFT JOIN bills b ON b.session_id=ts.id AND b.status='paid' AND b.business_day>=? AND b.business_day<=?
    WHERE t.active=1 GROUP BY t.id ORDER BY t.sort, t.id`, from, to)
  const capacity = days.length * s.open_hours * 60
  const items = await all(c, `SELECT i.name, i.category, i.partner_id IS NOT NULL AS partner, i.product_id IS NULL AS custom,
      SUM(i.qty) AS qty, SUM(i.price*i.qty) AS sales, SUM(i.cost*i.qty) AS cost
    FROM bill_items i JOIN bills b ON b.id=i.bill_id
    WHERE i.voided=0 AND b.status='paid' AND b.business_day>=? AND b.business_day<=?
    GROUP BY i.name, i.partner_id ORDER BY sales DESC`, from, to)
  const byStaff = await all(c, `SELECT COALESCE(st.name,'-') AS name, COUNT(*) AS bills, SUM(b.total) AS total FROM bills b
    LEFT JOIN staff st ON st.id=b.staff_id WHERE b.status='paid' AND b.business_day>=? AND b.business_day<=? GROUP BY b.staff_id ORDER BY total DESC`, from, to)
  const [rs, re] = [businessRange(from, s.day_cutoff)[0], businessRange(to, s.day_cutoff)[1]]
  const newMembers = (await one(c, 'SELECT COUNT(*) AS v FROM members WHERE created_at>=? AND created_at<?', rs, re)).v
  const rounds = (await one(c, `SELECT COUNT(*) AS v FROM games WHERE status='selesai' AND ended_at>=? AND ended_at<?`, rs, re)).v
  const hands = (await one(c, `SELECT COUNT(*) AS v FROM hands WHERE status!='batal' AND kind IN ('menang','seri') AND at>=? AND at<?`, rs, re)).v
  const modes = await all(c, `SELECT COALESCE(table_mode,'terbuka') AS mode, COUNT(*) AS n, SUM(table_amount) AS amount, SUM(table_minutes) AS minutes
    FROM bills WHERE ${W} AND session_id IS NOT NULL GROUP BY table_mode`, from, to)
  const types = await all(c, `SELECT COALESCE(table_type,'-') AS type, COUNT(*) AS n, SUM(table_amount) AS amount, SUM(table_minutes) AS minutes
    FROM bills WHERE ${W} AND session_id IS NOT NULL GROUP BY table_type`, from, to)
  const hh = await one(c, `SELECT COALESCE(SUM(table_hh),0) AS amount FROM bills WHERE ${W}`, from, to)
  const categories = await all(c, `SELECT i.category, SUM(i.qty) AS qty, SUM(i.price*i.qty) AS sales FROM bill_items i JOIN bills b ON b.id=i.bill_id
    WHERE i.voided=0 AND b.status='paid' AND b.business_day>=? AND b.business_day<=? GROUP BY i.category ORDER BY sales DESC`, from, to)
  const source = await all(c, `SELECT i.source, COUNT(*) AS n, SUM(i.price*i.qty) AS sales FROM bill_items i JOIN bills b ON b.id=i.bill_id
    WHERE i.voided=0 AND b.status='paid' AND b.business_day>=? AND b.business_day<=? GROUP BY i.source`, from, to)
  const slow = await all(c, `SELECT i.name, COUNT(*) AS n, ROUND(AVG((i.ready_at-i.added_at)/60000.0)) AS minutes FROM bill_items i JOIN bills b ON b.id=i.bill_id
    WHERE i.ready_at IS NOT NULL AND b.business_day>=? AND b.business_day<=? GROUP BY i.name ORDER BY minutes DESC LIMIT 5`, from, to)
  const unsold = await all(c, `SELECT name FROM products WHERE active=1 AND partner_id IS NULL AND id NOT IN (
    SELECT i.product_id FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE i.voided=0 AND b.status='paid' AND b.business_day>=? AND b.business_day<=? AND i.product_id IS NOT NULL)`, from, to)
  const sessions = await all(c, `SELECT table_id, started_at, COALESCE(ended_at, ?) AS ended_at FROM table_sessions WHERE started_at<? AND COALESCE(ended_at, ?)>?`, now(), re, now(), rs)
  const tableCount = (await one(c, 'SELECT COUNT(*) AS n FROM tables_ WHERE active=1')).n
  const heat = days.map((d) => {
    const [a] = businessRange(d, s.day_cutoff)
    return { day: d, hours: Array.from({ length: 24 }, (_, k) => {
      const hs = a + k * 3600e3, he = hs + 3600e3
      const used = sessions.reduce((acc, x) => acc + Math.max(0, Math.min(he, x.ended_at) - Math.max(hs, x.started_at)), 0)
      return tableCount ? Math.round((used / (3600e3 * tableCount)) * 100) : 0
    }) }
  })
  const reservations = await one(c, `SELECT COUNT(*) AS n, COALESCE(SUM(status='datang'),0) AS came, COALESCE(SUM(status='tidak_datang'),0) AS noshow,
    COALESCE(SUM(status='batal'),0) AS cancelled FROM reservations WHERE start_at>=? AND start_at<?`, rs, re)
  const shifts = await all(c, `SELECT sh.*, st.name AS staff_name FROM shifts sh JOIN staff st ON st.id=sh.staff_id WHERE sh.opened_at>=? AND sh.opened_at<? ORDER BY sh.id`, rs, re)
  const voids = await one(c, `SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS total FROM bills WHERE status='void' AND business_day>=? AND business_day<=?`, from, to)
  // Pajak daerah Pekanbaru: makanan dan minuman dikecualikan bila omzet tidak lebih dari Rp15 juta per bulan.
  const month = to.slice(0, 7)
  const fnbMonth = (await one(c, `SELECT COALESCE(SUM(self_amount+other_amount+partner_amount),0) AS v FROM bills
    WHERE status='paid' AND substr(business_day,1,7)=?`, month)).v
  let prev = null
  if (withPrev) {
    const len = days.length
    prev = (await salesReport(c, addDays(from, -len), addDays(from, -1), false)).totals
  }
  return {
    from, to, days: days.length, totals, prev, by_method: byMethod, deposit: dep,
    series: days.map((d) => map[d] || { day: d, bills: 0, total: 0, tables: 0, fnb: 0 }),
    hours, items, by_staff: byStaff, new_members: newMembers, rounds, hands, voids, fnb_month: { month, value: fnbMonth },
    modes, types, happy_hour: hh.amount, categories, source, slow, unsold: unsold.map((u) => u.name), heat, reservations, shifts,
    tables: tables.map((t) => ({ ...t, utilization: capacity ? Math.round((t.minutes / capacity) * 100) : 0 })),
    open_hours: s.open_hours,
  }
}

// ---------- tutup hari ----------
async function closePreview(c, day) {
  const s = await settings(c)
  const cash = await accountBalance(c, ACC.KAS, day)
  const moves = await all(c, `SELECT j.ref_type, SUM(l.debit) AS masuk, SUM(l.credit) AS keluar FROM journal_lines l
    JOIN journals j ON j.id=l.journal_id WHERE l.account=? AND j.business_day=? GROUP BY j.ref_type`, ACC.KAS, day)
  const qris = (await one(c, `SELECT
      (SELECT COALESCE(SUM(amount),0) FROM payments WHERE method='qris' AND voided=0 AND business_day=?) +
      (SELECT COALESCE(SUM(amount),0) FROM deposit_moves WHERE kind='topup' AND method='qris' AND business_day=?) +
      (SELECT COALESCE(SUM(dp_amount),0) FROM reservations WHERE dp_method='qris' AND dp_status!='tidak' AND dp_day=?) AS v`, day, day, day)).v
  const shifts = await all(c, `SELECT sh.*, st.name AS staff_name FROM shifts sh JOIN staff st ON st.id=sh.staff_id WHERE sh.closed_at IS NULL`)
  const running = await all(c, `SELECT t.name, ts.started_at FROM table_sessions ts JOIN tables_ t ON t.id=ts.table_id WHERE ts.ended_at IS NULL`)
  const open = await all(c, `SELECT b.id, COALESCE(t.name,b.label) AS place, b.total FROM bills b
    LEFT JOIN table_sessions ts ON ts.id=b.session_id LEFT JOIN tables_ t ON t.id=ts.table_id WHERE b.status='open'`)
  const record = await one(c, 'SELECT d.*, st.name AS staff_name FROM day_closes d LEFT JOIN staff st ON st.id=d.staff_id WHERE d.day=?', day)
  const sales = await salesReport(c, day, day, false)
  return { day, cash_system: cash, cash_moves: moves, qris_system: qris, running, open_bills: open, record, sales, venue: s.venue_name, open_shifts: shifts }
}

const CASH_TYPES = {
  biaya: 'Biaya operasional', modal: 'Setor modal pemilik', prive: 'Ambil uang pemilik',
  pindah: 'Pindah kas dan bank', pendapatan: 'Pendapatan lain',
}

export function registerFinance(pos) {
  pos.get('/report/sales', async (c) => {
    const [from, to] = range(c)
    if (c.get('staff').role !== 'owner') {
      const d = await today(c)
      if (from !== d || to !== d) fail(403, 'Kasir hanya bisa melihat laporan hari ini.')
    }
    return c.json(await salesReport(c, from, to))
  })
  pos.get('/bills/history', async (c) => {
    const day = c.req.query('day') || (await today(c))
    if (c.get('staff').role !== 'owner' && day !== (await today(c))) fail(403, 'Kasir hanya bisa melihat tagihan hari ini.')
    return c.json(await all(c, `SELECT b.id,b.status,b.total,b.method,b.paid_at,b.void_reason,COALESCE(t.name,b.label) AS place,
        m.nickname AS member, st.name AS staff
      FROM bills b LEFT JOIN table_sessions ts ON ts.id=b.session_id LEFT JOIN tables_ t ON t.id=ts.table_id
      LEFT JOIN members m ON m.id=b.member_id LEFT JOIN staff st ON st.id=b.staff_id
      WHERE b.status!='open' AND b.business_day=? ORDER BY b.paid_at DESC, b.id DESC`, day))
  })

  pos.get('/finance/close', async (c) => {
    const day = c.req.query('day') || (await today(c))
    if (c.get('staff').role !== 'owner' && day !== (await today(c))) fail(403, 'Kasir hanya bisa menutup hari ini.')
    return c.json(await closePreview(c, day))
  })
  pos.post('/finance/close', async (c) => {
    const input = await body(c)
    const day = input.day || (await today(c))
    if (c.get('staff').role !== 'owner' && day !== (await today(c))) fail(403, 'Kasir hanya bisa menutup hari ini.')
    const existing = await one(c, 'SELECT closed FROM day_closes WHERE day=?', day)
    if (existing?.closed) fail(409, 'Hari ini sudah ditutup.')
    if (input.cash_counted === '' || input.cash_counted === undefined) fail(400, 'Isi jumlah uang tunai di laci.')
    const counted = int(input.cash_counted), qris = int(input.qris_counted)
    const system = await accountBalance(c, ACC.KAS, day)
    const diff = counted - system
    if (diff) {
      await postJournal(c, {
        day, ref_type: 'selisih_kas', memo: `Selisih kas tutup hari ${day}`,
        lines: diff > 0 ? [[ACC.KAS, diff, 0], [ACC.SELISIH_KAS, 0, diff]] : [[ACC.SELISIH_KAS, -diff, 0], [ACC.KAS, 0, -diff]],
      })
    }
    const prev = await closePreview(c, day)
    await run(c, `INSERT INTO day_closes(day,cash_system,cash_counted,qris_system,qris_counted,note,closed,staff_id,at) VALUES (?,?,?,?,?,?,1,?,?)
      ON CONFLICT(day) DO UPDATE SET cash_system=excluded.cash_system,cash_counted=excluded.cash_counted,qris_system=excluded.qris_system,
      qris_counted=excluded.qris_counted,note=excluded.note,closed=1,staff_id=excluded.staff_id,at=excluded.at`,
      day, system, counted, prev.qris_system, qris, String(input.note || ''), c.get('staff').id, now())
    await audit(c, 'tutup_hari', `${day} selisih kas ${diff}`)
    return c.json(await closePreview(c, day))
  })
  pos.post('/finance/reopen', owner, async (c) => {
    const { day } = await body(c)
    const r = await run(c, 'UPDATE day_closes SET closed=0 WHERE day=? AND closed=1', String(day || ''))
    if (!r.meta.changes) fail(409, 'Hari ini belum ditutup.')
    await audit(c, 'buka_hari', day)
    return c.json({ ok: true })
  })
  pos.get('/finance/closes', owner, async (c) => c.json(await all(c, `SELECT d.*, st.name AS staff_name FROM day_closes d
    LEFT JOIN staff st ON st.id=d.staff_id ORDER BY d.day DESC LIMIT 60`)))

  // ---------- transaksi kas ----------
  pos.post('/finance/cash', async (c) => {
    const { type, account, amount, method, direction, memo } = await body(c)
    const isOwner = c.get('staff').role === 'owner'
    if (!CASH_TYPES[type]) fail(400, 'Pilih jenis transaksi.')
    if (type !== 'biaya' && !isOwner) fail(403, 'Kasir hanya bisa mencatat biaya.')
    const day = await assertOpen(c)
    const n = int(amount)
    if (n <= 0) fail(400, 'Isi jumlah uang.')
    if (!['tunai', 'bank'].includes(method) && type !== 'pindah') fail(400, 'Pilih dibayar dari kas tunai atau bank.')
    const note = String(memo || '').trim()
    if (note.length < 3) fail(400, 'Isi keterangan transaksi.')
    const src = cashAccount(method)
    let lines
    if (type === 'biaya') {
      const acc = await one(c, `SELECT code FROM accounts WHERE code=? AND type='beban' AND active=1`, String(account || ''))
      if (!acc) fail(400, 'Pilih akun biaya.')
      lines = [[acc.code, n, 0], [src, 0, n]]
    } else if (type === 'modal') lines = [[src, n, 0], [ACC.MODAL, 0, n]]
    else if (type === 'prive') lines = [[ACC.PRIVE, n, 0], [src, 0, n]]
    else if (type === 'pendapatan') lines = [[src, n, 0], [ACC.LAIN, 0, n]]
    else lines = direction === 'ke_kas' ? [[ACC.KAS, n, 0], [ACC.BANK, 0, n]] : [[ACC.BANK, n, 0], [ACC.KAS, 0, n]]
    const id = await postJournal(c, { day, ref_type: type, memo: `${CASH_TYPES[type]}: ${note}`, lines })
    await audit(c, 'transaksi_kas', `${type} ${n} ${note}`)
    return c.json({ journal_id: id })
  })
  pos.post('/finance/manual', owner, async (c) => {
    const day = await assertOpen(c)
    const { memo, lines } = await body(c)
    if (String(memo || '').trim().length < 3) fail(400, 'Isi keterangan jurnal.')
    if (!Array.isArray(lines) || lines.length < 2) fail(400, 'Jurnal butuh minimal dua baris.')
    const codes = new Set((await all(c, 'SELECT code FROM accounts')).map((a) => a.code))
    for (const l of lines) if (!codes.has(l.account)) fail(400, `Akun ${l.account} tidak dikenal.`)
    const d = lines.reduce((a, l) => a + int(l.debit), 0), cr = lines.reduce((a, l) => a + int(l.credit), 0)
    if (d !== cr || !d) fail(400, 'Total debit dan kredit harus sama.')
    const id = await postJournal(c, { day, ref_type: 'manual', memo: String(memo), lines: lines.map((l) => [l.account, int(l.debit), int(l.credit)]) })
    await audit(c, 'jurnal_manual', memo)
    return c.json({ journal_id: id })
  })

  // ---------- laporan keuangan (pemilik) ----------
  pos.get('/finance/accounts', async (c) => {
    const rows = await balances(c, '1=1')
    return c.json(c.get('staff').role === 'owner' ? rows : rows.filter((r) => r.type === 'beban').map(({ code, name, type, active }) => ({ code, name, type, active })))
  })
  pos.post('/finance/accounts', owner, async (c) => {
    const { code, name, type, active, create } = await body(c)
    if (String(name || '').trim().length < 2) fail(400, 'Isi nama akun.')
    if (create) {
      if (!/^\d-\d{3}$/.test(code || '')) fail(400, 'Kode akun berformat 6-123.')
      if (!['aset', 'kewajiban', 'modal', 'pendapatan', 'beban'].includes(type)) fail(400, 'Pilih jenis akun.')
      await run(c, 'INSERT INTO accounts(code,name,type) VALUES (?,?,?)', code, String(name).trim(), type)
    } else {
      const a = await one(c, 'SELECT * FROM accounts WHERE code=?', code)
      if (!a) fail(404, 'Akun tidak ditemukan.')
      if (a.system && active === false) fail(409, 'Akun sistem tidak bisa dinonaktifkan.')
      await run(c, 'UPDATE accounts SET name=?,active=? WHERE code=?', String(name).trim(), active === false ? 0 : 1, code)
    }
    return c.json({ ok: true })
  })
  pos.get('/finance/pl', owner, async (c) => {
    const [from, to] = range(c)
    const rows = (await balances(c, 'business_day>=? AND business_day<=?', from, to)).filter((r) => ['pendapatan', 'beban'].includes(r.type))
    const pick = (re) => rows.filter((r) => re.test(r.code) && (r.debit || r.credit || r.active))
    const revenue = pick(/^4-/), cogs = pick(/^5-/), opex = pick(/^6-/)
    const sum = (list) => list.reduce((a, r) => a + r.balance, 0)
    const R = sum(revenue), C = sum(cogs), O = sum(opex)
    return c.json({ from, to, revenue, cogs, opex, total_revenue: R, total_cogs: C, gross: R - C, total_opex: O, net: R - C - O })
  })
  pos.get('/finance/balance', owner, async (c) => {
    const to = c.req.query('to') || (await today(c))
    const rows = await balances(c, 'business_day<=?', to)
    const of = (t) => rows.filter((r) => r.type === t && (r.debit || r.credit || r.system))
    const sum = (list) => list.reduce((a, r) => a + r.balance, 0)
    const earnings = sum(of('pendapatan')) - sum(of('beban'))
    const assets = of('aset'), liab = of('kewajiban'), equity = of('modal')
    const A = sum(assets), L = sum(liab), E = sum(equity) + earnings
    const depositLedger = rows.find((r) => r.code === ACC.DEPOSIT).balance
    const depositMembers = (await one(c, 'SELECT COALESCE(SUM(amount),0) AS v FROM deposit_moves')).v
    return c.json({ to, assets, liabilities: liab, equity, earnings, total_assets: A, total_liabilities: L, total_equity: E,
      balanced: A === L + E, deposit_check: { ledger: depositLedger, members: depositMembers } })
  })
  pos.get('/finance/ledger', owner, async (c) => {
    const [from, to] = range(c)
    const code = c.req.query('account')
    const acc = await one(c, 'SELECT * FROM accounts WHERE code=?', code)
    if (!acc) fail(404, 'Akun tidak ditemukan.')
    const sign = NORMAL_DEBIT.has(acc.type) ? 1 : -1
    const open = (await one(c, `SELECT COALESCE(SUM(l.debit-l.credit),0) AS v FROM journal_lines l JOIN journals j ON j.id=l.journal_id
      WHERE l.account=? AND j.business_day<?`, code, from)).v * sign
    const lines = await all(c, `SELECT j.id AS journal_id, j.business_day AS day, j.at, j.ref_type, j.ref_id, j.memo, l.debit, l.credit
      FROM journal_lines l JOIN journals j ON j.id=l.journal_id WHERE l.account=? AND j.business_day>=? AND j.business_day<=?
      ORDER BY j.business_day, j.id LIMIT 2000`, code, from, to)
    let bal = open
    return c.json({ account: acc, from, to, opening: open, lines: lines.map((l) => ({ ...l, balance: (bal += (l.debit - l.credit) * sign) })), closing: bal })
  })
  pos.get('/finance/journals', owner, async (c) => {
    const [from, to] = range(c)
    const js = await all(c, `SELECT j.*, st.name AS staff_name FROM journals j LEFT JOIN staff st ON st.id=j.staff_id
      WHERE j.business_day>=? AND j.business_day<=? ORDER BY j.id DESC LIMIT 500`, from, to)
    const lines = js.length ? await all(c, `SELECT l.*, a.name FROM journal_lines l JOIN accounts a ON a.code=l.account
      WHERE l.journal_id IN (${js.map(() => '?').join(',')}) ORDER BY l.id`, ...js.map((j) => j.id)) : []
    return c.json(js.map((j) => ({ ...j, lines: lines.filter((l) => l.journal_id === j.id) })))
  })
  pos.get('/finance/cashflow', owner, async (c) => {
    const [from, to] = range(c)
    const rows = await all(c, `SELECT j.ref_type, l.account, SUM(l.debit) AS masuk, SUM(l.credit) AS keluar
      FROM journal_lines l JOIN journals j ON j.id=l.journal_id
      WHERE l.account IN (?,?) AND j.business_day>=? AND j.business_day<=? GROUP BY j.ref_type, l.account`, ACC.KAS, ACC.BANK, from, to)
    const opening = (await one(c, `SELECT COALESCE(SUM(l.debit-l.credit),0) AS v FROM journal_lines l JOIN journals j ON j.id=l.journal_id
      WHERE l.account IN (?,?) AND j.business_day<?`, ACC.KAS, ACC.BANK, from)).v
    return c.json({ from, to, opening, rows })
  })
}
