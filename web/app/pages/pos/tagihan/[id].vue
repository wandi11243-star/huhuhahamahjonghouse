<script setup lang="ts">
import { durasi, jam, parseServerTime, rupiah, tanggal } from '~/utils/format'
import type { OptionLine } from '~/components/OptionSheet.vue'
import type { PickedMember } from '~/components/MemberPicker.vue'
import type { MenuProduct as Product } from '~/components/PosMenuPicker.vue'
import type { ReceiptRow } from '~/components/PosReceipt.vue'
import type { SplitPay } from '~/components/PosSplitBill.vue'
import { undoLeave } from '~/utils/split'
import type { PaidShare, Sitter, SplitState } from '~/utils/split'
import { ORDER_TYPE, orderPlace } from '~/utils/vendor'

definePageMeta({ layout: 'pos', middleware: 'staff' })

interface Item { id: number, product_id: number | null, name: string, qty: number, price: number, status: string, source: string, options: string | null, note: string | null, partner_id: number | null, partner_name: string | null, sent_at: string | null, settlement_id: number | null }
interface Adjustment { id: number, label: string | null, amount: number, kind: string, approved_name: string | null }
interface Payment { id: number, method: string, amount: number, voided: boolean | number, cash_received: number | null, minutes: number | null, nickname: string | null, payer_name: string | null, advance: boolean | number, occurred_at: string }
interface Line { label: string, minutes?: number, amount: number, hh?: boolean }
interface MemberBrief extends PickedMember { hours: number, vouchers: { id: number, code: string, name: string, kind: string }[] }
interface Bill {
  id: number
  status: 'open' | 'paid' | 'void'
  label: string | null
  order_no: number | null
  order_type: string | null
  guest_name: string | null
  total: number
  tax: number
  session_id: number | null
  started_at: string | null
  ended_at: string | null
  mode: string | null
  planned_min: number
  table_name: string | null
  table_lines: Line[]
  table_minutes: number
  table_amount: number
  live: { lines: Line[], minutes: number, amount: number } | null
  items: Item[]
  adjustments: Adjustment[]
  payments: Payment[]
  /** Jumlah yang sudah dibayar duluan selagi tagihan terbuka. */
  prepaid: number
  split: SplitState | null
  member: MemberBrief | null
  points_estimate: number
  opened_at: string
  paid_at: string | null
  staff_name: string | null
  void_reason: string | null
  seated: PickedMember[]
  sitters: Sitter[]
  dp_available: { id: number, name: string, dp_amount: number }[]
  game: { id: number, hands: number } | null
}
interface Reward { id: number, name: string, points: number, kind: string, value: number, product_name: string | null }
type Member = PickedMember & { hours?: number }

const METHOD: Record<string, string> = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer', edc: 'Kartu EDC', deposit: 'Deposit', jam: 'Jam main', dp: 'DP reservasi' }
const MODE: Record<string, string> = { terbuka: 'Jam terbuka', jam: 'Jam tetap', paket: 'Paket' }
const STATUS: Record<string, string> = { menunggu: 'Menunggu konfirmasi', baru: 'Baru', proses: 'Dibuat', siap: 'Siap antar', diantar: 'Diantar', ditolak: 'Ditolak' }
const STATUS_TONE: Record<string, 'gold' | 'soft' | 'green' | 'white' | 'red' | 'blue'> = { menunggu: 'gold', baru: 'soft', proses: 'soft', siap: 'green', diantar: 'white', ditolak: 'red' }

const route = useRoute()
const { staff, staffStatus } = useSession()
/** Menu sedang ditahan: daftar makanan dan minuman tidak ditampilkan di tagihan. */
const noMenu = computed(() => featureList(staffStatus.value?.features_off).includes('menu'))
const { get, post } = useApi()
const toast = useToast()
const { prompt: supPrompt, withSup } = useSupervisor()
const now = useNow(1000)
const id = computed(() => Number(route.params.id))
const { data: bill, reload } = usePoll<Bill>(computed(() => `/pos/bills/${id.value}`), 5000)
const products = ref<Product[]>([])
const rewards = ref<Reward[]>([])
const settings = ref<Record<string, string | number> | null>(null)
const discounts = ref<{ id: number, name: string, pct: number, active: boolean | number }[]>([])
const modal = ref<'member' | 'reward' | 'voucher' | 'discount' | 'void' | 'extend' | 'pay' | 'split' | 'custom' | null>(null)
const opt = ref<Product | null>(null)
const isOwner = computed(() => staff.value?.role === 'owner')
const money = computed(() => staff.value?.role !== 'floor')

onMounted(async () => {
  try {
    settings.value = await get<Record<string, string | number>>('/pos/settings')
    products.value = (await get<{ products: Product[] }>('/pos/products')).products
    rewards.value = await get<Reward[]>('/pos/rewards')
  }
  catch (e) {
    toast.add({ title: (e as Error).message, color: 'error' })
  }
})

// Galat tampil sebagai garis merah di atas halaman, sama dengan versi lama.
const err = ref('')
async function act<T>(fn: () => Promise<T>, ok?: string): Promise<T | null> {
  err.value = ''
  try {
    const r = await fn()
    if (ok) {
      toast.add({ title: ok, color: 'success' })
    }
    await reload()
    return r
  }
  catch (e) {
    err.value = (e as Error).message
    return null
  }
}
const call = (path: string, body?: Record<string, unknown>, ok?: string) => act(() => post(`/pos/bills/${id.value}${path}`, body), ok)
const callSup = (path: string, body: Record<string, unknown>, ok?: string) => act(() => withSup(approval => post(`/pos/bills/${id.value}${path}`, { ...body, approval })), ok)

const running = computed(() => !!bill.value?.session_id && !bill.value.ended_at)
const waiting = computed(() => bill.value?.items.filter(i => i.status === 'menunggu') ?? [])
const visibleItems = computed(() => bill.value?.items.filter(i => i.status !== 'menunggu' && i.status !== 'ditolak') ?? [])
/** Masih bisa dihapus dengan alasan: sudah masuk dapur atau dikirim ke tetangga, tetapi belum diantar. */
const removable = (i: Item): boolean => !!i.product_id && !i.settlement_id && ['baru', 'proses', 'siap'].includes(i.status)
/** Sudah di tangan tetangga, jadi jumlahnya tidak bisa diubah begitu saja. */
const atVendor = (i: Item): boolean => !!i.partner_id && (!!i.sent_at || ['proses', 'siap'].includes(i.status))
const toRemove = ref<Item | null>(null)
const vendorOpen = computed(() => visibleItems.value.filter(i => i.partner_id && i.status === 'baru'))
const vendorUnsent = computed(() => vendorOpen.value.filter(i => !i.sent_at))
/** Yang disebut di peringatan: yang belum dikabari dulu, baru yang belum diproses. */
const vendorWarn = computed(() => (vendorUnsent.value.length ? vendorUnsent.value : vendorOpen.value).map(i => `${i.qty}x ${i.name}`).join(', '))
const itemStatus = (i: Item): string => (i.partner_id && i.status === 'baru' ? (i.sent_at ? 'Sudah dikirim' : 'WA belum dikirim') : i.partner_id && i.status === 'proses' ? 'Diproses' : STATUS[i.status] ?? i.status)
const itemTone = (i: Item) => (i.partner_id && i.status === 'baru' ? (i.sent_at ? 'blue' : 'red') : STATUS_TONE[i.status] ?? 'soft')
const startMs = computed(() => parseServerTime(bill.value?.started_at))
const elapsed = computed(() => (running.value ? (now.value - startMs.value) / 60000 : 0))
const left = computed(() => (running.value && bill.value?.mode !== 'terbuka' ? (bill.value?.planned_min ?? 0) - elapsed.value : null))
const shownTotal = computed(() => (running.value && bill.value?.live ? bill.value.total + bill.value.live.amount : bill.value?.total ?? 0))
/** Yang masih harus dibayar setelah bayar duluan. */
const dueTotal = computed(() => shownTotal.value - (bill.value?.prepaid ?? 0))
const paidShares = computed<PaidShare[]>(() => (bill.value?.payments ?? []).filter(p => !p.voided && p.advance)
  .map(p => ({ id: p.id, name: p.payer_name ?? p.nickname ?? '', amount: p.amount, at: parseServerTime(p.occurred_at) })))
const tableLines = computed(() => (running.value ? bill.value?.live?.lines : bill.value?.table_lines) ?? [])

function addProduct(p: Product): void {
  if (p.options.length) {
    opt.value = p
  }
  else {
    void call('/items', { product_id: p.id, qty: 1 })
  }
}
function addOptioned(l: OptionLine): void {
  const p = opt.value
  opt.value = null
  if (p) {
    void call('/items', { product_id: p.id, qty: l.qty, options: l.options, note: l.note || undefined })
  }
}
const confirmOrders = (accept: boolean) => act(() => post('/pos/orders/confirm', { ids: waiting.value.map(i => i.id), accept, reason: accept ? undefined : 'Ditolak kasir' }))
const stop = () => act(() => post(`/pos/sessions/${bill.value?.session_id}/stop`))
async function extend(minutes: number): Promise<void> {
  modal.value = null
  await act(() => post(`/pos/sessions/${bill.value?.session_id}/extend`, { minutes }))
}
const setMember = (m: number | null) => call('/member', { member_id: m })
async function pickMember(m: PickedMember): Promise<void> {
  modal.value = null
  await setMember(m.id)
}

// Item luar menu
async function addCustom(item: { name: string, price: number, qty: number }): Promise<unknown> {
  const r = await call('/custom', item)
  if (r && modal.value === 'custom') {
    modal.value = null
  }
  return r
}

// Voucher, diskon, batal
const code = ref('')
async function useVoucher(c: string): Promise<void> {
  if (await call('/voucher', { code: c })) {
    modal.value = null
    code.value = ''
  }
}
const disc = reactive({ mode: 'pct' as 'pct' | 'rp', v: 0, label: '' })
const discRp = computed<number | ''>({
  get: () => disc.v || '',
  set: (v) => {
    disc.v = v === '' ? 0 : v
  },
})
async function openDiscount(): Promise<void> {
  modal.value = 'discount'
  try {
    discounts.value = (await get<{ discounts: typeof discounts.value }>('/pos/pricing')).discounts.filter(d => d.active)
  }
  catch {
    discounts.value = []
  }
}
async function saveDiscount(body: Record<string, unknown>): Promise<void> {
  modal.value = null
  await callSup('/discount', body, 'Diskon disimpan')
}
const reason = ref('')
async function doVoid(): Promise<void> {
  const paid = bill.value?.status === 'paid'
  const r = await callSup('/void', { reason: reason.value }, 'Tagihan dibatalkan')
  modal.value = null
  if (r && !paid) {
    await navigateTo('/pos/meja')
  }
}
async function pickReward(r: Reward): Promise<void> {
  modal.value = null
  await call('/reward', { reward_id: r.id })
}
function voidPaid(): void {
  reason.value = ''
  modal.value = 'void'
}

// Pembayaran campuran
interface PayLine { payer: string, method: string, amount: number, member_id: number | '', pin: string, cash_received: number | '', minutes: number, reservation_id: number | null }
const lines = ref<PayLine[]>([])
const extraMembers = ref<Member[]>([])
const pickingFor = ref<number | null>(null)
const busy = ref(false)
const payErr = ref('')
const people = computed<Member[]>(() => {
  const map = new Map<number, Member>()
  for (const m of [bill.value?.member, ...(bill.value?.seated ?? [])]) {
    if (m) {
      map.set(m.id, m)
    }
  }
  return [...map.values()]
})
const members = computed<Member[]>(() => [...people.value, ...extraMembers.value.filter(e => !people.value.some(p => p.id === e.id))])
const memberById = (mid: number | ''): Member | undefined => members.value.find(m => m.id === Number(mid))
const needsMember = (m: string): boolean => m === 'deposit' || m === 'jam'
const jamValue = (min: number): number => (bill.value?.table_minutes ? Math.min(bill.value.total, Math.round((bill.value.table_amount * min) / bill.value.table_minutes)) : 0)
const amountOf = (l: PayLine): number => (l.method === 'jam' ? jamValue(Number(l.minutes) || 0) : Number(l.amount) || 0)
const paid = computed(() => lines.value.reduce((a, l) => a + amountOf(l), 0))
/** Orang yang sedang membayar bagiannya selagi tagihan masih terbuka. Null = pembayaran yang melunasi tagihan. */
const early = ref<SplitPay | null>(null)
const payTarget = computed(() => early.value?.amount ?? dueTotal.value)
const remaining = computed(() => payTarget.value - paid.value)
const methods = computed(() => Object.entries(METHOD).filter(([k]) => !(early.value && ['jam', 'dp'].includes(k)) && (k !== 'jam' || (bill.value?.table_minutes ?? 0) > 0) && (k !== 'dp' || bill.value?.dp_available.length)))
const valid = computed(() => remaining.value === 0 && lines.value.every(l => amountOf(l) > 0
  && (!needsMember(l.method) || (l.member_id && /^\d{6}$/.test(l.pin)))
  && (l.method !== 'tunai' || l.cash_received === '' || Number(l.cash_received) >= Number(l.amount))))

function payLine(method: string, amount: number, extra: Partial<PayLine> = {}): PayLine {
  return { payer: '', method, amount, member_id: '', pin: '', cash_received: '', minutes: 0, reservation_id: null, ...extra }
}
function openPay(): void {
  const b = bill.value
  early.value = null
  if (!b) {
    return
  }
  const dp = b.dp_available[0]
  if (dp) {
    lines.value = [payLine('dp', Math.min(dp.dp_amount, dueTotal.value), { reservation_id: dp.id }), ...(dueTotal.value > dp.dp_amount ? [payLine('qris', dueTotal.value - dp.dp_amount)] : [])]
  }
  else {
    lines.value = dueTotal.value > 0 ? [payLine('qris', dueTotal.value)] : []
  }
  payErr.value = ''
  modal.value = 'pay'
}
function addPayLine(method: string): void {
  const first = members.value[0]
  lines.value.push(payLine(method, Math.max(0, remaining.value), {
    payer: early.value?.name ?? '',
    member_id: needsMember(method) && first ? first.id : '',
    minutes: method === 'jam' ? Math.min(bill.value?.table_minutes ?? 0, first?.hours ?? 0) : 0,
    reservation_id: method === 'dp' ? bill.value?.dp_available[0]?.id ?? null : null,
  }))
}
function setMethod(l: PayLine, k: string): void {
  const m = memberById(l.member_id) ?? members.value[0]
  Object.assign(l, {
    method: k,
    member_id: needsMember(k) && !l.member_id && members.value[0] ? members.value[0].id : l.member_id,
    minutes: k === 'jam' ? Math.min(bill.value?.table_minutes ?? 0, m?.hours ?? 0) : 0,
    reservation_id: k === 'dp' ? bill.value?.dp_available[0]?.id ?? null : null,
  })
}
/** Simpanan pembagian yang masih di jalan. Pembayaran menunggunya, supaya jawabannya tidak membawa pembagian lama. */
let splitSaving: Promise<void> = Promise.resolve()
/** Pembagian disimpan di tagihan, jadi tidak hilang saat halaman dimuat ulang dan sama di kasir lain. */
async function saveSplit(state: SplitState | null): Promise<void> {
  if (bill.value) {
    bill.value.split = state
  }
  // Berurutan: simpanan lama yang terlambat sampai tidak boleh menimpa yang baru.
  const job = splitSaving.then(() => post(`/pos/bills/${id.value}/split`, { split: state })).then(() => {}, (e: Error) => {
    err.value = e.message
  })
  splitSaving = job
  await job
}
const splitEnd = computed(() => (running.value ? now.value : parseServerTime(bill.value?.ended_at)))
const splitItems = computed(() => visibleItems.value.map(i => ({ id: i.id, name: `${i.qty}x ${i.name}`, amount: i.price * i.qty })))
function payShare(r: SplitPay): void {
  // Orang terakhir setelah waktu berhenti langsung melunasi tagihan.
  const last = !running.value && r.amount >= dueTotal.value && !waiting.value.length
  payEach([r])
  early.value = last ? null : r
}
/** Naik setelah uang dikembalikan, supaya jendela bagi tagihan memuat ulang jam pulangnya. */
const splitKey = ref(0)
/** Selama uang dikembalikan, jendela bagi tagihan dikunci: isinya masih memakai jam pulang lama. */
const refunding = ref(false)
async function refundShare(paymentId: number): Promise<void> {
  const share = paidShares.value.find(p => p.id === paymentId)
  refunding.value = true
  const ok = await callSup(`/prepay/${paymentId}/cancel`, {}, 'Pembayaran dikembalikan.').finally(() => {
    refunding.value = false
  })
  const state = bill.value?.split
  if (ok && share && state) {
    // Jendelanya dimuat ulang sebelum simpanan selesai. Kalau ditunggu, tombol yang ditekan di sela itu menyimpan jam pulang lama.
    const saving = saveSplit(undoLeave(state, share))
    splitKey.value++
    await saving
  }
  if (err.value) {
    // Garis merah halaman tertutup jendela bagi tagihan.
    toast.add({ title: err.value, color: 'error' })
  }
}
function payEach(rows: SplitPay[]): void {
  early.value = null
  lines.value = rows.map(r => payLine('qris', r.amount, { payer: r.name, member_id: r.memberId ?? '' }))
  payErr.value = ''
  modal.value = 'pay'
}
function onMemberSelect(l: PayLine, e: Event): void {
  const v = (e.target as HTMLSelectElement).value
  if (v === 'cari') {
    pickingFor.value = lines.value.indexOf(l)
  }
  else {
    l.member_id = v === '' ? '' : Number(v)
  }
}
function takeExtra(m: PickedMember): void {
  extraMembers.value.push(m)
  const l = pickingFor.value === null ? undefined : lines.value[pickingFor.value]
  if (l) {
    l.member_id = m.id
  }
  pickingFor.value = null
}
async function submitPay(): Promise<void> {
  if (busy.value || !valid.value) return
  busy.value = true
  payErr.value = ''
  const who = early.value
  try {
    await splitSaving
    bill.value = await post<Bill>(`/pos/bills/${id.value}/${who ? 'prepay' : 'pay'}`, {
      paid_before: who ? bill.value?.prepaid ?? 0 : undefined,
      payments: lines.value.map(l => ({
        method: l.method,
        amount: amountOf(l),
        member_id: l.member_id || undefined,
        payer_name: l.payer || undefined,
        pin: l.pin || undefined,
        minutes: l.method === 'jam' ? Number(l.minutes) : undefined,
        reservation_id: l.reservation_id ?? undefined,
        cash_received: l.cash_received === '' ? undefined : Number(l.cash_received),
      })),
    })
    modal.value = null
    if (who) {
      toast.add({ title: `${who.name} sudah bayar ${rupiah(who.amount)}.`, color: 'success' })
      const state = bill.value?.split
      if (running.value && state) {
        // Yang bayar saat meja masih jalan dihitung pulang sekarang, kecuali jam pulangnya sudah diisi.
        await saveSplit({ ...state, people: state.people.map(p => (p.name.trim() === who.name && p.spans.some(s => s[1] === null)
          ? { ...p, edited: true, spans: p.spans.map(([a, b]) => [a, b ?? now.value]) }
          : p)) })
      }
    }
    await reload()
    if (who) {
      modal.value = 'split'
    }
  }
  catch (e) {
    payErr.value = (e as Error).message
    // Kalau jawabannya hilang di jalan, pembayarannya mungkin sudah masuk: tampilkan keadaan terbaru.
    await reload()
  }
  finally {
    busy.value = false
  }
}
function payHint(l: PayLine): string {
  const m = memberById(l.member_id)
  if (l.method === 'deposit') {
    return (m?.balance ?? 0) < Number(l.amount) ? `Saldo kurang. Saldo ${rupiah(m?.balance ?? 0)}.` : `Sisa saldo ${rupiah((m?.balance ?? 0) - Number(l.amount))}`
  }
  return (m?.hours ?? 0) < Number(l.minutes) ? `Jam main kurang. Sisa ${durasi(m?.hours ?? 0)}.` : `Sisa jam ${durasi((m?.hours ?? 0) - Number(l.minutes))}`
}
function pickDp(l: PayLine): void {
  l.amount = Math.min(bill.value?.dp_available.find(r => r.id === l.reservation_id)?.dp_amount ?? 0, bill.value?.total ?? 0)
}

// Struk
const meta = computed<string[]>(() => {
  const b = bill.value
  if (!b) {
    return []
  }
  const at = b.paid_at || b.opened_at
  return [`Nota #${b.id}, ${tanggal(at)} ${jam(at)}`, b.table_name || (b.label || b.order_no ? orderPlace({ order_no: b.order_no, place: b.label }) : ''), ORDER_TYPE[b.order_type ?? ''] ?? '', b.guest_name && b.guest_name !== b.label ? `Tamu ${b.guest_name}` : '', b.member ? `Member ${b.member.nickname} (${b.member.member_code})` : '', b.staff_name ? `Kasir ${b.staff_name}` : ''].filter(Boolean)
})
const receiptRows = computed<ReceiptRow[]>(() => {
  const b = bill.value
  if (!b) {
    return []
  }
  const rows: ReceiptRow[] = []
  if (b.session_id) {
    const ls = b.ended_at ? b.table_lines : b.live?.lines ?? []
    if (ls.length) {
      for (const l of ls) {
        rows.push([`${l.label}${l.minutes ? ` ${durasi(l.minutes)}` : ''}`, rupiah(l.amount)])
      }
    }
    else {
      rows.push([`Meja ${durasi(b.ended_at ? b.table_minutes : b.live?.minutes ?? 0)}`, rupiah(b.ended_at ? b.table_amount : b.live?.amount ?? 0)])
    }
  }
  for (const i of visibleItems.value) {
    rows.push([`${i.qty}x ${i.name}${i.options ? ` (${i.options})` : ''}`, rupiah(i.price * i.qty)])
  }
  rows.push('-')
  for (const a of b.adjustments) {
    rows.push([a.label ?? 'Diskon', `-${rupiah(a.amount)}`])
  }
  if (b.tax) {
    rows.push(['Pajak', rupiah(b.tax)])
  }
  rows.push(['Total', rupiah(b.ended_at || !b.session_id ? b.total : b.total + (b.live?.amount ?? 0)), true])
  for (const p of b.payments.filter(x => !x.voided)) {
    if (p.amount < 0) {
      rows.push([`Dikembalikan ${(METHOD[p.method] ?? p.method).toLowerCase()}`, rupiah(p.amount)])
      continue
    }
    rows.push([`${METHOD[p.method] ?? p.method}${p.method === 'jam' ? ` ${durasi(p.minutes ?? 0)}` : ''}${p.payer_name || p.nickname ? ` ${p.payer_name || p.nickname}` : ''}`, rupiah(p.method === 'tunai' ? p.cash_received ?? p.amount : p.amount)])
    if (p.method === 'tunai' && (p.cash_received ?? 0) > p.amount) {
      rows.push(['Kembali', rupiah((p.cash_received ?? 0) - p.amount)])
    }
  }
  if (b.status === 'open' && b.prepaid) {
    rows.push(['Sisa', rupiah(dueTotal.value), true])
  }
  return rows
})
const print = (): void => {
  setTimeout(() => window.print(), 50)
}
</script>

<template>
  <section v-if="bill && settings">
    <!-- Sudah lunas atau dibatalkan -->
    <div v-if="bill.status !== 'open'">
      <KitTitle>
        {{ bill.status === 'paid' ? 'Lunas' : 'Dibatalkan' }}
        <template #right>
          <div class="flex gap-2 print:hidden">
            <button
              type="button"
              class="btn btn-soft"
              @click="print"
            >
              <UIcon
                name="i-lucide-printer"
                class="size-[17px]"
              /> Cetak struk
            </button>
            <NuxtLink
              to="/pos/meja"
              class="btn btn-main"
            >
              Kembali ke meja
            </NuxtLink>
          </div>
        </template>
      </KitTitle>
      <KitErr :msg="err" />
      <p
        v-if="bill.status === 'void'"
        class="mb-3 rounded-lg bg-tile-dim p-3 text-sm"
      >
        Alasan: {{ bill.void_reason }}
      </p>
      <div class="flex flex-wrap gap-6 items-start">
        <PosReceipt
          :settings="settings"
          :title="bill.status === 'paid' ? 'STRUK' : 'DIBATALKAN'"
          :meta="meta"
          :rows="receiptRows"
        />
        <div
          v-if="bill.member && bill.status === 'paid'"
          class="bg-white rounded-2xl p-4 text-sm max-w-xs"
        >
          <KitMemberLine :m="bill.member" />
          <p class="mt-2">
            Saldo, jam main, dan poin di atas sudah termasuk transaksi ini.
          </p>
        </div>
      </div>
      <section
        v-if="bill.status === 'paid' && visibleItems.some(removable)"
        class="mt-6 max-w-xl rounded-2xl bg-white p-4 print:hidden"
      >
        <h2 class="text-lg font-bold">
          Belum diantar
        </h2>
        <p class="text-sm text-ink/70">
          Kalau ternyata habis atau batal, hapus di sini supaya uangnya tercatat dikembalikan.
        </p>
        <ul class="mt-2 divide-y divide-pos">
          <li
            v-for="i in visibleItems.filter(removable)"
            :key="i.id"
            class="flex items-center gap-3 py-2"
          >
            <span class="min-w-0 flex-1 text-sm"><b>{{ i.qty }}x {{ i.name }}</b> <KitPill :tone="itemTone(i)">{{ itemStatus(i) }}</KitPill></span>
            <button
              type="button"
              class="btn btn-sm btn-danger"
              :aria-label="`Hapus ${i.name}`"
              @click="toRemove = i"
            >
              Hapus
            </button>
          </li>
        </ul>
      </section>
      <button
        v-if="money && bill.status === 'paid'"
        type="button"
        class="btn btn-sm btn-danger mt-6 print:hidden"
        @click="voidPaid"
      >
        Batalkan tagihan lunas ini
      </button>
    </div>

    <!-- Tagihan berjalan -->
    <template v-else>
      <KitTitle>
        {{ bill.table_name || (bill.label || bill.order_no ? orderPlace({ order_no: bill.order_no, place: bill.label }) : `Tagihan #${bill.id}`) }}
        <template #right>
          <NuxtLink
            to="/pos/meja"
            class="btn btn-soft"
          >
            Kembali ke meja
          </NuxtLink>
        </template>
      </KitTitle>
      <p class="flex flex-wrap gap-1.5 items-center -mt-3 mb-4 text-sm">
        <KitPill
          v-if="bill.mode"
          tone="felt"
        >
          {{ MODE[bill.mode] }}
        </KitPill>
        <KitPill
          v-if="bill.order_type"
          tone="felt"
        >
          {{ ORDER_TYPE[bill.order_type] }}
        </KitPill>
        <KitPill v-if="bill.guest_name">
          {{ bill.guest_name }}
        </KitPill>
        <NuxtLink
          v-if="bill.game"
          :to="`/pos/game/${bill.game.id}`"
        >
          <KitPill tone="gold">
            <UIcon
              name="i-lucide-dices"
              class="size-3"
            /> Game, {{ bill.game.hands }} hand
          </KitPill>
        </NuxtLink>
      </p>
      <KitErr :msg="err" />

      <div
        class="grid grid-cols-1 items-start gap-5"
        :class="noMenu ? 'max-w-xl' : 'lg:grid-cols-[minmax(0,1fr)_400px]'"
      >
        <section
          v-if="!noMenu"
          class="min-w-0 max-lg:order-last"
        >
          <h2 class="mb-2 text-xl font-bold lg:hidden">
            Tambah menu
          </h2>
          <PosMenuPicker
            :products="products"
            extra="Lain-lain"
            @pick="addProduct"
          >
            <template #extra>
              <div class="max-w-md rounded-2xl bg-white p-4">
                <PosCustomItem :add="addCustom" />
              </div>
            </template>
          </PosMenuPicker>
        </section>

        <aside class="bg-white rounded-2xl p-4 lg:sticky lg:top-20 space-y-3">
          <div
            v-if="bill.member"
            class="rounded-xl bg-tile-dim p-3"
          >
            <KitMemberLine :m="bill.member">
              <template #right>
                <button
                  type="button"
                  aria-label="Lepas member"
                  class="p-1"
                  @click="setMember(null)"
                >
                  <UIcon
                    name="i-lucide-x"
                    class="size-4"
                  />
                </button>
              </template>
            </KitMemberLine>
            <p class="num mt-1 text-xs">
              Jam main {{ durasi(bill.member.hours) }}{{ bill.member.vouchers?.length ? `, ${bill.member.vouchers.length} voucher aktif` : '' }}
            </p>
            <button
              type="button"
              class="btn btn-gold w-full mt-2 py-2"
              @click="modal = 'reward'"
            >
              <UIcon
                name="i-lucide-gift"
                class="size-4"
              /> Tukar poin ({{ bill.member.points }})
            </button>
          </div>
          <div
            v-else
            class="space-y-2"
          >
            <button
              type="button"
              class="btn btn-soft w-full"
              @click="modal = 'member'"
            >
              <UIcon
                name="i-lucide-user-plus"
                class="size-4"
              /> Pilih member
            </button>
            <div
              v-if="bill.seated.length"
              class="flex flex-wrap gap-1.5"
            >
              <span class="w-full text-xs">Pemain di meja ini:</span>
              <button
                v-for="m in bill.seated"
                :key="m.id"
                type="button"
                class="rounded-full bg-tile-dim px-3 py-1 text-sm font-semibold"
                @click="setMember(m.id)"
              >
                {{ m.nickname }}
              </button>
            </div>
          </div>

          <div
            v-if="bill.session_id"
            class="border-t border-pos pt-2"
          >
            <p
              v-if="running && left !== null"
              class="mb-2 flex justify-between rounded-lg px-3 py-1.5 text-sm font-semibold"
              :class="left < 0 ? 'bg-red-dot text-white' : left <= 10 ? 'bg-gold' : 'bg-pos'"
            >
              <span><UIcon
                name="i-lucide-clock"
                class="size-3.5 inline -mt-0.5"
              /> {{ left < 0 ? `Lewat ${durasi(-left)}` : `Sisa ${durasi(left)}` }}</span>
              <button
                type="button"
                class="btn btn-xs btn-line"
                @click="modal = 'extend'"
              >
                Tambah waktu
              </button>
            </p>
            <div
              v-for="(l, i) in tableLines"
              :key="i"
              class="flex justify-between gap-3 py-1"
            >
              <span class="text-sm">{{ l.label }}{{ l.minutes ? `, ${durasi(l.minutes)}` : '' }}<KitPill
                v-if="l.hh"
                tone="gold"
              >happy hour</KitPill></span><span class="num text-right">{{ rupiah(l.amount) }}</span>
            </div>
            <KitRow
              v-if="!tableLines.length"
              k="Meja"
              :v="rupiah(0)"
            />
            <p class="text-xs text-ink/60">
              Mulai {{ jam(bill.started_at) }}{{ running ? `, ${durasi(elapsed)} berjalan` : `, selesai ${jam(bill.ended_at)}` }}
            </p>
          </div>

          <div
            v-if="waiting.length"
            class="rounded-xl bg-gold/30 p-3"
          >
            <p class="text-sm font-bold">
              Pesanan dari HP tamu
            </p>
            <ul class="my-1 text-sm">
              <li
                v-for="i in waiting"
                :key="i.id"
              >
                {{ i.qty }}x {{ i.name }}{{ i.options ? ` (${i.options})` : '' }}{{ i.note ? `, ${i.note}` : '' }}
              </li>
            </ul>
            <div class="flex gap-2">
              <button
                type="button"
                class="btn btn-main flex-1 py-1.5"
                @click="confirmOrders(true)"
              >
                <UIcon
                  name="i-lucide-check"
                  class="size-[15px]"
                /> Terima
              </button>
              <button
                type="button"
                class="btn btn-soft py-1.5"
                @click="confirmOrders(false)"
              >
                Tolak
              </button>
            </div>
          </div>

          <ul
            v-if="visibleItems.length || !noMenu"
            class="border-t border-pos pt-1"
          >
            <li
              v-if="!visibleItems.length"
              class="py-2 text-sm text-ink/60"
            >
              Belum ada pesanan. Pilih dari menu.
            </li>
            <li
              v-for="i in visibleItems"
              :key="i.id"
              class="flex flex-wrap items-center justify-end gap-2 py-2"
            >
              <span class="min-w-0 flex-1 basis-40 text-sm">
                <b>{{ i.name }}</b>
                <span
                  v-if="i.options || i.note"
                  class="block text-xs text-ink/70"
                >{{ [i.options, i.note].filter(Boolean).join(', ') }}</span>
                <span class="num flex flex-wrap items-center gap-1.5 text-xs">{{ rupiah(i.price) }}
                  <KitPill
                    v-if="i.product_id"
                    :tone="itemTone(i)"
                  >{{ itemStatus(i) }}</KitPill>
                  <KitPill v-if="i.source === 'tamu'">dari HP</KitPill></span>
              </span>
              <button
                v-if="!atVendor(i)"
                type="button"
                class="btn btn-soft !p-1.5"
                :aria-label="`Kurangi ${i.name}`"
                @click="call(`/items/${i.id}/qty`, { delta: -1 })"
              >
                <UIcon
                  name="i-lucide-minus"
                  class="size-[15px]"
                />
              </button>
              <b class="num w-6 text-center">{{ i.qty }}</b>
              <button
                v-if="!atVendor(i)"
                type="button"
                class="btn btn-soft !p-1.5"
                :aria-label="`Tambah ${i.name}`"
                @click="call(`/items/${i.id}/qty`, { delta: 1 })"
              >
                <UIcon
                  name="i-lucide-plus"
                  class="size-[15px]"
                />
              </button>
              <button
                v-if="atVendor(i) && removable(i)"
                type="button"
                class="btn btn-sm btn-danger"
                :aria-label="`Hapus ${i.name}`"
                @click="toRemove = i"
              >
                Hapus
              </button>
              <span class="num w-20 shrink-0 text-right text-sm">{{ rupiah(i.price * i.qty) }}</span>
            </li>
          </ul>

          <ul
            v-if="bill.adjustments.length"
            class="border-t border-pos pt-1"
          >
            <li
              v-for="a in bill.adjustments"
              :key="a.id"
              class="flex items-center gap-2 py-1 text-sm"
            >
              <span class="flex-1">{{ a.label }}<span
                v-if="a.approved_name && a.kind === 'diskon'"
                class="block text-xs text-ink/60"
              >disetujui {{ a.approved_name }}</span></span>
              <span class="num font-semibold text-bamboo">-{{ rupiah(a.amount) }}</span>
              <button
                v-if="a.kind !== 'tier'"
                type="button"
                :aria-label="`Hapus ${a.label}`"
                class="p-1 text-red-dot"
                @click="callSup(`/adjustments/${a.id}/remove`, {})"
              >
                <UIcon
                  name="i-lucide-x"
                  class="size-[15px]"
                />
              </button>
            </li>
          </ul>

          <div class="border-t border-pos pt-2">
            <KitRow
              v-if="bill.tax > 0"
              k="Pajak"
              :v="rupiah(bill.tax)"
            />
            <KitRow
              :k="running ? 'Total sementara' : 'Total'"
              :v="rupiah(shownTotal)"
              strong
            />
            <template v-if="bill.prepaid">
              <KitRow
                v-for="p in paidShares"
                :key="p.id"
                :k="`${p.name} sudah bayar`"
                :v="`-${rupiah(p.amount)}`"
              />
              <KitRow
                :k="dueTotal < 0 ? 'Kelebihan bayar' : running ? 'Sisa sementara' : 'Sisa'"
                :v="rupiah(Math.abs(dueTotal))"
                strong
              />
            </template>
            <p
              v-if="bill.member && bill.points_estimate > 0 && !running"
              class="text-xs"
            >
              {{ bill.member.nickname }} mendapat sekitar {{ bill.points_estimate }} poin belanja.
            </p>
          </div>

          <p
            v-if="vendorOpen.length"
            class="rounded-xl bg-gold/30 p-3 text-sm"
          >
            <b>{{ vendorUnsent.length ? 'WA ke tetangga belum dikirim' : 'Tetangga belum memproses' }}:</b> {{ vendorWarn }}. Pastikan pesanannya ada sebelum menerima uang.
            <NuxtLink
              to="/pos/pesanan"
              class="font-semibold underline"
            >Buka Pesanan &amp; dapur</NuxtLink>
          </p>

          <div class="space-y-2">
            <button
              v-if="running"
              type="button"
              class="btn btn-red w-full py-3 max-lg:hidden"
              @click="stop"
            >
              <UIcon
                name="i-lucide-square"
                class="size-[17px]"
              /> Selesai main, hentikan waktu
            </button>
            <button
              v-else-if="money"
              type="button"
              class="btn btn-main w-full py-3 text-lg max-lg:hidden"
              :disabled="!!waiting.length || dueTotal < 0"
              @click="openPay"
            >
              {{ bill.prepaid && dueTotal === 0 ? 'Sudah dibayar semua, tutup tagihan' : `Bayar ${rupiah(Math.max(0, dueTotal))}` }}
            </button>
            <p
              v-else
              class="rounded-lg bg-pos p-2 text-sm"
            >
              Pembayaran oleh kasir.
            </p>
            <button
              v-if="bill.session_id && shownTotal > 0"
              type="button"
              class="btn btn-gold w-full"
              @click="modal = 'split'"
            >
              <UIcon
                name="i-lucide-users"
                class="size-4"
              /> {{ running ? 'Ada yang pulang duluan? Bayar bagiannya' : 'Bagi menurut lama duduk' }}
            </button>
            <p
              v-if="bill.session_id && shownTotal > 0 && running"
              class="-mt-1 text-xs text-ink/60"
            >
              Contoh: datang berempat, satu orang pulang setelah 1 jam. Ia bayar bagian 1 jam itu saja, tiga lainnya lanjut main dan bayar sisanya nanti.
            </p>
            <div class="grid grid-cols-3 gap-2">
              <button
                type="button"
                class="btn btn-soft px-2"
                @click="print"
              >
                <UIcon
                  name="i-lucide-printer"
                  class="size-4"
                /> Cetak
              </button>
              <button
                type="button"
                class="btn btn-soft px-2"
                @click="modal = 'voucher'"
              >
                <UIcon
                  name="i-lucide-ticket"
                  class="size-4"
                /> Voucher
              </button>
              <button
                v-if="money"
                type="button"
                class="btn btn-soft px-2"
                @click="openDiscount"
              >
                Diskon
              </button>
            </div>
            <button
              v-if="noMenu"
              type="button"
              class="btn btn-soft w-full"
              @click="modal = 'custom'"
            >
              Tambah biaya lain-lain
            </button>
            <button
              v-if="money"
              type="button"
              class="btn btn-sm btn-danger w-full"
              @click="modal = 'void'"
            >
              Batalkan tagihan
            </button>
          </div>
        </aside>
      </div>

      <PosBottomBar>
        <div class="flex items-center gap-3">
          <p class="min-w-0 flex-1">
            <span class="block text-xs text-ink/70">{{ running ? 'Total sementara' : bill.prepaid ? 'Sisa' : 'Total' }}</span>
            <b class="num text-xl">{{ rupiah(Math.max(0, dueTotal)) }}</b>
          </p>
          <button
            v-if="running"
            type="button"
            class="btn btn-red py-3"
            aria-label="Selesai main, hentikan waktu"
            @click="stop"
          >
            <UIcon
              name="i-lucide-square"
              class="size-4 shrink-0"
            /> Selesai main
          </button>
          <button
            v-else-if="money"
            type="button"
            class="btn btn-main px-8 py-3 text-lg"
            :aria-label="bill.prepaid && dueTotal === 0 ? 'Tutup tagihan' : `Bayar ${rupiah(Math.max(0, dueTotal))}`"
            :disabled="!!waiting.length || dueTotal < 0"
            @click="openPay"
          >
            {{ bill.prepaid && dueTotal === 0 ? 'Tutup tagihan' : 'Bayar' }}
          </button>
        </div>
      </PosBottomBar>

      <PosReceipt
        hidden
        :settings="settings"
        title="TAGIHAN, BELUM LUNAS"
        :meta="meta"
        :rows="receiptRows"
      />

      <OptionSheet
        v-if="opt"
        :product="opt"
        @close="opt = null"
        @add="addOptioned"
      />
      <PosSplitBill
        v-if="modal === 'split'"
        :key="splitKey"
        :state="bill.split"
        :locked="refunding"
        :paid="paidShares"
        :sitters="bill.sitters"
        :member-name="bill.member?.nickname ?? null"
        :member-id="bill.member?.id ?? null"
        :start="startMs"
        :end="splitEnd"
        :running="running"
        :money="money"
        :can-close="money && !waiting.length"
        :total="shownTotal"
        :table="running ? bill.live?.amount ?? 0 : bill.table_amount"
        :items="splitItems"
        @close="modal = null"
        @save="saveSplit"
        @pay="payShare"
        @pay-each="payEach"
        @pay-rest="openPay"
        @refund="refundShare"
      />
      <KitModal
        v-if="modal === 'custom'"
        title="Biaya lain-lain"
        @close="modal = null"
      >
        <PosCustomItem :add="addCustom" />
      </KitModal>
      <MemberPicker
        v-if="modal === 'member'"
        @close="modal = null"
        @pick="pickMember"
      />

      <KitModal
        v-if="modal === 'reward' && bill.member"
        :title="`Tukar poin ${bill.member.nickname}`"
        @close="modal = null"
      >
        <p class="mb-3">
          Poin tersedia: <b class="num">{{ bill.member.points }}</b>. Hadiah jam main ditukar dari halaman member dan masuk ke saldo jam.
        </p>
        <ul class="space-y-2">
          <li
            v-for="r in rewards.filter(x => x.kind !== 'jam')"
            :key="r.id"
          >
            <button
              type="button"
              :disabled="bill.member.points < r.points"
              class="w-full tile-flat p-3 flex justify-between items-center text-left disabled:opacity-50"
              @click="pickReward(r)"
            >
              <span><b>{{ r.name }}</b><span class="block text-xs">{{ r.kind === 'produk' ? `${r.product_name}, ditambahkan gratis` : `Potongan ${rupiah(r.value)}` }}</span></span>
              <b class="num">{{ r.points }} poin</b>
            </button>
          </li>
        </ul>
      </KitModal>

      <KitModal
        v-if="modal === 'voucher'"
        title="Pakai voucher"
        @close="modal = null"
      >
        <KitErr :msg="err" />
        <div
          v-if="bill.member?.vouchers?.length"
          class="mb-3"
        >
          <p class="text-sm font-semibold mb-1">
            Voucher {{ bill.member.nickname }}
          </p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="v in bill.member.vouchers.filter(x => x.kind !== 'jam')"
              :key="v.id"
              type="button"
              class="btn btn-soft py-1.5 text-sm"
              @click="useVoucher(v.code)"
            >
              {{ v.name }}
            </button>
          </div>
        </div>
        <KitField label="Kode voucher">
          <input
            v-model="code"
            class="field num w-full tracking-widest uppercase"
            placeholder="V..."
            @input="code = code.toUpperCase()"
          >
        </KitField>
        <button
          type="button"
          class="btn btn-main w-full mt-3"
          :disabled="code.length < 4"
          @click="useVoucher(code)"
        >
          Pakai
        </button>
      </KitModal>

      <KitModal
        v-if="modal === 'discount'"
        title="Diskon tagihan"
        @close="modal = null"
      >
        <div class="space-y-3">
          <div
            v-if="discounts.length"
            class="flex flex-wrap gap-2"
          >
            <button
              v-for="d in discounts"
              :key="d.id"
              type="button"
              class="btn btn-soft py-1.5 text-sm"
              @click="saveDiscount({ percent: d.pct, label: d.name })"
            >
              {{ d.name }} {{ d.pct }}%
            </button>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="[k, t] in ([['pct', 'Persen'], ['rp', 'Rupiah']] as const)"
              :key="k"
              type="button"
              class="btn"
              :class="disc.mode === k ? 'btn-main' : 'btn-soft'"
              @click="disc.mode = k"
            >
              {{ t }}
            </button>
          </div>
          <KitMoney
            v-if="disc.mode === 'rp'"
            v-model="discRp"
            label="Nominal diskon"
          />
          <input
            v-else
            v-model.number="disc.v"
            aria-label="Persen diskon"
            class="field num w-full"
            inputmode="decimal"
            placeholder="Misalnya 10"
          >
          <input
            v-model="disc.label"
            aria-label="Keterangan"
            class="field w-full"
            placeholder="Keterangan, misalnya promo pembukaan"
          >
          <p class="text-xs">
            Dihitung dari sewa meja dan menu sendiri, tidak termasuk makanan tetangga. Sampai {{ settings.kasir_discount_pct }}% kasir bisa langsung. Di atasnya perlu PIN supervisor{{ isOwner ? '' : `, maksimal ${settings.max_discount_pct}%` }}. Isi 0 untuk menghapus.
          </p>
          <button
            type="button"
            class="btn btn-main w-full"
            @click="saveDiscount(disc.mode === 'rp' ? { amount: disc.v, label: disc.label || undefined } : { percent: disc.v, label: disc.label || undefined })"
          >
            Simpan diskon
          </button>
        </div>
      </KitModal>

      <KitModal
        v-if="modal === 'extend'"
        title="Tambah waktu"
        @close="modal = null"
      >
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="n in [30, 60, 90, 120, 180]"
            :key="n"
            type="button"
            class="btn btn-soft py-3"
            @click="extend(n)"
          >
            +{{ durasi(n) }}
          </button>
        </div>
      </KitModal>

      <KitModal
        v-if="modal === 'pay'"
        :title="early ? `Bayar bagian ${early.name}` : bill.prepaid ? 'Bayar sisa' : 'Bayar'"
        wide
        @close="modal = null"
      >
        <div class="flex items-end justify-between gap-3 flex-wrap">
          <p class="font-display text-5xl font-extrabold num">
            {{ rupiah(payTarget) }}
          </p>
          <button
            v-if="bill.session_id"
            type="button"
            class="btn btn-soft"
            @click="modal = 'split'"
          >
            Bagi menurut lama duduk
          </button>
        </div>
        <KitErr :msg="payErr" />
        <p
          v-if="vendorOpen.length && !early"
          class="mt-3 rounded-xl bg-gold/30 p-3 text-sm"
        >
          <b>Cek dulu ke tetangga.</b> {{ vendorWarn }} {{ vendorUnsent.length ? 'belum dikirim lewat WA' : 'belum diproses' }}. Kalau ternyata habis, uangnya harus dikembalikan.
        </p>
        <ul class="mt-3 space-y-3">
          <li
            v-for="(l, i) in lines"
            :key="i"
            class="rounded-xl border-2 border-pos p-3 space-y-2"
          >
            <p
              v-if="l.payer"
              class="flex justify-between gap-3 font-bold"
            >
              <span class="min-w-0 truncate">{{ l.payer }}</span><span class="num">{{ rupiah(amountOf(l)) }}</span>
            </p>
            <div class="flex gap-1 items-center flex-wrap">
              <button
                v-for="[k, t] in methods"
                :key="k"
                type="button"
                :aria-pressed="l.method === k"
                class="btn py-1.5 px-3 text-sm"
                :class="l.method === k ? 'btn-main' : 'btn-soft'"
                @click="setMethod(l, k)"
              >
                {{ t }}
              </button>
              <span class="flex-1" />
              <button
                v-if="lines.length > 1"
                type="button"
                aria-label="Hapus baris"
                class="p-1 text-red-dot"
                @click="lines.splice(i, 1)"
              >
                <UIcon
                  name="i-lucide-x"
                  class="size-[17px]"
                />
              </button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <KitField
                v-if="l.method === 'jam'"
                :label="`Menit dipakai, sewa meja ${durasi(bill.table_minutes)}`"
                :hint="`Senilai ${rupiah(amountOf(l))}`"
              >
                <input
                  :value="l.minutes"
                  class="field num w-full"
                  inputmode="numeric"
                  @input="l.minutes = Number(($event.target as HTMLInputElement).value.replace(/\D/g, '')) || 0"
                >
              </KitField>
              <KitField
                v-else-if="l.method === 'dp'"
                label="DP reservasi"
              >
                <select
                  v-model="l.reservation_id"
                  class="field w-full"
                  @change="pickDp(l)"
                >
                  <option
                    v-for="r in bill.dp_available"
                    :key="r.id"
                    :value="r.id"
                  >
                    {{ r.name }}, {{ rupiah(r.dp_amount) }}
                  </option>
                </select>
              </KitField>
              <KitField
                v-else
                label="Nominal"
              >
                <KitMoney
                  :model-value="l.amount"
                  label="Nominal"
                  @update:model-value="(v: number | '') => { l.amount = v === '' ? 0 : v }"
                />
              </KitField>
              <KitField
                v-if="l.method === 'tunai'"
                label="Uang diterima"
                :hint="l.cash_received !== '' && Number(l.cash_received) >= Number(l.amount) ? `Kembalian ${rupiah(Number(l.cash_received) - Number(l.amount))}` : 'Kosongkan kalau uang pas'"
              >
                <KitMoney
                  v-model="l.cash_received"
                  label="Uang diterima"
                />
              </KitField>
              <KitField
                v-if="!['tunai', 'dp'].includes(l.method)"
                :label="needsMember(l.method) ? 'Saldo milik' : 'Poin untuk member (opsional)'"
              >
                <select
                  class="field w-full"
                  :value="l.member_id"
                  @change="onMemberSelect(l, $event)"
                >
                  <option
                    v-if="!needsMember(l.method)"
                    value=""
                  >
                    Tanpa member
                  </option>
                  <option
                    v-if="needsMember(l.method) && !l.member_id"
                    value=""
                  >
                    Pilih member
                  </option>
                  <option
                    v-for="x in members"
                    :key="x.id"
                    :value="x.id"
                  >
                    {{ x.nickname }}, {{ l.method === 'jam' ? `jam ${durasi(x.hours ?? 0)}` : `saldo ${rupiah(x.balance)}` }}
                  </option>
                  <option value="cari">
                    Cari member lain
                  </option>
                </select>
              </KitField>
            </div>
            <KitField
              v-if="needsMember(l.method) && memberById(l.member_id)"
              :label="`PIN ${memberById(l.member_id)?.nickname}, diketik sendiri oleh member`"
              :hint="payHint(l)"
            >
              <input
                v-model="l.pin"
                type="password"
                inputmode="numeric"
                maxlength="6"
                class="field num w-full tracking-widest"
                @input="l.pin = l.pin.replace(/\D/g, '')"
              >
            </KitField>
            <img
              v-if="l.method === 'qris' && settings.qris_image"
              :src="String(settings.qris_image)"
              alt="Kode QRIS"
              class="max-h-48 rounded-lg"
            >
            <p
              v-else-if="l.method === 'qris'"
              class="text-xs"
            >
              Pakai standee QRIS di kasir.
            </p>
            <p
              v-if="l.method === 'edc'"
              class="text-xs"
            >
              Potongan bank {{ settings.edc_fee_pct }}% dicatat otomatis sebagai biaya.
            </p>
          </li>
        </ul>
        <div class="flex flex-wrap gap-2 mt-3">
          <span class="text-sm font-semibold self-center">Tambah cara bayar:</span>
          <button
            v-for="[k, t] in methods"
            :key="k"
            type="button"
            class="btn btn-soft py-1.5 px-3 text-sm"
            @click="addPayLine(k)"
          >
            <UIcon
              name="i-lucide-plus"
              class="size-3.5"
            /> {{ t }}
          </button>
        </div>
        <p
          class="mt-3 font-bold num"
          :class="remaining ? 'text-red-dot' : 'text-bamboo'"
        >
          {{ remaining > 0 ? `Kurang ${rupiah(remaining)}` : remaining < 0 ? `Lebih ${rupiah(-remaining)}` : 'Pas' }}
        </p>
        <p
          v-if="lines.some(l => ['qris', 'transfer'].includes(l.method))"
          class="text-sm rounded-lg bg-gold p-3 font-semibold mt-2"
        >
          Cek notifikasi resmi di aplikasi bank sebelum menyelesaikan. Jangan terima foto layar dari tamu.
        </p>
        <button
          type="button"
          class="btn btn-main w-full py-3.5 text-lg mt-3"
          :disabled="!valid || busy"
          :aria-busy="busy"
          @click="submitPay"
        >
          {{ busy ? 'Memproses pembayaran…' : early ? 'Terima pembayaran' : 'Selesaikan pembayaran' }}
        </button>
      </KitModal>
      <MemberPicker
        v-if="pickingFor !== null"
        @close="pickingFor = null"
        @pick="takeExtra"
      />
    </template>

    <KitModal
      v-if="modal === 'void'"
      title="Batalkan tagihan"
      @close="modal = null"
    >
      <p class="text-sm mb-2">
        Perlu persetujuan supervisor. Stok dikembalikan. Kalau sudah lunas, jurnal dibalik, deposit dan jam main dikembalikan, poin belanja ditarik.
      </p>
      <input
        v-model="reason"
        aria-label="Alasan"
        class="field w-full"
        placeholder="Alasan pembatalan"
      >
      <button
        type="button"
        class="btn btn-red w-full mt-3"
        :disabled="reason.length < 3"
        @click="doVoid"
      >
        Batalkan tagihan
      </button>
    </KitModal>

    <PosRemoveOrder
      v-if="toRemove"
      :items="[toRemove]"
      :paid="bill.status === 'paid'"
      @close="toRemove = null"
      @done="reload"
    />

    <SupervisorPrompt
      v-if="supPrompt"
      :message="supPrompt.message"
      @ok="supPrompt.ok"
      @cancel="supPrompt.cancel"
    />
  </section>
  <KitSkel
    v-else
    kind="page"
  />
</template>
