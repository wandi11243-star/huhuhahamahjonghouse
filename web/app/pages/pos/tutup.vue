<script setup lang="ts">
import { jam, rupiah, tanggal, todayKey } from '~/utils/format'
import type { ReceiptRow } from '~/components/PosReceipt.vue'

definePageMeta({ layout: 'pos', middleware: 'staff' })

type Method = 'tunai' | 'qris' | 'transfer' | 'edc'
interface Preview {
  day: string
  pos: Record<Method, number>
  lines: { method: Method, pos: number, actual: number }[]
  tolerance: number
  opening_cash: number
  cash_moves: { ref_type: string, masuk: number, keluar: number }[]
  running: { name: string, started_at: string }[]
  open_bills: { id: number, place: string | null, total: number }[]
  open_shifts: { id: number, staff_id: number, staff_name: string, opened_at: string, opening_cash: number }[]
  record: { closed: number | boolean, note: string, staff_name: string | null, occurred_at: string } | null
}
interface Sales {
  totals: { bills: number, tables: number, self: number, other: number, partner: number, discount: number, total: number }
  by_method: { method: string, amount: number }[]
  deposit: { topup: number, bonus: number }
  voids: { n: number, total: number }
}
interface CloseRow { day: string, diff: number | string, closed: number | boolean }

/** Metode yang menghasilkan uang sungguhan. Deposit, jam main, dan DP sudah dibayar sebelumnya. */
const METHODS: [Method, string, string][] = [
  ['tunai', 'Tunai', 'Semua uang di laci, termasuk modal'],
  ['qris', 'QRIS', 'Uang masuk di aplikasi QRIS'],
  ['transfer', 'Transfer', 'Uang masuk di mutasi bank'],
  ['edc', 'Kartu EDC', 'Total di struk settlement mesin EDC'],
]
const REF: Record<string, string> = {
  tagihan: 'Penjualan tunai', topup: 'Isi deposit tunai', refund: 'Pengembalian deposit', pembelian: 'Belanja bahan', batal_beli: 'Batal belanja', biaya: 'Biaya',
  setor_tetangga: 'Setor tetangga', modal: 'Setor modal', prive: 'Ambil pemilik', pindah: 'Pindah ke atau dari bank', pendapatan: 'Pendapatan lain',
  bayar_duluan: 'Bayar duluan', batal_tagihan: 'Batal tagihan', selisih_kas: 'Selisih kas', manual: 'Jurnal manual',
}
const METHOD: Record<string, string> = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer', edc: 'Kartu EDC', deposit: 'Deposit', jam: 'Jam main', dp: 'DP reservasi' }

const { staff } = useSession()
const { get, post } = useApi()
const isOwner = computed(() => staff.value?.role === 'owner')
const today = todayKey()
const day = ref(today)
const p = ref<Preview | null>(null)
const sales = ref<Sales | null>(null)
const settings = ref<Record<string, string | number> | null>(null)
const history = ref<CloseRow[]>([])
const blank = (): Record<Method, string> => ({ tunai: '', qris: '', transfer: '', edc: '' })
const typed = ref(blank())
const note = ref('')
const handover = ref(false)
const err = ref('')
const msg = ref('')

async function load(): Promise<void> {
  try {
    p.value = await get<Preview>('/pos/finance/close', { day: day.value })
    sales.value = await get<Sales>('/pos/report/sales', { from: day.value, to: day.value }).catch(() => null)
    if (isOwner.value) {
      history.value = await get<CloseRow[]>('/pos/finance/closes')
    }
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
onMounted(async () => {
  await load()
  settings.value = await get<Record<string, string | number>>('/pos/settings').catch(() => null)
})
watch(day, () => {
  msg.value = ''
  note.value = ''
  typed.value = blank()
  void load()
})

const closed = computed(() => Boolean(p.value?.record?.closed))
const rec = computed(() => (closed.value ? p.value?.record ?? null : null))
const myShift = computed(() => p.value?.open_shifts.some(x => x.staff_id === staff.value?.id) ?? false)

function type(method: Method, raw: string): void {
  typed.value[method] = raw.replace(/\D/g, '').slice(0, 12)
}
const shown = (v: string): string => (v === '' ? '' : Number(v).toLocaleString('id-ID'))
const lines = computed(() => METHODS.flatMap(([method, label, hint]) => {
  const saved = p.value?.lines.find(l => l.method === method)
  if (closed.value) {
    return saved ? [{ method, label, hint, pos: saved.pos, actual: saved.actual as number | null, diff: saved.actual - saved.pos }] : []
  }
  const pos = p.value?.pos[method] ?? 0
  const v = typed.value[method]
  // Metode tanpa transaksi dianggap nol. Yang ada transaksinya harus diisi, supaya kosong tidak terbaca sebagai uang hilang.
  const actual = v === '' ? (pos === 0 ? 0 : null) : Number(v)
  return [{ method, label, hint, pos, actual, diff: actual === null ? null : actual - pos }]
}))
const total = computed(() => ({
  pos: lines.value.reduce((a, l) => a + l.pos, 0),
  actual: lines.value.reduce((a, l) => a + (l.actual ?? 0), 0),
}))
const missing = computed(() => lines.value.filter(l => l.actual === null).map(l => l.label))
const totalDiff = computed(() => (missing.value.length ? null : total.value.actual - total.value.pos))
const tolerance = computed(() => p.value?.tolerance ?? 0)
const needNote = computed(() => lines.value.some(l => l.diff !== null && Math.abs(l.diff) > tolerance.value))
const signed = (n: number): string => (n > 0 ? `+${rupiah(n)}` : rupiah(n))
const tone = (n: number | null): string => (n === null ? 'text-ink/50' : n === 0 ? 'text-bamboo' : Math.abs(n) > tolerance.value ? 'text-red-dot' : '')
const prepaid = computed(() => (sales.value?.by_method ?? []).filter(m => ['deposit', 'jam', 'dp'].includes(m.method) && Number(m.amount) > 0))

const z = computed<ReceiptRow[]>(() => {
  const s = sales.value
  const pv = p.value
  if (!pv) {
    return []
  }
  const rows: ReceiptRow[] = []
  if (s) {
    const t = s.totals
    rows.push(['Tagihan lunas', String(t.bills)], ['Sewa meja', rupiah(t.tables)], ['Minuman', rupiah(t.self)], ['Lain-lain', rupiah(t.other)],
      ['Makanan tetangga', rupiah(t.partner)], ['Diskon', rupiah(-t.discount)], '-', ['OMZET', rupiah(t.total), true], '-',
      ...s.by_method.map(m => [METHOD[m.method] ?? m.method, rupiah(Number(m.amount))] as ReceiptRow),
      '-', ['Isi deposit', rupiah(s.deposit.topup)], ['Bonus deposit', rupiah(s.deposit.bonus)], '-')
  }
  for (const l of lines.value) {
    if (l.pos || l.actual) {
      rows.push([`${l.label} POS`, rupiah(l.pos)])
      if (closed.value) {
        rows.push([`${l.label} actual`, rupiah(l.actual)], ['Selisih', signed(l.diff ?? 0), true])
      }
    }
  }
  if (closed.value) {
    rows.push('-', ['TOTAL SELISIH', signed(total.value.actual - total.value.pos), true])
  }
  if (s?.voids.n) {
    rows.push(['Dibatalkan', `${s.voids.n}, ${rupiah(Number(s.voids.total))}`])
  }
  return rows
})

async function act(fn: () => Promise<unknown>, ok: string): Promise<void> {
  err.value = ''
  try {
    await fn()
    msg.value = ok
    await load()
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
function doClose(): void {
  const pv = p.value
  if (!pv) {
    return
  }
  if ((pv.running.length || pv.open_bills.length) && !window.confirm('Masih ada meja jalan atau tagihan belum dibayar. Tetap tutup kasir? Tagihan itu akan masuk hari berikutnya.')) {
    return
  }
  void act(() => post('/pos/finance/close', { day: day.value, actual: Object.fromEntries(lines.value.map(l => [l.method, l.actual])), note: note.value || undefined }),
    'Kasir ditutup. Transaksi baru akan masuk hari usaha berikutnya setelah jam pergantian hari.')
}
function reopen(): void {
  if (window.confirm(`Buka kembali hari ${day.value}? Transaksi bisa ditambah lagi.`)) {
    void act(() => post('/pos/finance/reopen', { day: day.value }), 'Hari dibuka kembali.')
  }
}
const printNow = (): void => {
  setTimeout(() => window.print(), 50)
}
</script>

<template>
  <div>
    <KitTitle :sub="`Hari usaha ${day}. Pergantian hari jam ${String(settings?.day_cutoff ?? 4).padStart(2, '0')}.00.`">
      Tutup kasir
      <template
        v-if="isOwner"
        #right
      >
        <input
          v-model="day"
          aria-label="Hari usaha"
          type="date"
          class="field !w-auto"
          :max="today"
        >
      </template>
    </KitTitle>
    <KitErr :msg="err" />
    <KitErr
      :msg="msg"
      ok
    />
    <template v-if="p">
      <div
        v-if="!closed && (p.running.length || p.open_bills.length)"
        class="rounded-xl border-2 border-gold bg-gold/15 p-3 text-sm mb-4"
      >
        <b>Selesaikan dulu sebelum menutup.</b>
        <p v-if="p.running.length">
          Meja masih jalan: {{ p.running.map(r => `${r.name} sejak ${jam(r.started_at)}`).join(', ') }}.
        </p>
        <p v-if="p.open_bills.length">
          Tagihan belum dibayar: {{ p.open_bills.map(b => `#${b.id} ${b.place ?? ''} ${rupiah(b.total)}`).join(', ') }}.
        </p>
      </div>
      <p
        v-if="!closed && p.open_shifts.length"
        class="rounded-xl bg-white p-3 text-sm mb-4"
      >
        Shift terbuka: {{ p.open_shifts.map(x => `${x.staff_name} sejak ${jam(x.opened_at)}, modal laci ${rupiah(x.opening_cash)}`).join('; ') }}. Ikut ditutup saat tutup kasir.
      </p>
      <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4">
        <div class="space-y-4">
          <PosShiftCard
            v-if="day === today && !closed && !myShift"
            @changed="load"
          />
          <section
            v-else-if="day === today && !closed"
            class="bg-white rounded-2xl p-4"
          >
            <button
              type="button"
              class="flex w-full items-center justify-between font-semibold"
              :aria-expanded="handover"
              @click="handover = !handover"
            >
              Ganti kasir di tengah hari
              <UIcon
                :name="handover ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                class="size-5"
              />
            </button>
            <template v-if="handover">
              <p class="text-sm my-2">
                Tutup shiftmu di sini, lalu kasir berikutnya membuka shift sendiri. Untuk akhir hari tidak perlu, shift ikut ditutup saat tutup kasir.
              </p>
              <PosShiftCard @changed="load" />
            </template>
          </section>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div
              v-for="[k, v, sub, cls] in ([
                ['Total POS', rupiah(total.pos), p.opening_cash && !closed ? `termasuk modal laci ${rupiah(p.opening_cash)}` : 'menurut sistem', ''],
                ['Total Actual', rupiah(total.actual), 'uang yang benar-benar ada', ''],
                ['Selisih', totalDiff === null ? '-' : signed(totalDiff), totalDiff === null ? 'isi Actual dulu' : totalDiff === 0 ? 'cocok' : totalDiff > 0 ? 'uang lebih' : 'uang kurang', tone(totalDiff)],
              ] as const)"
              :key="k"
              class="rounded-2xl bg-white p-4 last:col-span-2 sm:last:col-span-1"
            >
              <p class="text-sm">
                {{ k }}
              </p>
              <p
                class="num text-xl sm:text-2xl font-extrabold"
                :class="cls"
              >
                {{ v }}
              </p>
              <p class="text-xs text-ink/70">
                {{ sub }}
              </p>
            </div>
          </div>
          <KitPanel title="POS dan Actual per metode">
            <div
              class="hidden sm:grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)] gap-3 pb-2 text-sm font-semibold text-ink/70"
              aria-hidden="true"
            >
              <span>Metode</span><span class="text-right">POS</span><span class="text-right">Actual</span><span class="text-right">Selisih</span>
            </div>
            <div
              v-for="l in lines"
              :key="l.method"
              class="grid grid-cols-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t border-pos py-3"
            >
              <div class="col-span-2 sm:col-span-1">
                <b>{{ l.label }}</b>
                <span class="block text-xs text-ink/70">{{ l.hint }}</span>
              </div>
              <p class="num sm:text-right">
                <span class="block text-xs text-ink/70 sm:hidden">POS</span>{{ rupiah(l.pos) }}
              </p>
              <p
                v-if="closed"
                class="num text-right font-semibold"
              >
                <span class="block text-xs font-normal text-ink/70 sm:hidden">Actual</span>{{ rupiah(l.actual) }}
              </p>
              <label v-else>
                <span class="block text-xs text-ink/70 sm:hidden">Actual</span>
                <input
                  :aria-label="`Actual ${l.label}`"
                  class="field num w-full text-right"
                  inputmode="numeric"
                  :placeholder="l.pos === 0 ? '0' : 'Isi'"
                  :value="shown(typed[l.method])"
                  @input="type(l.method, ($event.target as HTMLInputElement).value)"
                >
              </label>
              <p
                class="num col-span-2 sm:col-span-1 text-right font-bold"
                :class="tone(l.diff)"
              >
                <span class="text-xs font-normal text-ink/70 sm:hidden">Selisih </span>{{ l.diff === null ? '-' : signed(l.diff) }}
              </p>
            </div>
            <div
              v-if="p.cash_moves.length || p.opening_cash"
              class="border-t border-pos pt-3 text-sm"
            >
              <h3 class="mb-1 font-semibold">
                Rincian tunai menurut POS
              </h3>
              <KitRow
                k="Modal laci"
                :v="rupiah(p.opening_cash)"
              />
              <KitRow
                v-for="m in p.cash_moves"
                :key="m.ref_type"
                :k="REF[m.ref_type] ?? m.ref_type"
                :v="rupiah(m.masuk - m.keluar)"
              />
            </div>
            <p
              v-if="prepaid.length"
              class="mt-3 text-xs text-ink/70"
            >
              Tidak ikut dihitung karena uangnya sudah diterima sebelumnya: {{ prepaid.map(m => `${METHOD[m.method]} ${rupiah(Number(m.amount))}`).join(', ') }}.
            </p>
          </KitPanel>
          <KitPanel
            v-if="!closed"
            title="Tutup kasir"
          >
            <KitField
              label="Catatan"
              :hint="`Wajib diisi bila ada metode yang selisihnya lebih dari ${rupiah(tolerance)}.`"
            >
              <textarea
                v-model="note"
                class="field w-full"
                rows="2"
              />
            </KitField>
            <button
              type="button"
              class="btn btn-main w-full mt-3"
              :disabled="missing.length > 0 || (needNote && note.trim().length < 3)"
              @click="doClose"
            >
              <UIcon
                name="i-lucide-lock"
                class="size-[17px]"
              /> Tutup kasir {{ day }}
            </button>
            <p
              v-if="missing.length"
              class="mt-2 text-sm font-semibold"
            >
              Isi Actual dulu: {{ missing.join(', ') }}.
            </p>
            <p class="text-xs mt-2">
              Setelah ditutup, transaksi hari ini terkunci. Selisih tunai dicatat ke akun selisih kas. Hanya pemilik yang bisa membuka kembali.
            </p>
          </KitPanel>
          <KitPanel
            v-else
            title="Sudah ditutup"
          >
            <p class="text-sm">
              Ditutup {{ rec?.staff_name }}{{ rec ? ` pada ${tanggal(rec.occurred_at)} ${jam(rec.occurred_at)}` : '' }}.{{ rec?.note ? ` Catatan: ${rec.note}` : '' }}
            </p>
            <button
              v-if="isOwner"
              type="button"
              class="btn btn-soft mt-3"
              @click="reopen"
            >
              <UIcon
                name="i-lucide-lock-open"
                class="size-4"
              /> Buka kembali
            </button>
          </KitPanel>
        </div>
        <div class="space-y-4">
          <KitPanel title="Laporan tutup kasir">
            <template #right>
              <button
                type="button"
                class="btn btn-soft py-1.5"
                @click="printNow"
              >
                <UIcon
                  name="i-lucide-printer"
                  class="size-4"
                /> Cetak
              </button>
            </template>
            <template
              v-for="(r, i) in z"
              :key="i"
            >
              <hr
                v-if="r === '-'"
                class="my-1 border-pos"
              >
              <KitRow
                v-else
                :k="r[0]"
                :v="r[1]"
                :strong="r[2]"
              />
            </template>
          </KitPanel>
          <PosReceipt
            hidden
            :settings="settings"
            :title="`TUTUP KASIR ${day}`"
            :meta="[rec ? `Ditutup ${rec.staff_name ?? ''}` : 'Belum ditutup']"
            :rows="z"
          />
          <KitPanel
            v-if="isOwner && history.length"
            title="Riwayat tutup kasir"
          >
            <ul class="text-sm">
              <li
                v-for="h in history"
                :key="h.day"
                class="flex justify-between py-1.5 border-t border-pos first:border-0"
              >
                <button
                  type="button"
                  class="btn btn-xs btn-line num"
                  @click="day = h.day"
                >
                  {{ h.day }}
                </button>
                <span
                  class="num"
                  :class="Number(h.diff) ? 'text-red-dot font-semibold' : ''"
                >{{ h.closed ? (Number(h.diff) ? `selisih ${signed(Number(h.diff))}` : 'cocok') : 'dibuka lagi' }}</span>
              </li>
            </ul>
          </KitPanel>
        </div>
      </div>
    </template>
  </div>
</template>
