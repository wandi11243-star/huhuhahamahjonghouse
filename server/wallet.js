// Deposit, poin loyalty, dan tier member. Semua dihitung dari buku besar masing-masing (SUM),
// bukan dari kolom saldo, supaya selalu bisa ditelusuri.
import { DAY } from './lib.js'
import { all, one, now, settings } from './core.js'

export const balanceOf = async (c, id) =>
  (await one(c, 'SELECT COALESCE(SUM(amount),0) AS v FROM deposit_moves WHERE member_id=?', id)).v
export const pointsOf = async (c, id) =>
  (await one(c, 'SELECT COALESCE(SUM(points),0) AS v FROM loyalty_moves WHERE member_id=?', id)).v
export const hoursOf = async (c, id) =>
  one(c, 'SELECT COALESCE(SUM(minutes),0) AS minutes, COALESCE(SUM(value),0) AS value FROM hour_moves WHERE member_id=?', id)
export async function spendOf(c, id, s) {
  const since = now() - s.tier_window_days * DAY
  return (await one(c, 'SELECT COALESCE(SUM(amount),0) AS v FROM payments WHERE member_id=? AND voided=0 AND at>=?', id, since)).v
}

export function tierFor(spend, s) {
  const tiers = [
    { key: 'gold', name: 'Gold', min: s.tier_gold_spend, disc: s.tier_gold_disc },
    { key: 'silver', name: 'Silver', min: s.tier_silver_spend, disc: s.tier_silver_disc },
    { key: 'member', name: 'Member', min: 0, disc: 0 },
  ]
  const i = tiers.findIndex((t) => spend >= t.min)
  const tier = tiers[i]
  const up = i > 0 ? tiers[i - 1] : null
  return { key: tier.key, name: tier.name, disc: tier.disc, spend, next: up ? { name: up.name, need: up.min - spend, disc: up.disc } : null }
}
export async function tierOf(c, id, s) {
  s ||= await settings(c)
  return tierFor(await spendOf(c, id, s), s)
}

export async function rewardsList(c) {
  return all(c, `SELECT r.*, p.name AS product_name, p.price AS product_price FROM rewards r
    LEFT JOIN products p ON p.id=r.product_id WHERE r.active=1 ORDER BY r.points`)
}

const MOVE_LABEL = { topup: 'Isi deposit', bonus: 'Bonus isi deposit', bayar: 'Bayar tagihan', refund: 'Pengembalian dana', batal: 'Tagihan dibatalkan' }
const POINT_LABEL = { belanja: 'Dari belanja', datang: 'Datang main', jam: 'Jam main', game: 'Game selesai', tukar: 'Tukar hadiah', batal: 'Dibatalkan', koreksi: 'Koreksi kasir' }
const HOUR_LABEL = { beli: 'Beli paket jam', pakai: 'Main', batal: 'Dibatalkan', koreksi: 'Koreksi', voucher: 'Hadiah jam main' }

// Data dompet untuk member sendiri. Jangan dipakai di halaman publik.
export async function memberWallet(c, id) {
  const s = await settings(c)
  const m = await one(c, 'SELECT id,name,nickname,member_code,avatar FROM members WHERE id=?', id)
  const [balance, points, tier, moves, pts, rewards, hours, hmoves, vouchers, packs] = await Promise.all([
    balanceOf(c, id), pointsOf(c, id), tierOf(c, id, s),
    all(c, 'SELECT id,kind,amount,method,bill_id,at FROM deposit_moves WHERE member_id=? ORDER BY id DESC LIMIT 30', id),
    all(c, 'SELECT id,kind,points,bill_id,note,at FROM loyalty_moves WHERE member_id=? ORDER BY id DESC LIMIT 30', id),
    rewardsList(c), hoursOf(c, id),
    all(c, 'SELECT id,kind,minutes,note,at FROM hour_moves WHERE member_id=? ORDER BY id DESC LIMIT 30', id),
    all(c, `SELECT id,code,name,kind,status,expires_at,created_at FROM vouchers WHERE member_id=? ORDER BY id DESC LIMIT 20`, id),
    all(c, 'SELECT id,name,minutes,price,bonus_points FROM hour_packs WHERE active=1 ORDER BY minutes'),
  ])
  return {
    ...m, balance, points, tier, hours: hours.minutes, packs,
    vouchers: vouchers.map((v) => ({ ...v, usable: v.status === 'aktif' && (!v.expires_at || v.expires_at > now()) })),
    moves: moves.map((x) => ({ ...x, label: MOVE_LABEL[x.kind] })),
    point_moves: pts.map((x) => ({ ...x, label: x.note || POINT_LABEL[x.kind] })),
    hour_moves: hmoves.map((x) => ({ ...x, label: x.note || HOUR_LABEL[x.kind] })),
    rewards: rewards.map((r) => ({ id: r.id, name: r.name, points: r.points, kind: r.kind, minutes: r.minutes })),
    rules: {
      points_per_rp: s.points_per_rp, deposit_max: s.deposit_max, points_visit: s.points_visit, points_per_hour: s.points_per_hour,
      bonus_from: s.deposit_bonus_from, bonus_pct: s.deposit_bonus_pct,
      tiers: [
        { name: 'Silver', min: s.tier_silver_spend, disc: s.tier_silver_disc },
        { name: 'Gold', min: s.tier_gold_spend, disc: s.tier_gold_disc },
      ],
      window_days: s.tier_window_days,
    },
  }
}
