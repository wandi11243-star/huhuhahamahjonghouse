// Permainan: game per meja, catat hand, kong, penalti, peringkat, cek pola main, acara.
// Skor hanya untuk peringkat. Tidak ada uang, saldo, atau poin belanja yang bergantung pada menang.
import { weekRange, monthRange, seasonKey, seasonRange, businessRange, businessDay, prizeIsMoney, DAY } from './lib.js'
import { fail, db, all, one, run, body, now, int, settings, audit, member, owner, whoami } from './core.js'
import {
  RULESETS, COMBO, evaluateTiles, scoreCombos, instantHand, handScores, kongScores, penaltyScores, WIND_NAMES,
} from '../shared/mahjong.js'

const J = (v, d) => { try { return JSON.parse(v) } catch { return d } }

// ---------- keadaan game ----------
export async function liveGame(c, tableId) {
  return one(c, `SELECT * FROM games WHERE table_id=? AND status='main'`, tableId)
}
async function seatsOf(c, gameId) {
  return all(c, `SELECT gs.seat, gs.member_id, gs.guest_name, gs.joined_at, m.nickname, m.avatar
    FROM game_seats gs LEFT JOIN members m ON m.id=gs.member_id WHERE gs.game_id=? AND gs.left_at IS NULL ORDER BY gs.seat`, gameId)
}
function position(game, hands) {
  const r = RULESETS[game.ruleset] || RULESETS.orama108
  const per = r.hands || 8
  const k = hands.filter((h) => h.status !== 'batal' && ['menang', 'seri', 'manual'].includes(h.kind)).length
  const babak = per ? Math.floor(k / per) : 0
  return {
    index: k, no: k + 1, per, babak, in_babak: per ? (k % per) + 1 : k + 1,
    round_wind: babak % 4, dealer: (game.first_dealer + k) % 4,
  }
}
export async function gameView(c, game, viewer = {}) {
  const [seats, hands, log] = await Promise.all([
    game.status === 'main' ? seatsOf(c, game.id) : all(c, `SELECT gs.seat, gs.member_id, gs.guest_name, gs.joined_at, m.nickname, m.avatar
      FROM game_seats gs LEFT JOIN members m ON m.id=gs.member_id WHERE gs.id IN (SELECT MAX(id) FROM game_seats WHERE game_id=? GROUP BY seat) ORDER BY gs.seat`, game.id),
    all(c, `SELECT h.*, m.nickname AS by_member, st.name AS by_staff FROM hands h
      LEFT JOIN members m ON m.id=h.recorded_by_member LEFT JOIN staff st ON st.id=h.recorded_by_staff
      WHERE h.game_id=? ORDER BY h.id`, game.id),
    viewer.staff ? all(c, `SELECT l.*, m.nickname, st.name AS staff_name FROM game_log l LEFT JOIN members m ON m.id=l.member_id
      LEFT JOIN staff st ON st.id=l.staff_id WHERE l.game_id=? ORDER BY l.id`, game.id) : [],
  ])
  const pos = position(game, hands)
  const totals = [0, 0, 0, 0]
  for (const h of hands.filter((x) => x.status !== 'batal')) J(h.scores, [0, 0, 0, 0]).forEach((v, i) => { totals[i] += v })
  const s = await settings(c)
  const rule = RULESETS[game.ruleset] || RULESETS.orama108
  const bySeat = Object.fromEntries(seats.map((x) => [x.seat, x]))
  const name = (i) => bySeat[i]?.nickname || bySeat[i]?.guest_name || `Kursi ${i + 1}`
  const table = game.table_id ? await one(c, 'SELECT name,code FROM tables_ WHERE id=?', game.table_id) : null
  return {
    id: game.id, status: game.status, ruleset: game.ruleset, rule: { key: rule.key, name: rule.name, short: rule.short, min: rule.minFaan, faan: rule.faan, manual: !!rule.manual },
    table, event_id: game.event_id, event_round: game.event_round,
    started_at: game.started_at, ended_at: game.ended_at, first_dealer: game.first_dealer,
    position: { ...pos, wind_name: WIND_NAMES[pos.round_wind] },
    seats: [0, 1, 2, 3].map((i) => {
      const x = bySeat[i]
      return {
        seat: i, empty: !x, member_id: x?.member_id || null, nickname: x?.nickname || null, guest: x?.guest_name || null,
        avatar: x?.avatar || null, name: name(i), wind: (i - pos.dealer + 4) % 4, dealer: i === pos.dealer, total: totals[i],
        you: !!(viewer.member && x?.member_id === viewer.member),
      }
    }),
    hands: hands.map((h) => {
      const d = J(h.detail, {})
      return {
        id: h.id, no: h.no, kind: h.kind, status: h.status, faan: h.faan, winner: h.winner, from: h.from_seat,
        dealer: h.dealer, round_wind: h.round_wind, scores: J(h.scores, [0, 0, 0, 0]), at: h.at, edited_at: h.edited_at,
        lines: d.lines || [], tiles: d.tiles || null, kong: d.kong || null, note: d.note || '',
        title: handTitle(h, name, d), by: h.by_member || h.by_staff || '',
        mine: !!(viewer.member && h.recorded_by_member === viewer.member),
      }
    }).reverse(),
    log, big_hand: s.big_hand_faan,
  }
}
function handTitle(h, name, d) {
  if (h.kind === 'seri') return 'Seri, tidak ada yang menang'
  if (h.kind === 'kong') return `${name(h.winner)} kong ${d.kong === 'tertutup' ? 'tertutup' : 'terbuka'}`
  if (h.kind === 'penalti') return `Penalti ${name(h.winner)}${d.note ? `: ${d.note}` : ''}`
  if (h.kind === 'manual') return 'Skor ronde'
  if (h.from_seat === null || h.from_seat === undefined) return `${name(h.winner)} tarik sendiri`
  return `${name(h.winner)} makan buangan ${name(h.from_seat)}`
}

// ---------- hitung hand dari masukan ----------
export function computeHand(game, pos, input) {
  const rule = RULESETS[game.ruleset] || RULESETS.orama108
  const kind = input.kind
  if (kind === 'seri') return { kind, faan: 0, scores: [0, 0, 0, 0], detail: {} }
  if (kind === 'kong') {
    const seat = int(input.seat, -1)
    if (seat < 0 || seat > 3) fail(400, 'Pilih siapa yang kong.')
    const k = input.kong === 'tertutup' ? 'tertutup' : 'terbuka'
    if (!rule.kong) fail(409, `Aturan ${rule.name} tidak memberi poin kong.`)
    return { kind, winner: seat, faan: 0, scores: kongScores(game.ruleset, seat, k), detail: { kong: k } }
  }
  if (kind === 'penalti') {
    const seat = int(input.seat, -1)
    if (seat < 0 || seat > 3) fail(400, 'Pilih pemain yang kena penalti.')
    if (!rule.penalty) fail(409, `Aturan ${rule.name} tidak memakai penalti poin.`)
    return { kind, winner: seat, faan: 0, scores: penaltyScores(game.ruleset, seat), detail: { note: String(input.note || 'Salah Hu').slice(0, 60) } }
  }
  if (kind === 'manual') {
    if (!rule.manual) fail(409, 'Skor bebas hanya untuk aturan Skor bebas.')
    const scores = (input.scores || []).slice(0, 4).map((v) => int(v))
    while (scores.length < 4) scores.push(0)
    if (scores.reduce((a, b) => a + b, 0) !== 0) fail(400, `Total skor harus nol. Sekarang ${scores.reduce((a, b) => a + b, 0)}.`)
    if (scores.some((v) => Math.abs(v) > 100000)) fail(400, 'Skor satu ronde terlalu besar.')
    return { kind, faan: 0, scores, detail: {} }
  }
  if (kind !== 'menang') fail(400, 'Jenis hand tidak dikenal.')
  const winner = int(input.winner, -1)
  if (winner < 0 || winner > 3) fail(400, 'Pilih siapa yang menang.')
  const from = input.from === null || input.from === undefined || input.from === '' ? null : int(input.from)
  if (from !== null && (from < 0 || from > 3 || from === winner)) fail(400, 'Pilih siapa yang membuang ubin menang.')
  if (!rule.faan) {
    return { kind, winner, from, faan: 0, scores: handScores(game.ruleset, { winner, from, faan: 0 }), detail: { lines: [] } }
  }
  const ctx = { selfDrawn: from === null, seatWind: (winner - pos.dealer + 4) % 4, roundWind: pos.round_wind }
  let result
  const src = input.input || {}
  if (src.mode === 'instant') {
    result = instantHand(src.instant === '8bunga' ? '8bunga' : '4joker')
    if (from !== null) fail(400, 'Menang instan hanya di giliran sendiri.')
  } else if (src.mode === 'tiles') {
    const tiles = (src.tiles || []).map(String).slice(0, 26)
    result = evaluateTiles(tiles, { ...ctx, concealed: !!src.concealed, noFlowers: !!src.noFlowers })
    if (!result.ok) fail(400, result.reason)
    result.tiles = tiles
  } else {
    const picks = {}
    for (const [k, v] of Object.entries(src.picks || {})) if (COMBO[+k] && int(v) > 0) picks[+k] = Math.min(8, int(v))
    if (ctx.selfDrawn && !picks[19]) picks[17] = 1
    if (!ctx.selfDrawn) { delete picks[17]; delete picks[19] }
    result = scoreCombos(picks, { jokers: int(src.jokers) })
    result.picks = picks
  }
  if (result.faan < rule.minFaan) fail(400, `Baru ${result.faan} poin. Minimal ${rule.minFaan} poin untuk menang. Kalau ini salah hu, catat sebagai penalti.`)
  return {
    kind, winner, from, faan: result.faan,
    scores: handScores(game.ruleset, { winner, from, faan: result.faan }),
    detail: { lines: result.lines, tiles: result.tiles || null, picks: result.picks, mode: src.mode || 'combos', concealed: !!src.concealed },
  }
}

async function writeHand(c, game, computed, pos, by) {
  const s = await settings(c)
  const big = computed.kind === 'menang' && by.member && computed.faan >= s.big_hand_faan
  const t = now()
  const r = await run(c, `INSERT INTO hands(game_id,no,kind,round_wind,dealer,winner,from_seat,faan,detail,scores,status,recorded_by_member,recorded_by_staff,at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, game.id, pos.no, computed.kind, pos.round_wind, pos.dealer,
  computed.winner ?? null, computed.from ?? null, computed.faan, JSON.stringify(computed.detail), JSON.stringify(computed.scores),
  big ? 'tunda' : 'final', by.member || null, by.staff || null, t)
  const id = r.meta.last_row_id
  await writeScores(c, id, game.id, computed)
  if (big) await run(c, `INSERT INTO checks(kind,ref_id,member_id,detail,created_at) VALUES ('hand_besar',?,?,?,?)`,
    id, computed.winner !== undefined ? await seatMember(c, game.id, computed.winner) : null, `${computed.faan} poin di game #${game.id}`, t)
  return id
}
async function seatMember(c, gameId, seat) {
  return (await one(c, 'SELECT member_id FROM game_seats WHERE game_id=? AND seat=? AND left_at IS NULL', gameId, seat))?.member_id || null
}
async function writeScores(c, handId, gameId, computed) {
  const seats = await seatsOf(c, gameId)
  await run(c, 'DELETE FROM hand_scores WHERE hand_id=?', handId)
  const counts = ['menang', 'seri', 'manual'].includes(computed.kind)
  const stmts = seats.filter((x) => x.member_id).map((x) => db(c).prepare('INSERT INTO hand_scores(hand_id,member_id,seat,points,won) VALUES (?,?,?,?,?)')
    .bind(handId, x.member_id, x.seat, computed.scores[x.seat] || 0, counts && computed.kind === 'menang' && computed.winner === x.seat ? 1 : 0))
  if (stmts.length) await db(c).batch(stmts)
}
const log = (c, gameId, text, by = {}) => run(c, 'INSERT INTO game_log(game_id,text,member_id,staff_id,at) VALUES (?,?,?,?,?)', gameId, text, by.member || null, by.staff || null, now())

export async function startGame(c, tableId, sessionId, extra = {}) {
  const s = await settings(c)
  const r = await run(c, 'INSERT INTO games(table_id,session_id,event_id,event_round,ruleset,first_dealer,started_at) VALUES (?,?,?,?,?,?,?)',
    tableId, sessionId, extra.event_id || null, extra.event_round || null, extra.ruleset || s.game_ruleset || 'orama108', 0, now())
  return one(c, 'SELECT * FROM games WHERE id=?', r.meta.last_row_id)
}

// Poin loyalty dari bermain (datang dan jam main), bukan dari menang.
export async function endGame(c, game, by = {}) {
  if (game.status !== 'main') return
  const t = now()
  await run(c, `UPDATE games SET status='selesai',ended_at=? WHERE id=? AND status='main'`, t, game.id)
  const seats = await all(c, 'SELECT * FROM game_seats WHERE game_id=? AND left_at IS NULL', game.id)
  await run(c, 'UPDATE game_seats SET left_at=? WHERE game_id=? AND left_at IS NULL', t, game.id)
  await log(c, game.id, 'Game selesai', by)
  const s = await settings(c)
  const day = businessDay(t, s.day_cutoff)
  const [from] = businessRange(day, s.day_cutoff)
  for (const x of seats.filter((y) => y.member_id)) {
    const minutes = (t - x.joined_at) / 60000
    const pts = []
    if (s.points_visit > 0 && !(await one(c, `SELECT 1 FROM loyalty_moves WHERE member_id=? AND kind='datang' AND at>=?`, x.member_id, from))) pts.push(['datang', s.points_visit, `Datang main ${day}`])
    if (s.points_per_hour > 0 && minutes >= 60) pts.push(['jam', Math.floor(minutes / 60) * s.points_per_hour, `${Math.floor(minutes / 60)} jam main`])
    if (s.points_per_game > 0) pts.push(['game', s.points_per_game, `Game #${game.id}`])
    for (const [kind, p, note] of pts) await run(c, 'INSERT INTO loyalty_moves(member_id,kind,points,note,at) VALUES (?,?,?,?,?)', x.member_id, kind, p, note, t)
  }
}

async function sitMember(c, game, memberId, seatWanted) {
  const mine = await one(c, 'SELECT gs.*, g.status FROM game_seats gs JOIN games g ON g.id=gs.game_id WHERE gs.member_id=? AND gs.left_at IS NULL', memberId)
  if (mine && mine.game_id === game.id) return mine.seat
  if (mine) await run(c, 'UPDATE game_seats SET left_at=? WHERE id=?', now(), mine.id)
  const taken = (await seatsOf(c, game.id)).map((x) => x.seat)
  let seat = seatWanted === undefined || seatWanted === null || seatWanted === '' ? [0, 1, 2, 3].find((n) => !taken.includes(n)) : int(seatWanted)
  if (seat === undefined) fail(409, 'Meja ini sudah penuh 4 pemain.')
  const occupant = await one(c, 'SELECT * FROM game_seats WHERE game_id=? AND seat=? AND left_at IS NULL', game.id, seat)
  if (occupant && occupant.member_id) fail(409, 'Kursi ini sudah ditempati member lain.')
  if (occupant) await run(c, 'UPDATE game_seats SET left_at=? WHERE id=?', now(), occupant.id)
  await run(c, 'INSERT INTO game_seats(game_id,seat,member_id,joined_at) VALUES (?,?,?,?)', game.id, seat, memberId, now())
  return seat
}

// ---------- peringkat ----------
export async function periodRange(c, period, key) {
  const t = now()
  const s = await settings(c)
  if (period === 'malam') return { range: businessRange(key || businessDay(t, s.day_cutoff), s.day_cutoff), label: 'Malam ini' }
  if (period === 'minggu') return { range: weekRange(t, Math.min(0, int(key))), label: 'Minggu ini' }
  if (period === 'bulan') return { range: monthRange(t, Math.min(0, int(key))), label: 'Bulan ini' }
  const k = key || seasonKey(t)
  const range = seasonRange(k)
  if (!range) fail(400, 'Musim tidak dikenal.')
  return { range, label: `Musim ${k}`, season: k }
}
export async function standings(c, from, to, opts = {}) {
  const s = await settings(c)
  const season = seasonKey(from)
  const rows = await all(c, `SELECT m.id AS member_id, m.nickname, m.avatar, SUM(hs.points) AS points,
      COUNT(DISTINCT h.game_id) AS games, SUM(CASE WHEN h.kind IN ('menang','seri') THEN 1 ELSE 0 END) AS hands,
      SUM(hs.won) AS wins, MAX(CASE WHEN hs.won=1 THEN h.faan END) AS best
    FROM hand_scores hs JOIN hands h ON h.id=hs.hand_id JOIN games g ON g.id=h.game_id JOIN members m ON m.id=hs.member_id
    WHERE h.status='final' AND g.ruleset=? AND h.at>=? AND h.at<? AND m.blocked=0
      AND m.id NOT IN (SELECT member_id FROM rank_exclusions WHERE season=?)
      ${opts.event ? 'AND g.event_id=?' : ''}
    GROUP BY m.id ORDER BY points DESC, wins DESC, games ASC, m.id ASC`, opts.ruleset || s.game_ruleset, from, to, season, ...(opts.event ? [opts.event] : []))
  let rank = 0, prev = null
  return rows.map((r, i) => { if (r.points !== prev) { rank = i + 1; prev = r.points } return { ...r, best: r.best || 0, rank } })
}
async function liveMembers(c) {
  return new Set((await all(c, `SELECT gs.member_id FROM game_seats gs JOIN games g ON g.id=gs.game_id WHERE gs.left_at IS NULL AND g.status='main' AND gs.member_id IS NOT NULL`)).map((r) => r.member_id))
}
export async function boards(c) {
  const t = now()
  const s = await settings(c)
  const [malam, minggu, musim] = await Promise.all(['malam', 'minggu', 'musim'].map(async (p) => {
    const { range } = await periodRange(c, p)
    return standings(c, range[0], range[1])
  }))
  const [ss, se] = seasonRange(seasonKey(t))
  const best = await all(c, `SELECT m.id AS member_id, m.nickname, m.avatar, h.faan AS points, h.at
    FROM hands h JOIN hand_scores hs ON hs.hand_id=h.id AND hs.won=1 JOIN members m ON m.id=hs.member_id JOIN games g ON g.id=h.game_id
    WHERE h.status='final' AND h.kind='menang' AND g.ruleset=? AND h.at>=? AND h.at<? AND m.blocked=0
    ORDER BY h.faan DESC, h.at ASC LIMIT 10`, s.game_ruleset, ss, se)
  const life = Object.fromEntries((await all(c, `SELECT hs.member_id, COUNT(*) AS n FROM hand_scores hs JOIN hands h ON h.id=hs.hand_id
    WHERE h.status='final' AND h.kind IN ('menang','seri') GROUP BY hs.member_id`)).map((r) => [r.member_id, r.n]))
  const on = await liveMembers(c)
  const mark = (rows) => rows.slice(0, 10).map((r, i) => ({ ...r, rank: r.rank || i + 1, playing: on.has(r.member_id) }))
  return { malam: mark(malam), minggu: mark(minggu), musim: mark(musim), best_hand: mark(best), beginner: mark(minggu.filter((r) => (life[r.member_id] || 0) <= s.beginner_max)) }
}

// Kartu pemain untuk profil dan halaman publik. Tanpa nomor HP.
export async function playerCard(c, m) {
  const t = now()
  const [w, se] = await Promise.all([periodRange(c, 'minggu'), periodRange(c, 'musim')])
  const [week, seas, games, awards, life, live] = await Promise.all([
    standings(c, ...w.range), standings(c, ...se.range),
    all(c, `SELECT g.id, g.started_at, g.ended_at, g.ruleset, t.name AS table_name, SUM(hs.points) AS points, SUM(hs.won) AS wins, COUNT(*) AS hands
      FROM hand_scores hs JOIN hands h ON h.id=hs.hand_id AND h.status!='batal' JOIN games g ON g.id=h.game_id LEFT JOIN tables_ t ON t.id=g.table_id
      WHERE hs.member_id=? GROUP BY g.id ORDER BY g.started_at DESC LIMIT 20`, m.id),
    all(c, 'SELECT season,rank,prize FROM season_awards WHERE member_id=? ORDER BY season DESC', m.id),
    one(c, `SELECT COUNT(DISTINCT h.game_id) AS games, SUM(CASE WHEN h.kind IN ('menang','seri') THEN 1 ELSE 0 END) AS hands,
        COALESCE(SUM(hs.won),0) AS wins, COALESCE(SUM(hs.points),0) AS points, COALESCE(MAX(CASE WHEN hs.won=1 THEN h.faan END),0) AS best
      FROM hand_scores hs JOIN hands h ON h.id=hs.hand_id WHERE hs.member_id=? AND h.status='final'`, m.id),
    liveInfo(c),
  ])
  const play = await one(c, `SELECT COUNT(*) AS n, COALESCE(SUM(COALESCE(left_at,?)-joined_at),0) AS total, COALESCE(MAX(COALESCE(left_at,?)-joined_at),0) AS longest
    FROM game_seats WHERE member_id=?`, t, t, m.id)
  const top = await all(c, `SELECT h.faan, h.detail, h.at FROM hands h JOIN hand_scores hs ON hs.hand_id=h.id AND hs.won=1
    WHERE hs.member_id=? AND h.status='final' AND h.kind='menang' ORDER BY h.faan DESC LIMIT 3`, m.id)
  return {
    nickname: m.nickname, avatar: m.avatar, since: m.created_at, life, awards, live,
    history: games,
    form: games.slice(0, 5).map((g) => (g.wins > 0 ? 'M' : 'K')),
    win_rate: life.hands ? Math.round((life.wins / life.hands) * 100) : 0,
    best_hands: top.map((h) => ({ faan: h.faan, at: h.at, lines: (J(h.detail, {}).lines || []).map((l) => l.name) })),
    play: { sessions: play.n, total_min: Math.round(play.total / 60000), longest_min: Math.round(play.longest / 60000) },
    week: week.find((x) => x.member_id === m.id) || null,
    season: seas.find((x) => x.member_id === m.id) || null,
    season_key: se.season,
  }
}
export async function liveInfo(c) {
  const r = await one(c, `SELECT COUNT(*) AS tables FROM table_sessions WHERE ended_at IS NULL`)
  const p = await one(c, `SELECT COUNT(*) AS n FROM game_seats gs JOIN games g ON g.id=gs.game_id WHERE gs.left_at IS NULL AND g.status='main'`)
  return { tables: r.tables, playing: p.n, free_seats: Math.max(0, r.tables * 4 - p.n) }
}

// ---------- cek pola main ----------
export async function patternChecks(c) {
  const s = await settings(c)
  const from = now() - 30 * DAY
  const rows = await all(c, `SELECT hs.member_id, m.nickname, COUNT(*) AS hands, SUM(hs.won) AS wins
    FROM hand_scores hs JOIN hands h ON h.id=hs.hand_id JOIN members m ON m.id=hs.member_id
    WHERE h.status!='batal' AND h.kind IN ('menang','seri') AND h.at>=? GROUP BY hs.member_id
    HAVING COUNT(*)>=? AND SUM(hs.won)*100.0/COUNT(*)>=?`, from, s.check_min_hands, s.check_win_pct)
  const out = []
  for (const r of rows) {
    const partners = await all(c, `SELECT m.nickname, COUNT(*) AS n FROM hand_scores a JOIN hand_scores b ON b.hand_id=a.hand_id AND b.member_id!=a.member_id
      JOIN members m ON m.id=b.member_id JOIN hands h ON h.id=a.hand_id WHERE a.member_id=? AND h.at>=? GROUP BY b.member_id ORDER BY n DESC LIMIT 3`, r.member_id, from)
    const decided = await one(c, `SELECT * FROM checks WHERE kind='pola' AND member_id=? AND created_at>=? ORDER BY id DESC`, r.member_id, from)
    out.push({ ...r, rate: Math.round((r.wins / r.hands) * 100), partners: partners.map((p) => p.nickname), decision: decided?.status || 'baru', check_id: decided?.id || null })
  }
  return { rows: out, rule: { min_hands: s.check_min_hands, win_pct: s.check_win_pct } }
}

// ---------- rute ----------
export function registerGame(app, pos) {
  const tableByCode = async (c, code) => {
    const t = await one(c, `SELECT t.*, ty.name AS type_name FROM tables_ t JOIN table_types ty ON ty.id=t.type_id WHERE t.code=? AND t.active=1`, String(code || ''))
    if (!t) fail(404, 'Kode meja tidak dikenal. Scan ulang QR di meja.')
    return t
  }
  const viewerId = (c) => whoami(c, 'member')
  const sessionOf = (c, tableId) => one(c, 'SELECT * FROM table_sessions WHERE table_id=? AND ended_at IS NULL', tableId)

  // Halaman meja pemain. Boleh dilihat tanpa masuk (untuk tamu), tanpa data pribadi.
  app.get('/play/table/:code', async (c) => {
    const t = await tableByCode(c, c.req.param('code'))
    const mid = await viewerId(c)
    const [session, game, s] = await Promise.all([sessionOf(c, t.id), liveGame(c, t.id), settings(c)])
    const view = game ? await gameView(c, game, { member: mid }) : null
    const me = mid ? await one(c, 'SELECT id,nickname,avatar FROM members WHERE id=? AND blocked=0', mid) : null
    const calls = await all(c, 'SELECT kind,at FROM table_calls WHERE table_id=? AND done_at IS NULL', t.id)
    return c.json({
      table: { id: t.id, name: t.name, code: t.code, type: t.type_name }, running: !!session, started_at: session?.started_at || null,
      game: view, me, seated: !!view?.seats.some((x) => x.you), guest_order: !!s.guest_order, calls,
      rules: Object.values(RULESETS).map((r) => ({ key: r.key, name: r.name, short: r.short })), venue: s.venue_name,
    })
  })
  app.post('/play/join', member, async (c) => {
    const { code, seat } = await body(c)
    const t = await tableByCode(c, code)
    const session = await sessionOf(c, t.id)
    let game = await liveGame(c, t.id)
    if (!game && !session) fail(409, `${t.name} belum dibuka. Minta kasir membuka meja dulu.`)
    if (!game) game = await startGame(c, t.id, session.id)
    const m = c.get('member')
    const n = await sitMember(c, game, m.id, seat)
    await log(c, game.id, `${m.nickname} duduk di kursi ${n + 1}`, { member: m.id })
    return c.json({ ok: true, seat: n })
  })
  const seatedGame = async (c, code) => {
    const t = await tableByCode(c, code)
    const game = await liveGame(c, t.id)
    if (!game) fail(409, 'Belum ada game di meja ini.')
    const m = c.get('member')
    const mine = await one(c, 'SELECT seat FROM game_seats WHERE game_id=? AND member_id=? AND left_at IS NULL', game.id, m.id)
    if (!mine) fail(403, 'Duduk di meja ini dulu (scan QR kursi) untuk mencatat.')
    return { t, game, m }
  }
  app.post('/play/guest', member, async (c) => {
    const { code, seat, name } = await body(c)
    const { game, m } = await seatedGame(c, code)
    const n = int(seat, -1)
    if (n < 0 || n > 3) fail(400, 'Pilih kursi.')
    const nm = String(name || '').trim().slice(0, 20)
    if (nm.length < 2) fail(400, 'Isi nama tamu.')
    const occ = await one(c, 'SELECT * FROM game_seats WHERE game_id=? AND seat=? AND left_at IS NULL', game.id, n)
    if (occ?.member_id) fail(409, 'Kursi ini ditempati member.')
    if (occ) await run(c, 'UPDATE game_seats SET left_at=? WHERE id=?', now(), occ.id)
    await run(c, 'INSERT INTO game_seats(game_id,seat,guest_name,joined_at) VALUES (?,?,?,?)', game.id, n, `${nm}`, now())
    await log(c, game.id, `${m.nickname} menambah tamu ${nm} di kursi ${n + 1}`, { member: m.id })
    return c.json({ ok: true })
  })
  app.post('/play/leave', member, async (c) => {
    const m = c.get('member')
    const seat = await one(c, 'SELECT * FROM game_seats WHERE member_id=? AND left_at IS NULL', m.id)
    if (seat) { await run(c, 'UPDATE game_seats SET left_at=? WHERE id=?', now(), seat.id); await log(c, seat.game_id, `${m.nickname} meninggalkan meja`, { member: m.id }) }
    return c.json({ ok: true })
  })
  app.post('/play/setup', member, async (c) => {
    const { code, first_dealer, ruleset } = await body(c)
    const { game, m } = await seatedGame(c, code)
    if (await one(c, `SELECT 1 FROM hands WHERE game_id=? AND status!='batal'`, game.id)) fail(409, 'Dealer pertama dan aturan hanya bisa diubah sebelum hand pertama.')
    if (ruleset !== undefined) {
      if (!RULESETS[ruleset]) fail(400, 'Aturan tidak dikenal.')
      await run(c, 'UPDATE games SET ruleset=? WHERE id=?', ruleset, game.id)
      await log(c, game.id, `Aturan diganti ke ${RULESETS[ruleset].name}`, { member: m.id })
    }
    if (first_dealer !== undefined) {
      await run(c, 'UPDATE games SET first_dealer=? WHERE id=?', Math.max(0, Math.min(3, int(first_dealer))), game.id)
      await log(c, game.id, `Dealer pertama: kursi ${int(first_dealer) + 1}`, { member: m.id })
    }
    return c.json({ ok: true })
  })
  // Pratinjau hitungan tanpa menyimpan (dipakai HP untuk menampilkan skor sebelum dikirim).
  app.post('/play/preview', member, async (c) => {
    const input = await body(c)
    const { game } = await seatedGame(c, input.code)
    const hands = await all(c, 'SELECT kind,status FROM hands WHERE game_id=?', game.id)
    return c.json(computeHand(game, position(game, hands), input))
  })
  app.post('/play/hand', member, async (c) => {
    const input = await body(c)
    const { game, m } = await seatedGame(c, input.code)
    const hands = await all(c, 'SELECT kind,status FROM hands WHERE game_id=?', game.id)
    const pos = position(game, hands)
    const seats = await seatsOf(c, game.id)
    if (seats.length < 2) fail(409, 'Butuh minimal 2 pemain di meja.')
    const computed = computeHand(game, pos, input)
    const id = await writeHand(c, game, computed, pos, { member: m.id })
    const g = await one(c, 'SELECT * FROM games WHERE id=?', game.id)
    return c.json({ id, game: await gameView(c, g, { member: m.id }) })
  })
  app.post('/play/hand/:id/cancel', member, async (c) => {
    const m = c.get('member')
    const h = await one(c, 'SELECT * FROM hands WHERE id=?', int(c.req.param('id')))
    if (!h || h.status === 'batal') fail(404, 'Hand tidak ditemukan.')
    if (h.recorded_by_member !== m.id) fail(403, 'Hanya pencatatnya yang bisa membatalkan. Minta staf untuk koreksi.')
    if (now() - h.at > 10 * 60000) fail(409, 'Lewat 10 menit. Minta staf untuk koreksi.')
    const last = await one(c, `SELECT MAX(id) AS id FROM hands WHERE game_id=? AND status!='batal'`, h.game_id)
    if (last.id !== h.id) fail(409, 'Hanya hand terakhir yang bisa dibatalkan dari HP.')
    await run(c, `UPDATE hands SET status='batal',edited_at=? WHERE id=?`, now(), h.id)
    await run(c, `UPDATE checks SET status='abaikan' WHERE kind='hand_besar' AND ref_id=?`, h.id)
    await log(c, h.game_id, `${m.nickname} membatalkan hand #${h.no}`, { member: m.id })
    return c.json({ ok: true })
  })
  app.post('/play/end', member, async (c) => {
    const { code } = await body(c)
    const { game, m } = await seatedGame(c, code)
    await endGame(c, game, { member: m.id })
    return c.json({ ok: true })
  })

  app.get('/public/leaderboard', async (c) => {
    const period = c.req.query('period') || 'minggu'
    const { range, label, season } = await periodRange(c, period, c.req.query('key'))
    const s = await settings(c)
    const rows = await standings(c, range[0], range[1])
    const on = await liveMembers(c)
    const out = { period, label, from: range[0], to: range[1], rule: RULESETS[s.game_ruleset]?.short, rows: rows.map((r) => ({ ...r, playing: on.has(r.member_id) })) }
    if (season) {
      out.key = season
      out.awards = await all(c, `SELECT a.rank,a.prize,a.points,m.nickname FROM season_awards a JOIN members m ON m.id=a.member_id WHERE a.season=? ORDER BY a.rank`, season)
      out.min_games = s.min_games_season
      out.prizes = [s.prize_1, s.prize_2, s.prize_3]
    }
    return c.json(out)
  })
  app.get('/public/rules', async (c) => {
    const s = await settings(c)
    return c.json({ main: s.game_ruleset, rules: Object.values(RULESETS), venue: s.venue_name })
  })

  // ---------- staf ----------
  const gameById = async (c, id) => {
    const g = await one(c, 'SELECT * FROM games WHERE id=?', id)
    if (!g) fail(404, 'Game tidak ditemukan.')
    return g
  }
  const staffBy = (c) => ({ staff: c.get('staff').id })
  pos.get('/games', async (c) => {
    const day = c.req.query('day'), table = c.req.query('table'), status = c.req.query('status')
    const s = await settings(c)
    const where = ['1=1'], args = []
    if (day) { const [a, b] = businessRange(day, s.day_cutoff); where.push('g.started_at>=? AND g.started_at<?'); args.push(a, b) }
    if (table) { where.push('g.table_id=?'); args.push(int(table)) }
    if (status) { where.push('g.status=?'); args.push(status) }
    const rows = await all(c, `SELECT g.*, t.name AS table_name,
        (SELECT COUNT(*) FROM hands h WHERE h.game_id=g.id AND h.status!='batal' AND h.kind IN ('menang','seri','manual')) AS hands,
        (SELECT GROUP_CONCAT(COALESCE(m.nickname,gs.guest_name),'|') FROM game_seats gs LEFT JOIN members m ON m.id=gs.member_id
          WHERE gs.game_id=g.id AND gs.id IN (SELECT MAX(id) FROM game_seats WHERE game_id=g.id GROUP BY seat)) AS players
      FROM games g LEFT JOIN tables_ t ON t.id=g.table_id WHERE ${where.join(' AND ')} ORDER BY g.id DESC LIMIT 100`, ...args)
    return c.json(rows.map((r) => ({ ...r, players: (r.players || '').split('|').filter(Boolean) })))
  })
  pos.get('/games/:id', async (c) => c.json(await gameView(c, await gameById(c, int(c.req.param('id'))), { staff: true })))
  pos.post('/tables/:id/game', async (c) => {
    const id = int(c.req.param('id'))
    let game = await liveGame(c, id)
    if (!game) {
      const session = await sessionOf(c, id)
      if (!session) fail(409, 'Buka meja dulu.')
      game = await startGame(c, id, session.id)
      await log(c, game.id, 'Game dibuat staf', staffBy(c))
    }
    return c.json(await gameView(c, game, { staff: true }))
  })
  pos.post('/games/:id/seat', async (c) => {
    const game = await gameById(c, int(c.req.param('id')))
    if (game.status !== 'main') fail(409, 'Game ini sudah selesai.')
    const { seat, member_id, guest_name } = await body(c)
    const n = int(seat, -1)
    if (n < 0 || n > 3) fail(400, 'Pilih kursi.')
    if (member_id) {
      await sitMember(c, game, int(member_id), n)
      const m = await one(c, 'SELECT nickname FROM members WHERE id=?', int(member_id))
      await log(c, game.id, `Staf mendudukkan ${m?.nickname} di kursi ${n + 1}`, staffBy(c))
    } else {
      const occ = await one(c, 'SELECT * FROM game_seats WHERE game_id=? AND seat=? AND left_at IS NULL', game.id, n)
      if (occ) await run(c, 'UPDATE game_seats SET left_at=? WHERE id=?', now(), occ.id)
      if (guest_name) await run(c, 'INSERT INTO game_seats(game_id,seat,guest_name,joined_at) VALUES (?,?,?,?)', game.id, n, String(guest_name).slice(0, 20), now())
      await log(c, game.id, guest_name ? `Staf mengisi kursi ${n + 1}: ${guest_name}` : `Staf mengosongkan kursi ${n + 1}`, staffBy(c))
    }
    return c.json(await gameView(c, game, { staff: true }))
  })
  pos.post('/games/:id/setup', async (c) => {
    const game = await gameById(c, int(c.req.param('id')))
    const { first_dealer, ruleset } = await body(c)
    if (await one(c, `SELECT 1 FROM hands WHERE game_id=? AND status!='batal'`, game.id)) fail(409, 'Hanya bisa diubah sebelum hand pertama.')
    if (ruleset && RULESETS[ruleset]) await run(c, 'UPDATE games SET ruleset=? WHERE id=?', ruleset, game.id)
    if (first_dealer !== undefined) await run(c, 'UPDATE games SET first_dealer=? WHERE id=?', Math.max(0, Math.min(3, int(first_dealer))), game.id)
    await log(c, game.id, 'Staf mengatur dealer pertama dan aturan', staffBy(c))
    return c.json(await gameView(c, await gameById(c, game.id), { staff: true }))
  })
  pos.post('/games/:id/hand', async (c) => {
    const game = await gameById(c, int(c.req.param('id')))
    if (game.status !== 'main') fail(409, 'Game ini sudah selesai. Perbaiki hand yang ada, jangan menambah.')
    const input = await body(c)
    const hands = await all(c, 'SELECT kind,status FROM hands WHERE game_id=?', game.id)
    const pos2 = position(game, hands)
    const computed = computeHand(game, pos2, input)
    await writeHand(c, game, computed, pos2, staffBy(c))
    await log(c, game.id, `Staf mencatat hand #${pos2.no}`, staffBy(c))
    return c.json(await gameView(c, game, { staff: true }))
  })
  pos.post('/games/:id/preview', async (c) => {
    const game = await gameById(c, int(c.req.param('id')))
    const hands = await all(c, 'SELECT kind,status FROM hands WHERE game_id=?', game.id)
    return c.json(computeHand(game, position(game, hands), await body(c)))
  })
  pos.post('/hands/:id/edit', async (c) => {
    const h = await one(c, 'SELECT * FROM hands WHERE id=?', int(c.req.param('id')))
    if (!h) fail(404, 'Hand tidak ditemukan.')
    const game = await gameById(c, h.game_id)
    const input = await body(c)
    const pos2 = { no: h.no, round_wind: h.round_wind, dealer: h.dealer }
    const computed = computeHand(game, pos2, { ...input, kind: input.kind || h.kind })
    await run(c, `UPDATE hands SET kind=?,winner=?,from_seat=?,faan=?,detail=?,scores=?,status='final',recorded_by_staff=?,edited_at=? WHERE id=?`,
      computed.kind, computed.winner ?? null, computed.from ?? null, computed.faan, JSON.stringify(computed.detail), JSON.stringify(computed.scores), c.get('staff').id, now(), h.id)
    await writeScores(c, h.id, game.id, computed)
    await log(c, game.id, `Staf memperbaiki hand #${h.no}: ${h.faan} jadi ${computed.faan} poin`, staffBy(c))
    await audit(c, 'perbaiki_hand', `game #${game.id} hand #${h.no}`)
    return c.json(await gameView(c, game, { staff: true }))
  })
  pos.post('/hands/:id/void', async (c) => {
    const h = await one(c, 'SELECT * FROM hands WHERE id=?', int(c.req.param('id')))
    if (!h) fail(404, 'Hand tidak ditemukan.')
    const { reason } = await body(c)
    await run(c, `UPDATE hands SET status='batal',edited_at=? WHERE id=?`, now(), h.id)
    await run(c, `UPDATE checks SET status='abaikan',decided_by=?,decided_at=? WHERE kind='hand_besar' AND ref_id=?`, c.get('staff').id, now(), h.id)
    await log(c, h.game_id, `Staf membatalkan hand #${h.no}${reason ? `: ${reason}` : ''}`, staffBy(c))
    await audit(c, 'batal_hand', `game #${h.game_id} hand #${h.no} ${reason || ''}`)
    return c.json(await gameView(c, await gameById(c, h.game_id), { staff: true }))
  })
  pos.post('/hands/:id/approve', async (c) => {
    const h = await one(c, 'SELECT * FROM hands WHERE id=?', int(c.req.param('id')))
    if (!h || h.status !== 'tunda') fail(409, 'Hand ini tidak menunggu persetujuan.')
    await run(c, `UPDATE hands SET status='final' WHERE id=?`, h.id)
    await run(c, `UPDATE checks SET status='abaikan',decided_by=?,decided_at=? WHERE kind='hand_besar' AND ref_id=?`, c.get('staff').id, now(), h.id)
    await log(c, h.game_id, `Staf menyetujui hand besar #${h.no} (${h.faan} poin)`, staffBy(c))
    return c.json({ ok: true })
  })
  pos.post('/games/:id/end', async (c) => {
    const game = await gameById(c, int(c.req.param('id')))
    await endGame(c, game, staffBy(c))
    return c.json({ ok: true })
  })

  pos.get('/checks/game', async (c) => {
    const [pattern, pending, excluded] = await Promise.all([
      patternChecks(c),
      all(c, `SELECT h.id, h.game_id, h.no, h.faan, h.at, h.detail, t.name AS table_name, m.nickname AS recorder,
          (SELECT COALESCE(mm.nickname, gs.guest_name) FROM game_seats gs LEFT JOIN members mm ON mm.id=gs.member_id WHERE gs.game_id=h.game_id AND gs.seat=h.winner ORDER BY gs.id DESC LIMIT 1) AS winner_name
        FROM hands h JOIN games g ON g.id=h.game_id LEFT JOIN tables_ t ON t.id=g.table_id LEFT JOIN members m ON m.id=h.recorded_by_member
        WHERE h.status='tunda' ORDER BY h.id DESC`),
      all(c, `SELECT r.*, m.nickname, st.name AS staff_name FROM rank_exclusions r JOIN members m ON m.id=r.member_id LEFT JOIN staff st ON st.id=r.staff_id ORDER BY r.at DESC LIMIT 20`),
    ])
    return c.json({ ...pattern, pending: pending.map((p) => ({ ...p, lines: (J(p.detail, {}).lines || []).map((l) => `${l.name} ${l.points}`) })), excluded })
  })
  pos.post('/checks/pattern', owner, async (c) => {
    const { member_id, decision, reason } = await body(c)
    if (!['abaikan', 'keluarkan'].includes(decision)) fail(400, 'Pilih keputusan.')
    const mid = int(member_id)
    const m = await one(c, 'SELECT nickname FROM members WHERE id=?', mid)
    if (!m) fail(404, 'Member tidak ditemukan.')
    await run(c, `INSERT INTO checks(kind,member_id,detail,status,created_at,decided_by,decided_at) VALUES ('pola',?,?,?,?,?,?)`,
      mid, String(reason || ''), decision, now(), c.get('staff').id, now())
    if (decision === 'keluarkan') {
      await run(c, `INSERT OR REPLACE INTO rank_exclusions(member_id,season,reason,staff_id,at) VALUES (?,?,?,?,?)`, mid, seasonKey(now()), String(reason || 'Pola main dicek pemilik'), c.get('staff').id, now())
    }
    await audit(c, decision === 'keluarkan' ? 'keluarkan_peringkat' : 'abaikan_pola', `${m.nickname}: ${reason || ''}`)
    return c.json({ ok: true })
  })
  pos.post('/checks/exclusion/remove', owner, async (c) => {
    const { member_id, season } = await body(c)
    await run(c, 'DELETE FROM rank_exclusions WHERE member_id=? AND season=?', int(member_id), String(season))
    await audit(c, 'kembalikan_peringkat', `${member_id} ${season}`)
    return c.json({ ok: true })
  })

  pos.post('/seasons/:key/award', owner, async (c) => {
    const key = c.req.param('key')
    const range = seasonRange(key)
    if (!range) fail(400, 'Musim tidak dikenal.')
    if (range[1] > now()) fail(409, 'Musim ini belum selesai.')
    if (await one(c, 'SELECT 1 FROM season_awards WHERE season=?', key)) fail(409, 'Juara musim ini sudah ditetapkan.')
    const s = await settings(c)
    const eligible = (await standings(c, range[0], range[1])).filter((r) => r.games >= s.min_games_season).slice(0, 3)
    if (!eligible.length) fail(409, `Belum ada pemain dengan minimal ${s.min_games_season} game.`)
    const prizes = [s.prize_1, s.prize_2, s.prize_3]
    await db(c).batch(eligible.map((r, i) => db(c).prepare(
      'INSERT INTO season_awards(season,rank,member_id,points,rounds,prize,awarded_at,staff_id) VALUES (?,?,?,?,?,?,?,?)')
      .bind(key, i + 1, r.member_id, r.points, r.games, prizes[i], now(), c.get('staff').id)))
    await audit(c, 'tetapkan_juara', key)
    return c.json({ ok: true })
  })

  registerEvents(app, pos, { sitMember, startGame, log, gameView })
}

// ---------- acara: turnamen dan main bareng ----------
function shuffle(list) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
async function eventView(c, e, opts = {}) {
  const [players, rounds, games] = await Promise.all([
    all(c, `SELECT ep.*, m.nickname, m.avatar ${opts.staff ? ', m.phone' : ''} FROM event_players ep JOIN members m ON m.id=ep.member_id WHERE ep.event_id=? ORDER BY ep.created_at`, e.id),
    all(c, 'SELECT * FROM event_rounds WHERE event_id=? ORDER BY no', e.id),
    all(c, `SELECT g.id, g.status, g.event_round, g.table_id, t.name AS table_name FROM games g LEFT JOIN tables_ t ON t.id=g.table_id WHERE g.event_id=? ORDER BY g.event_round, g.id`, e.id),
  ])
  const tables = []
  for (const g of games) {
    const seats = await all(c, `SELECT gs.seat, m.nickname, gs.member_id FROM game_seats gs LEFT JOIN members m ON m.id=gs.member_id
      WHERE gs.game_id=? AND gs.id IN (SELECT MAX(id) FROM game_seats WHERE game_id=? GROUP BY seat) ORDER BY gs.seat`, g.id, g.id)
    const pts = await all(c, `SELECT hs.seat, SUM(hs.points) AS points FROM hand_scores hs JOIN hands h ON h.id=hs.hand_id WHERE h.game_id=? AND h.status!='batal' GROUP BY hs.seat`, g.id)
    const hands = (await one(c, `SELECT COUNT(*) AS n FROM hands WHERE game_id=? AND status!='batal' AND kind IN ('menang','seri')`, g.id)).n
    tables.push({ ...g, hands, seats: seats.map((x) => ({ ...x, points: pts.find((p) => p.seat === x.seat)?.points || 0 })) })
  }
  const standing = await all(c, `SELECT m.id AS member_id, m.nickname, m.avatar, COALESCE(SUM(hs.points),0) AS points, COALESCE(SUM(hs.won),0) AS wins,
      COALESCE(MAX(CASE WHEN hs.won=1 THEN h.faan END),0) AS best, COUNT(DISTINCT h.game_id) AS games
    FROM hand_scores hs JOIN hands h ON h.id=hs.hand_id AND h.status!='batal' JOIN games g ON g.id=h.game_id JOIN members m ON m.id=hs.member_id
    WHERE g.event_id=? GROUP BY m.id ORDER BY points DESC, wins DESC, best DESC`, e.id)
  return {
    ...e, table_ids: J(e.table_ids, []), rule: RULESETS[e.ruleset]?.name, round_count: e.rounds,
    players, rounds: rounds.map((r) => ({ ...r, tables: tables.filter((t) => t.event_round === r.no) })),
    standing: standing.map((r, i) => ({ ...r, rank: i + 1 })),
    counts: { daftar: players.filter((p) => p.status !== 'batal').length, hadir: players.filter((p) => p.status === 'hadir').length },
  }
}
function registerEvents(app, pos, h) {
  app.get('/public/events', async (c) => c.json(await all(c, `SELECT id,kind,name,starts_at,status,max_players,prize,
    (SELECT COUNT(*) FROM event_players p WHERE p.event_id=e.id AND p.status!='batal') AS players FROM events e WHERE status!='draf' ORDER BY starts_at DESC LIMIT 20`)))
  app.get('/public/events/:id', async (c) => {
    const e = await one(c, `SELECT * FROM events WHERE id=? AND status!='draf'`, int(c.req.param('id')))
    if (!e) fail(404, 'Acara tidak ditemukan.')
    const v = await eventView(c, e)
    const mid = await whoami(c, 'member')
    return c.json({ ...v, me: mid ? v.players.find((p) => p.member_id === mid)?.status || null : null, logged_in: !!mid })
  })
  app.post('/public/events/:id/signup', member, async (c) => {
    const e = await one(c, 'SELECT * FROM events WHERE id=?', int(c.req.param('id')))
    if (!e || e.status !== 'daftar' || !e.public_signup) fail(409, 'Pendaftaran acara ini tidak dibuka.')
    const n = (await one(c, `SELECT COUNT(*) AS n FROM event_players WHERE event_id=? AND status!='batal'`, e.id)).n
    if (n >= e.max_players) fail(409, 'Kuota pemain sudah penuh.')
    await run(c, `INSERT INTO event_players(event_id,member_id,created_at) VALUES (?,?,?) ON CONFLICT(event_id,member_id) DO UPDATE SET status='daftar'`, e.id, c.get('member').id, now())
    return c.json({ ok: true })
  })
  app.post('/public/events/:id/cancel', member, async (c) => {
    await run(c, `UPDATE event_players SET status='batal' WHERE event_id=? AND member_id=? AND status='daftar'`, int(c.req.param('id')), c.get('member').id)
    return c.json({ ok: true })
  })

  const ev = async (c) => {
    const e = await one(c, 'SELECT * FROM events WHERE id=?', int(c.req.param('id')))
    if (!e) fail(404, 'Acara tidak ditemukan.')
    return e
  }
  pos.get('/events', async (c) => c.json(await all(c, `SELECT e.*, (SELECT COUNT(*) FROM event_players p WHERE p.event_id=e.id AND p.status!='batal') AS players,
    (SELECT COUNT(*) FROM event_rounds r WHERE r.event_id=e.id) AS rounds_done FROM events e ORDER BY starts_at DESC`)))
  pos.get('/events/:id', async (c) => c.json(await eventView(c, await ev(c), { staff: true })))
  pos.post('/events', owner, async (c) => {
    const x = await body(c)
    if (String(x.name || '').trim().length < 3) fail(400, 'Isi nama acara.')
    if (prizeIsMoney(x.prize)) fail(400, 'Hadiah acara tidak boleh berupa uang, voucher, saldo, atau nilai rupiah.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date || '') || !/^\d{2}:\d{2}$/.test(x.time || '')) fail(400, 'Isi tanggal dan jam.')
    const starts = Date.parse(`${x.date}T${x.time}:00+07:00`)
    const tables = (Array.isArray(x.table_ids) ? x.table_ids : []).map((n) => int(n)).filter(Boolean)
    const args = [x.kind === 'komunitas' ? 'komunitas' : 'turnamen', String(x.name).trim(), starts, RULESETS[x.ruleset] ? x.ruleset : 'orama108',
      Math.max(1, Math.min(10, int(x.rounds, 3))), Math.max(1, Math.min(16, int(x.hands_per_round, 8))), Math.max(4, int(x.max_players, 16)),
      JSON.stringify(tables), String(x.prize || ''), x.public_signup === false ? 0 : 1, String(x.note || '')]
    if (x.id) await run(c, 'UPDATE events SET kind=?,name=?,starts_at=?,ruleset=?,rounds=?,hands_per_round=?,max_players=?,table_ids=?,prize=?,public_signup=?,note=? WHERE id=?', ...args, int(x.id))
    else await run(c, 'INSERT INTO events(kind,name,starts_at,ruleset,rounds,hands_per_round,max_players,table_ids,prize,public_signup,note,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', ...args, now())
    return c.json({ ok: true })
  })
  pos.post('/events/:id/players', async (c) => {
    const e = await ev(c)
    const { member_id, status } = await body(c)
    const st = ['daftar', 'hadir', 'batal'].includes(status) ? status : 'daftar'
    await run(c, `INSERT INTO event_players(event_id,member_id,status,created_at) VALUES (?,?,?,?) ON CONFLICT(event_id,member_id) DO UPDATE SET status=excluded.status`, e.id, int(member_id), st, now())
    return c.json(await eventView(c, e, { staff: true }))
  })
  pos.post('/events/:id/status', owner, async (c) => {
    const e = await ev(c)
    const { status } = await body(c)
    if (!['draf', 'daftar', 'main', 'selesai'].includes(status)) fail(400, 'Status tidak dikenal.')
    if (status === 'selesai' && (await one(c, `SELECT 1 FROM games WHERE event_id=? AND status='main'`, e.id))) fail(409, 'Masih ada meja yang main. Selesaikan dulu.')
    await run(c, 'UPDATE events SET status=? WHERE id=?', status, e.id)
    await audit(c, 'status_acara', `${e.name}: ${status}`)
    return c.json(await eventView(c, await ev(c), { staff: true }))
  })
  // Undi meja untuk ronde berikutnya: acak, hindari bertemu lawan yang sama sebisanya.
  pos.post('/events/:id/round', owner, async (c) => {
    const e = await ev(c)
    if (await one(c, `SELECT 1 FROM games WHERE event_id=? AND status='main'`, e.id)) fail(409, 'Ronde sebelumnya belum selesai di semua meja.')
    const done = (await one(c, 'SELECT COUNT(*) AS n FROM event_rounds WHERE event_id=?', e.id)).n
    if (done >= e.rounds) fail(409, 'Semua ronde sudah dimainkan.')
    const players = (await all(c, `SELECT member_id FROM event_players WHERE event_id=? AND status='hadir'`, e.id)).map((p) => p.member_id)
    const tables = J(e.table_ids, [])
    if (players.length < 4) fail(409, 'Butuh minimal 4 pemain yang hadir.')
    if (players.length % 4) fail(409, `Pemain hadir ${players.length}. Harus kelipatan 4 supaya semua meja penuh.`)
    if (tables.length < players.length / 4) fail(409, `Butuh ${players.length / 4} meja, baru dipilih ${tables.length}.`)
    for (const t of tables.slice(0, players.length / 4)) if (await one(c, `SELECT 1 FROM games WHERE table_id=? AND status='main'`, t)) fail(409, 'Ada meja acara yang masih dipakai game lain.')
    const met = {}
    for (const r of await all(c, `SELECT a.member_id AS x, b.member_id AS y FROM game_seats a JOIN game_seats b ON b.game_id=a.game_id AND b.member_id!=a.member_id
      JOIN games g ON g.id=a.game_id WHERE g.event_id=?`, e.id)) met[`${r.x}-${r.y}`] = (met[`${r.x}-${r.y}`] || 0) + 1
    let best = null, bestScore = Infinity
    for (let k = 0; k < 200; k++) {
      const order = shuffle(players)
      let score = 0
      for (let g = 0; g < order.length; g += 4) for (let i = g; i < g + 4; i++) for (let j = g; j < g + 4; j++) if (i !== j) score += met[`${order[i]}-${order[j]}`] || 0
      if (score < bestScore) { best = order; bestScore = score }
      if (!score) break
    }
    const no = done + 1
    await run(c, 'INSERT INTO event_rounds(event_id,no,started_at) VALUES (?,?,?)', e.id, no, now())
    for (let g = 0; g < best.length; g += 4) {
      const game = await h.startGame(c, tables[g / 4], null, { event_id: e.id, event_round: no, ruleset: e.ruleset })
      await run(c, 'UPDATE games SET first_dealer=? WHERE id=?', Math.floor(Math.random() * 4), game.id)
      for (let s = 0; s < 4; s++) await h.sitMember(c, game, best[g + s], s)
      await h.log(c, game.id, `Undian ${e.name} ronde ${no}`, { staff: c.get('staff').id })
    }
    await run(c, `UPDATE events SET status='main' WHERE id=?`, e.id)
    await audit(c, 'undi_ronde', `${e.name} ronde ${no}`)
    return c.json(await eventView(c, e, { staff: true }))
  })
  pos.post('/events/:id/round/finish', owner, async (c) => {
    const e = await ev(c)
    const games = await all(c, `SELECT * FROM games WHERE event_id=? AND status='main'`, e.id)
    for (const g of games) await endGame(c, g, { staff: c.get('staff').id })
    await run(c, `UPDATE event_rounds SET status='selesai' WHERE event_id=? AND status='main'`, e.id)
    return c.json(await eventView(c, e, { staff: true }))
  })
}
