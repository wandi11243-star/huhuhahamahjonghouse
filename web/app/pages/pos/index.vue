<script setup lang="ts">
import { jam, rupiah, todayKey } from '~/utils/format'

definePageMeta({ layout: 'pos', middleware: 'staff' })

interface Totals { bills: number, total: number, avg: number, tables: number, minutes?: number, self: number, other: number, partner: number, discount: number }
interface Sales {
  days: number
  totals: Totals
  prev?: Totals | null
  happy_hour?: number
  series: { day: string, total: number }[]
  items: { name: string, qty: number, sales: number }[]
  heat: { day: string, hours: number[] }[]
}
interface Dashboard {
  period: string
  sales: Sales | null
  week_ago: Totals | null
  now: { running: number, tables: number, soon: number, reservations: number, late: number, pending_orders: number, queue: number }
  occupancy: number
  busiest: { hour: number, v: number }[]
  vouchers: number
  next_event: { id: number, name: string, starts_at: string, players: number } | null
  games: { games: number, players: number } | null
  board: { member_id: number, rank: number, nickname: string, avatar?: string, points?: number }[]
  staff: { name: string, clock_in: string, clock_out: string | null }[]
  alerts: { pending_hands: number, low_stock: number }
  checklist: { key: string, label: string, done: boolean, to: string, must: boolean }[]
}

const { staff, staffStatus } = useSession()
const { get } = useApi()
const toast = useToast()
const owner = computed(() => staff.value?.role === 'owner')
/** hari, kemarin, 7, bulan, atau satu bulan tertentu (YYYY-MM). */
const period = ref('hari')
const month = computed({
  get: () => (period.value.includes('-') ? period.value : ''),
  set: (m: string) => {
    period.value = m
  },
})
const today = computed(() => staffStatus.value?.today ?? todayKey())
const off = computed(() => featureList(staffStatus.value?.features_off))
const data = ref<Dashboard | null>(null)
const failed = ref(false)
const PERIODS = [{ v: 'hari', l: 'Hari ini' }, { v: 'kemarin', l: 'Kemarin' }, { v: '7', l: '7 hari' }, { v: 'bulan', l: 'Bulan ini' }] as const

const periodLabel = computed(() => month.value
  ? new Date(`${month.value}-01T00:00:00Z`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  : (PERIODS.find(p => p.v === period.value)?.l ?? '').toLowerCase())

async function load(): Promise<void> {
  const asked = period.value
  try {
    const d = await get<Dashboard>('/pos/dashboard', { period: asked })
    // Jawaban lama yang datang belakangan tidak boleh menimpa periode yang baru dipilih.
    if (asked !== period.value) {
      return
    }
    data.value = d
    failed.value = false
  }
  catch (e) {
    if (!data.value) {
      failed.value = true
    }
    toast.add({ title: (e as Error).message, color: 'error' })
  }
}
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  void load()
  timer = setInterval(() => {
    if (!document.hidden) {
      void load()
    }
  }, 30000)
})
onBeforeUnmount(() => clearInterval(timer))
watch(period, load)

function salam(): string {
  const h = new Date(Date.now() + 7 * 3600e3).getUTCHours()
  return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 19 ? 'Selamat sore' : 'Selamat malam'
}

const t = computed(() => data.value?.sales?.totals ?? null)
const must = computed(() => (data.value?.checklist ?? []).filter(c => c.must))
const left = computed(() => must.value.filter(c => !c.done).length)
const live = computed(() => {
  const d = data.value
  if (!d) {
    return []
  }
  return [
    { label: 'Meja jalan', value: `${d.now.running}/${d.now.tables}`, icon: 'i-lucide-grid-2x2', to: '/pos/meja', warn: d.now.soon ? `${d.now.soon} hampir habis` : '' },
    { label: 'Pesanan menunggu', value: d.now.pending_orders, icon: 'i-lucide-chef-hat', to: '/pos/pesanan', warn: d.now.late ? `${d.now.late} terlambat` : '' },
    { label: 'Reservasi sisa hari ini', value: d.now.reservations, icon: 'i-lucide-calendar-clock', to: '/pos/reservasi', warn: d.now.queue ? `${d.now.queue} antre` : '' },
    { label: 'Hand perlu disetujui', value: d.alerts.pending_hands, icon: 'i-lucide-triangle-alert', to: '/pos/game', warn: '' },
  ].filter(x => !heldPath(x.to, off.value))
})

function delta(a: number, b?: number | null): string {
  if (!b) {
    return ''
  }
  const d = Math.round(((a - b) / b) * 100)
  return `${d >= 0 ? '▲ naik' : '▼ turun'} ${Math.abs(d)}%`
}
const omzetSub = computed(() => {
  const d = data.value
  if (!t.value || !d) {
    return ''
  }
  const base = `${t.value.bills} tagihan, rata-rata ${rupiah(t.value.avg)}`
  if (d.week_ago) {
    const x = delta(t.value.total, d.week_ago.total)
    return x ? `${base} · ${x} dari minggu lalu` : base
  }
  const x = delta(t.value.total, d.sales?.prev?.total)
  return x ? `${base} · ${x} dari periode sebelumnya` : base
})

const series = computed(() => data.value?.sales?.series ?? [])
const seriesMax = computed(() => Math.max(1, ...series.value.map(x => Number(x.total))))
const cutoff = computed(() => Number(staffStatus.value?.cutoff ?? 4))
const heatCols = computed(() => Array.from({ length: 24 }, (_, i) => (i + cutoff.value) % 24))
const heatTone = (v: number): string => v >= 80 ? 'bg-jade-deep' : v >= 50 ? 'bg-jade' : v >= 25 ? 'bg-jade/55' : v > 0 ? 'bg-jade/20' : 'bg-pos'
</script>

<template>
  <section
    v-if="data"
    class="space-y-5"
  >
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="text-sm text-ink/60">
          {{ salam() }}, {{ staff?.name }}
        </p>
        <h1 class="text-4xl font-extrabold leading-tight">
          Hari ini di venue
        </h1>
      </div>
      <div
        v-if="owner"
        class="flex flex-wrap items-center gap-2 pb-1"
        role="group"
        aria-label="Periode"
      >
        <button
          v-for="p in PERIODS"
          :key="p.v"
          type="button"
          :aria-pressed="period === p.v"
          class="btn whitespace-nowrap"
          :class="period === p.v ? 'btn-main' : 'btn-soft'"
          @click="period = p.v"
        >
          {{ p.l }}
        </button>
        <KitMonth
          v-model="month"
          :today="today"
          :active="month !== ''"
        />
      </div>
    </div>

    <section
      v-if="owner && left > 0"
      class="rounded-2xl bg-felt text-tile p-5"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-2xl font-extrabold">
            Siap buka
          </h2>
          <p class="text-sm text-tile/80">
            {{ must.length - left }} dari {{ must.length }} langkah wajib selesai.
          </p>
        </div>
        <div class="h-2.5 w-48 rounded-full bg-felt-deep overflow-hidden">
          <div
            class="h-full bg-gold"
            :style="{ width: `${((must.length - left) / must.length) * 100}%` }"
          />
        </div>
      </div>
      <ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-4">
        <li
          v-for="c in data.checklist"
          :key="c.key"
        >
          <NuxtLink
            :to="c.to"
            class="flex items-center gap-2 rounded-xl px-3 py-2 text-sm"
            :class="c.done ? 'bg-felt-deep text-tile/70' : 'bg-tile text-ink font-semibold'"
          >
            <span
              class="size-5 rounded-full grid place-items-center shrink-0"
              :class="c.done ? 'bg-bamboo' : 'border-2 border-ink/30'"
            >
              <UIcon
                v-if="c.done"
                name="i-lucide-check"
                class="size-3.5"
              />
            </span>
            {{ c.label }}
            <span
              v-if="!c.must && !c.done"
              class="ml-auto text-xs font-normal text-ink/50"
            >bisa nanti</span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <section
      class="grid grid-cols-2 gap-3"
      :class="live.length > 3 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'"
    >
      <NuxtLink
        v-for="x in live"
        :key="x.label"
        :to="x.to"
        class="rounded-2xl bg-white p-4 hover:shadow-[0_3px_0_var(--color-line)]"
      >
        <div class="flex items-center justify-between text-ink/60">
          <span class="text-sm">{{ x.label }}</span>
          <UIcon
            :name="x.icon"
            class="size-[18px]"
          />
        </div>
        <p class="font-display text-3xl font-extrabold num mt-1">
          {{ x.value }}
        </p>
        <p class="text-xs font-semibold text-red-dot h-4">
          {{ x.warn }}
        </p>
      </NuxtLink>
    </section>

    <section
      v-if="t"
      class="grid grid-cols-1 lg:grid-cols-3 gap-3"
    >
      <div class="rounded-2xl p-4 bg-felt text-tile">
        <p class="text-sm text-tile/80">
          Omzet {{ periodLabel }}
        </p>
        <p class="font-display text-3xl font-extrabold num leading-tight mt-0.5">
          {{ rupiah(t.total) }}
        </p>
        <p class="text-xs mt-0.5 text-tile/75">
          {{ omzetSub }}
        </p>
      </div>
      <div class="rounded-2xl p-4 bg-white">
        <p class="text-sm text-ink/70">
          Sewa meja
        </p>
        <p class="font-display text-3xl font-extrabold num leading-tight mt-0.5">
          {{ rupiah(t.tables) }}
        </p>
        <p class="text-xs mt-0.5 text-ink/60">
          {{ Math.round(Number(t.minutes ?? 0) / 60) }} jam main<span v-if="data.sales?.happy_hour">, happy hour {{ rupiah(data.sales.happy_hour) }}</span>
        </p>
      </div>
      <div class="rounded-2xl p-4 bg-white">
        <p class="text-sm text-ink/70">
          Minuman dan makanan
        </p>
        <p class="font-display text-3xl font-extrabold num leading-tight mt-0.5">
          {{ rupiah(Number(t.self) + Number(t.other) + Number(t.partner)) }}
        </p>
        <p class="text-xs mt-0.5 text-ink/60">
          Tetangga {{ rupiah(t.partner) }}
        </p>
      </div>
    </section>

    <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4 items-start">
      <div class="space-y-4">
        <section
          v-if="data.sales && data.sales.days > 1"
          class="rounded-2xl bg-white p-4"
        >
          <h2 class="font-display text-lg font-extrabold mb-3">
            Omzet per hari
          </h2>
          <figure aria-label="Omzet per hari">
            <div class="flex items-end gap-[3px] h-40">
              <div
                v-for="x in series"
                :key="x.day"
                class="flex-1 min-w-0 flex flex-col justify-end h-full"
                :title="`${x.day}: ${rupiah(x.total)}`"
              >
                <div
                  class="rounded-t"
                  :class="Number(x.total) ? 'bg-felt-light' : 'bg-pos'"
                  :style="{ height: `${Math.max(Number(x.total) ? 3 : 1, (Number(x.total) / seriesMax) * 100)}%` }"
                />
              </div>
            </div>
            <div class="flex gap-[3px] mt-1 text-[10px] text-ink/70">
              <span
                v-for="(x, i) in series"
                :key="x.day"
                class="flex-1 min-w-0 text-center"
              >{{ series.length <= 16 || i % Math.ceil(series.length / 10) === 0 ? x.day.slice(8) : '' }}</span>
            </div>
          </figure>
        </section>

        <section
          v-if="data.sales?.heat?.length"
          class="rounded-2xl bg-white p-4"
        >
          <div class="flex items-center justify-between mb-3">
            <h2 class="font-display text-lg font-extrabold">
              Pemakaian meja
            </h2>
            <span class="text-sm text-ink/60">rata-rata {{ data.occupancy }}%</span>
          </div>
          <div class="scroll-thin overflow-x-auto">
            <table
              class="text-[10px] border-separate border-spacing-[2px]"
              aria-label="Persen meja terpakai per jam"
            >
              <thead>
                <tr>
                  <th />
                  <th
                    v-for="(h, i) in heatCols"
                    :key="i"
                    class="font-normal text-ink/60 w-5"
                  >
                    {{ i % 3 === 0 ? h : '' }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="r in data.sales.heat"
                  :key="r.day"
                >
                  <th class="font-normal text-ink/60 pr-1 text-right whitespace-nowrap">
                    {{ r.day.slice(5) }}
                  </th>
                  <td
                    v-for="(v, i) in r.hours"
                    :key="i"
                    :title="`${r.day} jam ${heatCols[i]}: ${v}%`"
                    class="size-5 rounded"
                    :class="heatTone(v)"
                  />
                </tr>
              </tbody>
            </table>
            <p class="flex items-center gap-2 text-xs text-ink/60 mt-1">
              Sepi <span class="size-3 rounded bg-pos" /><span class="size-3 rounded bg-jade/20" /><span class="size-3 rounded bg-jade/55" /><span class="size-3 rounded bg-jade" /><span class="size-3 rounded bg-jade-deep" /> Penuh
            </p>
          </div>
          <p
            v-if="data.busiest.length"
            class="text-sm mt-2"
          >
            Paling ramai jam {{ data.busiest.map(b => `${String(b.hour).padStart(2, '0')}.00`).join(', ') }}.
          </p>
        </section>

        <section
          v-if="data.sales"
          class="rounded-2xl bg-white p-4"
        >
          <h2 class="font-display text-lg font-extrabold mb-2">
            Menu terlaris
          </h2>
          <ol class="text-sm">
            <li
              v-for="(i, k) in data.sales.items.slice(0, 6)"
              :key="i.name"
              class="flex justify-between py-1.5 border-t border-pos first:border-0"
            >
              <span><b class="num mr-2 text-ink/50">{{ k + 1 }}</b>{{ i.name }}</span><span class="num">{{ i.qty }}x, {{ rupiah(i.sales) }}</span>
            </li>
          </ol>
          <p
            v-if="!data.sales.items.length"
            class="text-sm text-ink/60"
          >
            Belum ada penjualan.
          </p>
        </section>
      </div>

      <div class="space-y-4">
        <section class="rounded-2xl bg-white p-4">
          <div class="flex items-center justify-between mb-2">
            <h2 class="font-display text-lg font-extrabold">
              Peringkat malam ini
            </h2>
            <NuxtLink
              to="/pos/game"
              class="text-sm underline"
            >Game</NuxtLink>
          </div>
          <p
            v-if="data.games"
            class="text-sm text-ink/60 mb-2"
          >
            {{ data.games.games }} game selesai, {{ data.games.players }} pemain.
          </p>
          <ol class="space-y-1">
            <li
              v-for="r in data.board"
              :key="r.member_id"
              class="flex items-center gap-2"
            >
              <b class="num w-5">{{ r.rank }}</b>
              <TileAvatar
                :id="r.avatar"
                :size="22"
              />
              <span class="flex-1 truncate">{{ r.nickname }}</span>
              <b class="num">{{ r.points }}</b>
            </li>
          </ol>
          <p
            v-if="!data.board.length"
            class="text-sm"
          >
            Belum ada skor malam ini.
          </p>
        </section>

        <NuxtLink
          v-if="data.next_event"
          :to="`/pos/acara/${data.next_event.id}`"
          class="block rounded-2xl bg-gold p-4"
        >
          <p class="text-sm font-semibold flex items-center gap-1.5">
            <UIcon
              name="i-lucide-trophy"
              class="size-4"
            /> Acara berikutnya
          </p>
          <p class="font-display text-xl font-extrabold">
            {{ data.next_event.name }}
          </p>
          <p class="text-sm">
            {{ new Date(data.next_event.starts_at.replace(' ', 'T') + 'Z').toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) }}, {{ data.next_event.players }} pendaftar
          </p>
        </NuxtLink>

        <section class="rounded-2xl bg-white p-4">
          <div class="flex items-center justify-between mb-2">
            <h2 class="font-display text-lg font-extrabold">
              Staf hari ini
            </h2>
            <NuxtLink
              to="/pos/staf"
              class="text-sm underline"
            >Absen</NuxtLink>
          </div>
          <ul class="text-sm space-y-1">
            <li
              v-for="s in data.staff"
              :key="s.name + s.clock_in"
              class="flex justify-between"
            >
              <span class="flex items-center gap-1.5"><UIcon
                name="i-lucide-users"
                class="size-3.5"
              /> {{ s.name }}</span>
              <span class="num text-ink/70">{{ jam(s.clock_in) }}{{ s.clock_out ? `-${jam(s.clock_out)}` : ', masih di venue' }}</span>
            </li>
          </ul>
          <p
            v-if="!data.staff.length"
            class="text-sm text-ink/60"
          >
            Belum ada yang absen masuk.
          </p>
        </section>

        <section
          v-if="owner && ((data.alerts.low_stock > 0 && !off.includes('menu')) || data.vouchers > 0)"
          class="rounded-2xl bg-white p-4"
        >
          <h2 class="font-display text-lg font-extrabold mb-2">
            Catatan
          </h2>
          <ul class="text-sm space-y-1">
            <li v-if="data.alerts.low_stock > 0 && !off.includes('menu')">
              <NuxtLink
                to="/pos/menu"
                class="underline"
              >
                {{ data.alerts.low_stock }} menu stoknya menipis
              </NuxtLink>
            </li>
            <li v-if="data.vouchers > 0">
              {{ data.vouchers }} voucher member masih aktif
            </li>
          </ul>
        </section>
      </div>
    </div>
  </section>

  <div
    v-else-if="failed"
    class="rounded-2xl bg-white p-6 text-center space-y-3"
  >
    <p class="font-semibold">
      Beranda gagal dimuat.
    </p>
    <button
      type="button"
      class="btn btn-main"
      @click="load"
    >
      Coba lagi
    </button>
  </div>
  <div
    v-else
    class="space-y-4 animate-pulse"
    aria-busy="true"
    aria-label="Memuat beranda"
  >
    <div class="h-12 w-72 rounded-xl bg-white" />
    <div class="h-40 rounded-2xl bg-white" />
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div
        v-for="i in 4"
        :key="i"
        class="h-28 rounded-2xl bg-white"
      />
    </div>
  </div>
</template>
