<script setup lang="ts">
import { durasi, jam, rupiah, todayKey } from '~/utils/format'
import { downloadCsv } from '~/utils/range'

definePageMeta({ layout: 'pos', middleware: 'staff', roles: ['owner', 'kasir'] })

type Num = number | string
interface Totals { bills: number, total: number, avg: number, tables: number, minutes: number, self: number, other: number, partner: number, discount: number, tax: number, member_bills: number }
interface Report {
  from: string
  to: string
  days: number
  totals: Totals
  prev: Totals | null
  by_method: { method: string, n: number, amount: Num, fee: Num }[]
  deposit: { topup: number, bonus: number, used: number, refund: number, outstanding: number, members: number }
  series: { day: string, bills: Num, total: Num, tables: Num, fnb: Num }[]
  hours: { hour: Num, bills: Num, total: Num }[]
  items: { name: string, category: string, partner: Num, qty: Num, sales: Num, cost: Num }[]
  by_staff: { name: string, bills: Num, total: Num }[]
  tables: { id: number, name: string, sessions: Num, minutes: Num, revenue: Num, utilization: number }[]
  heat: { day: string, hours: number[] }[]
  voids: { n: Num, total: Num } | null
  modes: { mode: string, n: Num, amount: Num, minutes: Num }[]
  types: { type: string, n: Num, amount: Num, minutes: Num }[]
  happy_hour: number
  categories: { category: string | null, qty: Num, sales: Num }[]
  source: { source: string, n: Num, sales: Num }[]
  slow: { name: string, n: Num, minutes: Num }[]
  unsold: string[]
  reservations: { n: Num, came: Num, noshow: Num, cancelled: Num }
  shifts: { id: number, staff_name: string, opened_at: string, closed_at: string | null, opening_cash: Num, expected_cash: Num, counted_cash: Num }[]
  fnb_month: { month: string, value: number }
  open_hours: number
  new_members: number
  rounds: number
  hands: number
}
interface BillRow { id: number, status: string, total: Num, method: string | null, paid_at: string | null, place: string | null, member: string | null }

const METHOD: Record<string, string> = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer', edc: 'Kartu EDC', deposit: 'Deposit member', jam: 'Jam main member', paket_jam: 'Jam main member', dp: 'DP reservasi' }
const MODE: Record<string, string> = { terbuka: 'Jam terbuka', jam: 'Jam tetap', paket: 'Paket' }
const TAX_LIMIT = 15000000
const n = (v: Num | null | undefined): number => Number(v ?? 0)
const pct = (a: number, b: number): number | null => (b ? Math.round(((a - b) / b) * 100) : null)
const shortDay = (d: string): string => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`

const { staff, staffStatus } = useSession()
const isOwner = computed(() => staff.value?.role === 'owner')
const today = computed(() => staffStatus.value?.today || todayKey())
const cutoff = computed(() => Number(staffStatus.value?.cutoff ?? 4))
const range = ref<[string, string]>([today.value, today.value])
const tab = ref('ringkas')
const billDay = ref(today.value)
const { data: r, reload: reloadReport, error: reportError } = usePoll<Report>(() => `/pos/report/sales?from=${range.value[0]}&to=${range.value[1]}`, 0)
const { data: bills } = usePoll<BillRow[]>(() => (tab.value === 'tagihan' ? `/pos/bills/history?day=${billDay.value}` : ''), 0)

const single = computed(() => r.value?.from === r.value?.to)
const fnb = (t: Totals): number => n(t.self) + n(t.other) + n(t.partner)
const chart = computed(() => {
  const x = r.value
  if (!x) {
    return []
  }
  if (!single.value) {
    return x.series.map(d => ({ label: shortDay(d.day), value: n(d.total) }))
  }
  return Array.from({ length: 24 }, (_, h) => ({ label: String(h), value: n(x.hours.find(y => n(y.hour) === h)?.total) }))
    .filter((_, h) => h >= 8 || x.hours.some(y => n(y.hour) === h && n(y.total)))
})
const kpis = computed(() => {
  const x = r.value
  if (!x) {
    return []
  }
  const t = x.totals
  const p = x.prev
  return [
    { label: 'Omzet', value: rupiah(n(t.total)), p: p ? pct(n(t.total), n(p.total)) : null, sub: '' },
    { label: 'Tagihan lunas', value: String(t.bills), p: null, sub: `Rata-rata ${rupiah(n(t.avg))} per tagihan` },
    { label: 'Sewa meja', value: rupiah(n(t.tables)), p: p ? pct(n(t.tables), n(p.tables)) : null, sub: `${durasi(n(t.minutes))} bermain` },
    { label: 'Makanan dan minuman', value: rupiah(fnb(t)), p: p ? pct(fnb(t), fnb(p)) : null, sub: '' },
  ]
})
const fee = computed(() => (r.value?.by_method ?? []).reduce((a, m) => a + n(m.fee), 0))

function exportCsv(): void {
  const x = r.value
  if (!x) {
    return
  }
  downloadCsv(`omzet-${x.from}-${x.to}.csv`, [
    ['Tanggal', 'Tagihan', 'Omzet', 'Sewa meja', 'Makanan dan minuman'],
    ...x.series.map(d => [d.day, d.bills, d.total, d.tables, d.fnb]),
    [],
    ['Produk', 'Qty', 'Penjualan', 'Modal'],
    ...x.items.map(i => [i.name, i.qty, i.sales, n(i.partner) ? '' : i.cost]),
  ])
}
function print(): void {
  window.print()
}
const refreshing = ref(false)

async function refreshReport(): Promise<void> {
  if (refreshing.value) return
  refreshing.value = true
  try {
    await reloadReport()
  }
  finally {
    refreshing.value = false
  }
}
</script>

<template>
  <div class="print-area">
    <KitTitle :sub="r ? (single ? `Hari usaha ${r.from}` : `${r.from} sampai ${r.to}, ${r.days} hari`) : undefined">
      Laporan
      <template #right>
        <div class="flex flex-wrap gap-2 print:hidden">
          <UButton
            color="neutral"
            variant="soft"
            icon="i-lucide-refresh-cw"
            :loading="refreshing"
            @click="refreshReport"
          >
            Muat ulang
          </UButton>
          <button
            type="button"
            class="btn btn-soft"
            @click="print"
          >
            <UIcon
              name="i-lucide-printer"
              class="size-4"
            /> Cetak
          </button>
          <button
            v-if="isOwner"
            type="button"
            class="btn btn-soft"
            @click="exportCsv"
          >
            <UIcon
              name="i-lucide-download"
              class="size-4"
            /> CSV
          </button>
        </div>
      </template>
    </KitTitle>
    <div class="mb-4">
      <KitRange
        v-model="range"
        :today="today"
        :owner="isOwner"
      />
    </div>

    <p
      v-if="reportError"
      role="alert"
      class="mb-4 text-red"
    >
      {{ reportError.message }}
    </p>
    <p
      v-else-if="!r"
      role="status"
      class="mb-4 text-ink/60"
    >
      Memuat laporan…
    </p>
    <template v-if="r">
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <div
          v-for="k in kpis"
          :key="k.label"
          class="bg-white rounded-2xl p-4"
        >
          <p class="text-sm">
            {{ k.label }}
          </p>
          <p class="font-display text-2xl font-extrabold num mt-1">
            {{ k.value }}
          </p>
          <p
            v-if="k.p !== null"
            class="text-xs font-semibold"
            :class="k.p >= 0 ? 'text-bamboo' : 'text-red-dot'"
          >
            {{ k.p >= 0 ? 'Naik' : 'Turun' }} {{ Math.abs(k.p) }}% dari periode sebelumnya
          </p>
          <p
            v-if="k.sub"
            class="text-xs"
          >
            {{ k.sub }}
          </p>
        </div>
      </div>

      <div class="print:hidden">
        <KitTabs
          v-model="tab"
          :items="[['ringkas', 'Ringkasan'], ['meja', 'Meja & jam ramai'], ['produk', 'Menu'], ['shift', 'Shift kasir'], ['tagihan', 'Daftar tagihan']]"
        />
      </div>

      <div
        v-if="tab === 'ringkas'"
        class="grid grid-cols-1 lg:grid-cols-3 gap-4"
      >
        <KitPanel
          :title="single ? 'Omzet per jam' : 'Omzet per hari'"
          class="lg:col-span-2"
        >
          <KitBars
            label="Grafik omzet"
            :data="chart"
          />
        </KitPanel>
        <KitPanel title="Rincian omzet">
          <KitRow
            k="Sewa meja"
            :v="rupiah(n(r.totals.tables))"
          />
          <KitRow
            k="Minuman kita"
            :v="rupiah(n(r.totals.self))"
          />
          <KitRow
            k="Lain-lain"
            :v="rupiah(n(r.totals.other))"
          />
          <KitRow
            k="Makanan tetangga"
            :v="rupiah(n(r.totals.partner))"
            muted
          />
          <KitRow
            k="Diskon dan tukar poin"
            :v="rupiah(-n(r.totals.discount))"
          />
          <KitRow
            v-if="n(r.totals.tax) > 0"
            k="Pajak daerah"
            :v="rupiah(n(r.totals.tax))"
          />
          <KitRow
            k="Total dibayar tamu"
            :v="rupiah(n(r.totals.total))"
            strong
          />
          <p class="text-xs mt-2">
            Makanan tetangga adalah uang titipan. Yang jadi pendapatan Huhu Haha hanya komisinya.
          </p>
        </KitPanel>
        <KitPanel title="Cara bayar">
          <KitRow
            v-for="m in r.by_method"
            :key="m.method"
            :k="`${METHOD[m.method] ?? m.method} (${m.n})`"
            :v="rupiah(n(m.amount))"
          />
          <p
            v-if="!r.by_method.length"
            class="text-sm"
          >
            Belum ada pembayaran.
          </p>
          <p
            v-if="fee"
            class="text-xs mt-2"
          >
            Potongan QRIS {{ rupiah(fee) }}.
          </p>
        </KitPanel>
        <KitPanel title="Deposit member">
          <KitRow
            k="Isi deposit masuk"
            :v="rupiah(r.deposit.topup)"
          />
          <KitRow
            k="Bonus diberikan"
            :v="rupiah(r.deposit.bonus)"
          />
          <KitRow
            k="Dipakai bayar"
            :v="rupiah(r.deposit.used)"
          />
          <KitRow
            k="Dikembalikan"
            :v="rupiah(r.deposit.refund)"
          />
          <KitRow
            :k="`Saldo member (${r.deposit.members} orang)`"
            :v="rupiah(r.deposit.outstanding)"
            strong
          />
          <p class="text-xs mt-2">
            Saldo ini uang tamu yang belum dipakai. Di pembukuan tercatat sebagai utang, bukan pendapatan.
          </p>
        </KitPanel>
        <KitPanel title="Lain-lain">
          <KitRow
            k="Member baru"
            :v="String(r.new_members)"
          />
          <KitRow
            k="Tagihan dengan member"
            :v="`${r.totals.member_bills} dari ${r.totals.bills}`"
          />
          <KitRow
            k="Game selesai"
            :v="String(r.rounds)"
          />
          <KitRow
            k="Hand dimainkan"
            :v="String(r.hands)"
          />
          <KitRow
            k="Reservasi"
            :v="`${n(r.reservations.n)}, ${n(r.reservations.came)} datang, ${n(r.reservations.noshow)} tidak datang`"
          />
          <KitRow
            k="Tagihan dibatalkan"
            :v="n(r.voids?.n) ? `${n(r.voids?.n)}, ${rupiah(n(r.voids?.total))}` : '0'"
          />
          <template v-if="isOwner">
            <KitRow
              v-for="s in r.by_staff"
              :key="s.name"
              :k="`Kasir ${s.name}`"
              :v="`${s.bills} tagihan, ${rupiah(n(s.total))}`"
              muted
            />
          </template>
        </KitPanel>
        <KitPanel
          v-if="isOwner"
          :title="`Pajak daerah ${r.fnb_month.month}`"
          class="lg:col-span-3"
        >
          <KitMeter
            :value="r.fnb_month.value"
            :max="TAX_LIMIT"
          />
          <p class="text-sm mt-2">
            Penjualan makanan dan minuman bulan ini {{ rupiah(r.fnb_month.value) }} dari batas {{ rupiah(TAX_LIMIT) }}.
            {{ r.fnb_month.value > TAX_LIMIT ? 'Sudah lewat batas. Bicarakan dengan Bapenda soal kewajiban pajak restoran 10%.' : 'Di bawah batas ini, menurut Perda Pekanbaru 1/2024, makanan dan minuman tidak kena pajak restoran. Pastikan lagi ke Bapenda.' }}
          </p>
        </KitPanel>
      </div>

      <template v-if="tab === 'meja'">
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
          <KitPanel
            title="Peta jam ramai"
            class="lg:col-span-3"
          >
            <KitHeat
              :heat="r.heat"
              :cutoff="cutoff"
            />
            <p class="text-xs mt-2">
              Kotak gelap berarti hampir semua meja terpakai di jam itu. Kotak terang berulang di jam yang sama adalah kandidat happy hour.
            </p>
          </KitPanel>
          <KitPanel title="Cara sewa">
            <KitRow
              v-for="m in r.modes"
              :key="m.mode"
              :k="`${MODE[m.mode] ?? m.mode} (${m.n})`"
              :v="rupiah(n(m.amount))"
            />
            <p
              v-if="!r.modes.length"
              class="text-sm"
            >
              Belum ada.
            </p>
          </KitPanel>
          <KitPanel title="Jenis meja">
            <KitRow
              v-for="m in r.types"
              :key="m.type"
              :k="`${m.type} (${m.n}, ${durasi(n(m.minutes))})`"
              :v="rupiah(n(m.amount))"
            />
            <p
              v-if="!r.types.length"
              class="text-sm"
            >
              Belum ada.
            </p>
          </KitPanel>
          <KitPanel title="Happy hour">
            <KitRow
              k="Sewa dengan tarif happy hour"
              :v="rupiah(r.happy_hour)"
            />
            <p class="text-xs mt-2">
              Bandingkan dengan peta jam ramai: kalau jam happy hour tetap sepi, tarifnya tidak menarik tamu baru dan hanya memotong margin.
            </p>
          </KitPanel>
        </div>
        <KitPanel :title="`Pemakaian meja, buka ${r.open_hours} jam per hari`">
          <ul class="space-y-3">
            <li
              v-for="x in r.tables"
              :key="x.id"
            >
              <div class="flex justify-between text-sm">
                <b>{{ x.name }}</b><span class="num">{{ x.sessions }} sesi, {{ durasi(n(x.minutes)) }}, {{ rupiah(n(x.revenue)) }}, terpakai {{ x.utilization }}%</span>
              </div>
              <div class="mt-1">
                <KitMeter
                  :value="x.utilization"
                  :max="100"
                />
              </div>
            </li>
          </ul>
          <p class="text-xs mt-3">
            Meja yang terpakai di bawah 20% terus-menerus bisa diganti promo jam sepi atau dipakai untuk turnamen kecil.
          </p>
        </KitPanel>
      </template>

      <template v-if="tab === 'produk'">
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
          <KitPanel title="Per kategori">
            <KitRow
              v-for="x in r.categories"
              :key="x.category ?? '-'"
              :k="`${x.category || 'Lainnya'} (${x.qty})`"
              :v="rupiah(n(x.sales))"
            />
          </KitPanel>
          <KitPanel title="Asal pesanan">
            <KitRow
              v-for="x in r.source"
              :key="x.source"
              :k="`${x.source === 'tamu' ? 'Dari HP tamu' : 'Dicatat staf'} (${x.n})`"
              :v="rupiah(n(x.sales))"
            />
            <p class="text-xs mt-2">
              Pesanan dari HP mengurangi bolak-balik staf ke meja.
            </p>
          </KitPanel>
          <KitPanel title="Paling lama dibuat">
            <KitRow
              v-for="x in r.slow"
              :key="x.name"
              :k="x.name"
              :v="`${n(x.minutes)} menit`"
            />
            <p
              v-if="!r.slow.length"
              class="text-sm"
            >
              Belum ada data.
            </p>
            <p
              v-if="r.unsold.length"
              class="text-xs mt-3"
            >
              <b>Tidak terjual sama sekali:</b> {{ r.unsold.join(', ') }}.
            </p>
          </KitPanel>
        </div>
        <div class="bg-white rounded-2xl overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-left">
                <th class="p-3">
                  Produk
                </th>
                <th class="p-3 text-right">
                  Terjual
                </th>
                <th class="p-3 text-right">
                  Penjualan
                </th>
                <th
                  v-if="isOwner"
                  class="p-3 text-right"
                >
                  Laba kotor
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="i in r.items"
                :key="i.name + i.partner"
                class="border-t border-pos"
              >
                <td class="p-3">
                  {{ i.name }}<span
                    v-if="n(i.partner)"
                    class="text-xs"
                  > (tetangga)</span>
                </td>
                <td class="p-3 text-right num">
                  {{ n(i.qty) }}
                </td>
                <td class="p-3 text-right num">
                  {{ rupiah(n(i.sales)) }}
                </td>
                <td
                  v-if="isOwner"
                  class="p-3 text-right num"
                >
                  {{ n(i.partner) ? '-' : rupiah(n(i.sales) - n(i.cost)) }}
                </td>
              </tr>
              <tr v-if="!r.items.length">
                <td
                  class="p-3"
                  colspan="4"
                >
                  Belum ada penjualan.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <KitPanel
        v-if="tab === 'shift'"
        title="Shift di periode ini"
      >
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-left text-ink/60">
                <th class="py-1">
                  Kasir
                </th>
                <th>Buka</th>
                <th>Tutup</th>
                <th class="text-right">
                  Modal
                </th>
                <th class="text-right">
                  Seharusnya
                </th>
                <th class="text-right">
                  Dihitung
                </th>
                <th class="text-right">
                  Selisih
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="x in r.shifts"
                :key="x.id"
                class="border-t border-pos"
              >
                <td class="py-1.5 font-semibold">
                  {{ x.staff_name }}
                </td>
                <td class="num">
                  {{ jam(x.opened_at) }}
                </td>
                <td class="num">
                  {{ x.closed_at ? jam(x.closed_at) : 'buka' }}
                </td>
                <td class="text-right num">
                  {{ rupiah(n(x.opening_cash)) }}
                </td>
                <td class="text-right num">
                  {{ x.closed_at ? rupiah(n(x.expected_cash)) : '-' }}
                </td>
                <td class="text-right num">
                  {{ x.closed_at ? rupiah(n(x.counted_cash)) : '-' }}
                </td>
                <td
                  class="text-right num font-bold"
                  :class="x.closed_at && n(x.counted_cash) < n(x.expected_cash) ? 'text-red-dot' : ''"
                >
                  {{ !x.closed_at ? '-' : n(x.counted_cash) - n(x.expected_cash) ? rupiah(n(x.counted_cash) - n(x.expected_cash)) : 'pas' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p
          v-if="!r.shifts.length"
          class="text-sm"
        >
          Tidak ada shift.
        </p>
      </KitPanel>

      <KitPanel
        v-if="tab === 'tagihan'"
        title="Tagihan selesai"
      >
        <template
          v-if="isOwner"
          #right
        >
          <input
            v-model="billDay"
            aria-label="Tanggal"
            type="date"
            class="field !w-auto !py-1.5"
          >
        </template>
        <ul class="text-sm">
          <li
            v-for="b in bills ?? []"
            :key="b.id"
            class="flex justify-between gap-3 py-1.5 border-t border-pos first:border-0"
          >
            <NuxtLink
              class="underline text-left"
              :to="`/pos/tagihan/${b.id}`"
            >
              #{{ b.id }} {{ b.place }}{{ b.member ? `, ${b.member}` : '' }}
            </NuxtLink>
            <span class="num shrink-0">{{ b.paid_at ? jam(b.paid_at) : '' }}
              <b
                v-if="b.status === 'void'"
                class="text-red-dot"
              >Dibatalkan</b>
              <template v-else>{{ METHOD[b.method ?? ''] ?? 'Campuran' }} {{ rupiah(n(b.total)) }}</template>
            </span>
          </li>
          <li v-if="bills && !bills.length">
            Belum ada tagihan selesai.
          </li>
        </ul>
      </KitPanel>
    </template>
  </div>
</template>
