<script setup lang="ts">
import { durasi, jam, parseServerTime, rupiah, ZONE } from '~/utils/format'
import type { Reservation } from '~/types/reservation'
import type { Slot } from '~/utils/timeline'

definePageMeta({ layout: 'pos', middleware: 'staff' })

interface QueueRow { id: number, name: string, phone: string | null, pax: number, status: string, type_id: number | null, type_name: string | null, table_name: string | null, created_at: string }
interface Queue { rows: QueueRow[], free: number, next_free: number | null, ends: number[] }
interface TableRow { id: number, name: string, type_id: number | null, type_name: string | null, session_id: number | null, needs_clean: boolean | number, bill_id: number | null, started_at: string | null, mode: string | null, planned_min: number | null, label: string | null, guest_name: string | null, member: string | null }
interface MemberRow { id: number, nickname: string, name: string, phone: string }

const route = useRoute()
const router = useRouter()
const { staff, staffStatus } = useSession()
const { get, post } = useApi()
const err = ref('')
const tab = computed(() => (route.query.tab === 'antrian' ? 'antrian' : 'reservasi'))
const money = computed(() => staff.value?.role !== 'floor')
const now = useNow(30000)

const wa = (p: string): string => p.replace(/\D/g, '').replace(/^0/, '62')

const cutoff = computed(() => Number(staffStatus.value?.cutoff ?? 4))
const today = computed(() => businessDay(now.value, cutoff.value))
const VIEWS = [['kalender', 'Per meja'], ['minggu', '7 hari'], ['daftar', 'Daftar']] as const
const view = ref<typeof VIEWS[number][0]>('kalender')
const day = ref(today.value)
const days = computed(() => (view.value === 'minggu' ? 7 : 1))
watch(tab, (k) => {
  // Antrian selalu soal malam ini.
  if (k === 'antrian') {
    day.value = today.value
    view.value = 'kalender'
  }
}, { immediate: true })
function pickDay(e: Event): void {
  const v = (e.target as HTMLInputElement).value
  if (v) {
    day.value = v
  }
}
// Diambil satu hari lebih, karena jam lewat tengah malam masih milik hari usaha sebelumnya.
const { data: fetched, reload: reloadRes } = usePoll<Reservation[]>(computed(() => `/pos/reservations?day=${day.value}&days=${days.value + 1}`), 30000)
const dayOf = (r: Reservation): string => businessDay(parseServerTime(r.start_at), cutoff.value)
const reservations = computed(() => fetched.value?.filter(r => dayOf(r) >= day.value && dayOf(r) < addDay(day.value, days.value)))
const { data: queue, reload: reloadQueue } = usePoll<Queue>('/pos/queue', 8000)
const { data: board, reload: reloadBoard } = usePoll<{ tables: TableRow[] }>('/pos/tables', 15000)
const settings = ref<Record<string, string | number>>({})
onMounted(async () => {
  try {
    settings.value = await get<Record<string, string | number>>('/pos/settings')
  }
  catch {
    // pesan WA tetap jalan tanpa nama venue
  }
})

const tables = computed(() => board.value?.tables ?? [])
const types = computed(() => {
  const seen = new Map<number, string>()
  for (const t of tables.value) {
    if (t.type_id !== null && t.type_name) {
      seen.set(t.type_id, t.type_name)
    }
  }
  return [...seen].map(([id, name]) => ({ id, name }))
})
const free = computed(() => tables.value.filter(t => !t.session_id && !t.needs_clean))

function addDay(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
function wib(ms: number): { date: string, time: string } {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms)
  const v = (t: string): string => p.find(x => x.type === t)?.value ?? ''
  return { date: `${v('year')}-${v('month')}-${v('day')}`, time: `${v('hour')}:${v('minute')}` }
}
const week = computed(() => Array.from({ length: 7 }, (_, i) => {
  const key = addDay(day.value, i)
  return { key, list: (reservations.value ?? []).filter(r => r.status !== 'batal' && dayOf(r) === key) }
}))
const dayTitle = (k: string): string => new Date(`${k}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

// Kalender
const upcoming = computed(() => (fetched.value ?? []).filter(r => r.status === 'aktif').map(r => ({ table: r.table_id, start: parseServerTime(r.start_at), end: parseServerTime(r.start_at) + r.duration_min * 60000 })))
const forecast = computed(() => queueForecast(
  waiting.value,
  tables.value.map(t => ({ id: t.id, type_id: t.type_id, busyUntil: !t.session_id ? 0 : t.mode === 'terbuka' ? null : parseServerTime(t.started_at) + (t.planned_min ?? 0) * 60000 })),
  upcoming.value,
  now.value,
))
function liveSlot(t: TableRow): Slot {
  const start = parseServerTime(t.started_at)
  const open = t.mode === 'terbuka'
  return {
    key: `main-${t.id}`,
    kind: 'main',
    table: t.id,
    start,
    // Minimal satu jam supaya namanya terbaca.
    end: Math.max(now.value, open ? start + HOUR : start + (t.planned_min ?? 0) * 60000),
    title: t.member || t.guest_name || t.label || 'Sedang main',
    sub: open ? 'jam terbuka' : durasi(t.planned_min ?? 0),
  }
}
function bookedSlot(r: Reservation): Slot {
  const start = parseServerTime(r.start_at)
  return {
    key: `res-${r.id}`,
    kind: r.status === 'datang' ? 'datang' : 'reservasi',
    table: r.table_id,
    start,
    end: start + r.duration_min * 60000,
    title: r.name,
    sub: `${r.pax} orang${r.dp_status === 'dibayar' ? ', DP' : ''}`,
  }
}
const slots = computed<Slot[]>(() => {
  const isToday = day.value === today.value
  const live = isToday ? tables.value.filter(t => t.session_id).map(liveSlot) : []
  // Reservasi yang tamunya sedang main sudah terwakili oleh blok mejanya.
  const booked = (reservations.value ?? []).filter(r => r.status === 'aktif' || r.status === 'datang').map(bookedSlot)
    .filter(s => s.kind !== 'datang' || !live.some(l => l.table === s.table && l.start < s.end && l.end > s.start))
  const queued = isToday
    ? forecast.value.map((f): Slot => ({ key: `antri-${f.guest.id}`, kind: 'antrian', table: f.table, start: f.start, end: f.end, title: `${waiting.value.findIndex(w => w.id === f.guest.id) + 1}. ${f.guest.name}`, sub: `${f.guest.pax} orang` }))
    : []
  return [...live, ...booked, ...queued]
})
const openId = ref(0)
const opened = computed(() => fetched.value?.find(r => r.id === openId.value))
function openRes(id: number): void {
  err.value = ''
  openId.value = id
}
function pickSlot(key: string): void {
  const [kind, id] = key.split('-')
  if (kind === 'res') {
    openRes(Number(id))
  }
  else if (kind === 'antri') {
    setTab('antrian')
  }
  else {
    const bill = tables.value.find(t => t.id === Number(id))?.bill_id
    if (bill) {
      void navigateTo(`/pos/tagihan/${bill}`)
    }
  }
}
function createAt(table: number | null, at: number): void {
  openNew({ ...wib(at), table_id: table ?? '' })
}

// Tamu datang: buka meja atas nama reservasi, supaya DP-nya ikut ke tagihan.
const arriving = ref<Reservation | null>(null)
const arriveTable = ref<number | ''>('')
function openArrive(r: Reservation): void {
  err.value = ''
  arriving.value = r
  arriveTable.value = free.value.find(t => t.id === r.table_id)?.id ?? ''
}
async function startReserved(): Promise<void> {
  const r = arriving.value
  if (!r || !arriveTable.value) {
    return
  }
  err.value = ''
  try {
    const name = r.name.slice(0, 40)
    const x = await post<{ bill_id: number }>(`/pos/tables/${arriveTable.value}/start`, { guest_name: name, label: name, member_id: r.member_id ?? undefined, reservation_id: r.id })
    await navigateTo(`/pos/tagihan/${x.bill_id}`)
  }
  catch (e) {
    err.value = (e as Error).message
    await reloadBoard()
  }
}

function setTab(k: 'reservasi' | 'antrian'): void {
  void router.replace({ query: k === 'reservasi' ? {} : { tab: k } })
}
async function run(fn: () => Promise<unknown>): Promise<boolean> {
  err.value = ''
  try {
    await fn()
    await Promise.all([reloadRes(), reloadQueue()])
    return true
  }
  catch (e) {
    err.value = (e as Error).message
    return false
  }
}

// Reservasi
/** Pilihan lama reservasi dalam jam. Minimal 1 jam, sama dengan sewa meja minimal. */
const HOURS = Array.from({ length: 47 }, (_, i) => 1 + i / 2)
const edit = ref<{ id?: number, name: string, phone: string, date: string, time: string, duration_min: number, pax: number, table_id: number | '', note: string, member_id: number | null } | null>(null)
const pick = ref(false)
function blank(): NonNullable<typeof edit.value> {
  return { name: '', phone: '', date: day.value, time: '19:00', duration_min: 180, pax: 4, table_id: '', note: '', member_id: null }
}
function openNew(at: Partial<NonNullable<typeof edit.value>> = {}): void {
  err.value = ''
  edit.value = { ...blank(), ...at }
}
function openEdit(r: Reservation): void {
  err.value = ''
  const w = wib(parseServerTime(r.start_at))
  edit.value = { id: r.id, name: r.name, phone: r.phone ?? '', date: w.date, time: w.time, duration_min: Math.max(60, r.duration_min), pax: r.pax, table_id: r.table_id ?? '', note: r.note ?? '', member_id: r.member_id }
}
function takeMember(m: MemberRow): void {
  if (edit.value) {
    Object.assign(edit.value, { member_id: m.id, name: m.name || m.nickname, phone: m.phone || edit.value.phone })
  }
  pick.value = false
}
async function saveRes(): Promise<void> {
  const e = edit.value
  if (e && await run(() => post('/pos/reservations', { ...e, phone: e.phone || undefined, note: e.note || undefined, table_id: e.table_id || undefined, member_id: e.member_id ?? undefined }))) {
    edit.value = null
  }
}
const resStatus = (r: Reservation, status: string) => run(() => post(`/pos/reservations/${r.id}/status`, { status }))
function reminder(r: Reservation): string {
  const dp = r.dp_status === 'tidak' && Number(settings.value.reserve_dp) ? ` Mohon DP ${rupiah(Number(settings.value.reserve_dp))} untuk mengunci meja.` : ''
  return `https://wa.me/${wa(r.phone ?? '')}?text=${encodeURIComponent(`Halo ${r.name}, mengingatkan reservasi meja mahjong di ${settings.value.venue_name || 'Huhu Haha'} jam ${jam(r.start_at)} untuk ${r.pax} orang.${dp} Sampai ketemu.`)}`
}

// DP
const dp = ref<{ r: Reservation, mode: 'bayar' | 'akhir', amount: number, method: 'tunai' | 'qris' | 'transfer' } | null>(null)
function openDp(r: Reservation, mode: 'bayar' | 'akhir'): void {
  dp.value = { r, mode, amount: Number(settings.value.reserve_dp) || 50000, method: mode === 'bayar' ? 'qris' : 'tunai' }
}
async function payDp(): Promise<void> {
  const d = dp.value
  if (d && await run(() => post(`/pos/reservations/${d.r.id}/dp`, { amount: d.amount, method: d.method }))) {
    dp.value = null
  }
}
async function endDp(action: 'hangus' | 'kembalikan', method?: 'tunai' | 'bank'): Promise<void> {
  const d = dp.value
  if (d && await run(() => post(`/pos/reservations/${d.r.id}/dp`, { action, method }))) {
    dp.value = null
  }
}

// Antrian
const f = reactive({ name: '', phone: '', pax: 4, type_id: '' as number | '' })
const waiting = computed(() => (queue.value?.rows ?? []).filter(r => ['menunggu', 'dipanggil'].includes(r.status)))
const finished = computed(() => (queue.value?.rows ?? []).filter(r => !['menunggu', 'dipanggil'].includes(r.status)))
const addQueue = () => run(async () => {
  await post('/pos/queue', { name: f.name, phone: f.phone || undefined, pax: f.pax, type_id: f.type_id || undefined })
  Object.assign(f, { name: '', phone: '' })
})
const queueStatus = (r: QueueRow, status: string) => run(() => post(`/pos/queue/${r.id}/status`, { status }))
async function seat(r: QueueRow, e: Event): Promise<void> {
  const el = e.target as HTMLSelectElement
  const id = Number(el.value)
  el.value = ''
  if (!id) {
    return
  }
  try {
    const x = await post<{ bill_id: number }>(`/pos/tables/${id}/start`, { guest_name: r.name, label: r.name })
    await post(`/pos/queue/${r.id}/status`, { status: 'duduk', table_id: id })
    await navigateTo(`/pos/tagihan/${x.bill_id}`)
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
const guess = (r: QueueRow): string => {
  const f = forecast.value.find(x => x.guest.id === r.id)
  return f ? `, perkiraan ${f.start <= now.value ? 'bisa sekarang' : `jam ${jam(f.start)}`} di ${tables.value.find(t => t.id === f.table)?.name}` : ''
}
const waitMin = (r: QueueRow): number => Math.max(0, Math.round((now.value - parseServerTime(r.created_at)) / 60000))
</script>

<template>
  <div>
    <KitTitle>Reservasi &amp; antrian</KitTitle>
    <div
      role="tablist"
      class="no-bar flex gap-1 overflow-x-auto pb-1 mb-3"
    >
      <button
        v-for="[k, l] in ([['reservasi', 'Reservasi'], ['antrian', 'Antrian datang langsung']] as const)"
        :key="k"
        type="button"
        role="tab"
        :aria-selected="tab === k"
        class="btn py-1.5 text-sm whitespace-nowrap"
        :class="tab === k ? 'btn-main' : 'btn-soft'"
        @click="setTab(k)"
      >
        {{ l }}<template v-if="k === 'antrian' && waiting.length">
          ({{ waiting.length }})
        </template>
      </button>
    </div>

    <div v-if="tab === 'reservasi'">
      <KitErr :msg="err" />
      <div class="flex flex-wrap items-center gap-2 mb-4">
        <div class="flex items-center gap-1">
          <button
            type="button"
            class="btn btn-soft !px-2.5 h-11"
            aria-label="Sebelumnya"
            @click="day = addDay(day, -days)"
          >
            <UIcon
              name="i-lucide-chevron-left"
              class="size-5"
            />
          </button>
          <input
            :value="day"
            aria-label="Tanggal"
            type="date"
            class="field h-11 !py-1.5"
            @change="pickDay"
          >
          <button
            type="button"
            class="btn btn-soft !px-2.5 h-11"
            aria-label="Berikutnya"
            @click="day = addDay(day, days)"
          >
            <UIcon
              name="i-lucide-chevron-right"
              class="size-5"
            />
          </button>
        </div>
        <button
          type="button"
          class="btn btn-soft h-11 text-sm"
          :disabled="day === today"
          @click="day = today"
        >
          Hari ini
        </button>
        <div
          class="flex gap-1"
          role="group"
          aria-label="Tampilan"
        >
          <button
            v-for="[k, l] in VIEWS"
            :key="k"
            type="button"
            class="btn h-11 text-sm"
            :class="view === k ? 'bg-felt text-tile' : 'btn-soft'"
            :aria-pressed="view === k"
            @click="view = k"
          >
            {{ l }}
          </button>
        </div>
        <button
          type="button"
          class="btn btn-main h-11 sm:ml-auto"
          @click="openNew()"
        >
          <UIcon
            name="i-lucide-calendar-plus"
            class="size-[17px]"
          /> Reservasi baru
        </button>
      </div>
      <h2
        v-if="view !== 'minggu'"
        class="font-bold text-lg mb-2"
      >
        {{ dayTitle(day) }}
      </h2>

      <template v-if="view === 'kalender'">
        <PosTimeline
          :day="day"
          :cutoff="cutoff"
          :tables="tables"
          :slots="slots"
          :now="now"
          @pick="pickSlot"
          @create="createAt"
        />
        <p class="text-xs mt-3 text-ink/70">
          Klik bagian kosong untuk membuat reservasi di meja dan jam itu. Klik blok kuning untuk mengubah, mencatat DP, atau saat tamunya datang.
        </p>
      </template>

      <div
        v-else-if="view === 'minggu'"
        class="scroll-thin overflow-x-auto bg-white rounded-2xl"
      >
        <div class="grid grid-cols-7 min-w-[980px] divide-x divide-line">
          <section
            v-for="d in week"
            :key="d.key"
            class="min-h-80 min-w-0"
          >
            <button
              type="button"
              class="w-full px-3 py-2.5 text-left border-b border-line hover:bg-pos"
              :class="d.key === today ? 'bg-gold/25' : ''"
              @click="day = d.key; view = 'kalender'"
            >
              <b class="block text-sm">{{ dayTitle(d.key) }}</b>
              <span class="text-xs text-ink/70">{{ d.list.length ? `${d.list.length} reservasi` : 'Kosong' }}</span>
            </button>
            <ul class="p-1.5 space-y-1.5">
              <li
                v-for="r in d.list"
                :key="r.id"
              >
                <button
                  type="button"
                  class="w-full rounded-lg px-2 py-1.5 text-left text-xs"
                  :class="r.status === 'aktif' ? 'bg-gold' : r.status === 'datang' ? 'bg-[#d3ebda]' : 'bg-pos line-through'"
                  @click="openRes(r.id)"
                >
                  <b class="num">{{ jam(r.start_at) }}</b> {{ r.name }}
                  <span class="block">{{ r.table_name || 'Belum ada meja' }}, {{ r.pax }} orang</span>
                </button>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <template v-else>
        <div class="space-y-2">
          <PosReservationCard
            v-for="r in reservations ?? []"
            :key="r.id"
            class="bg-white"
            :r="r"
            :money="money"
            :remind="reminder(r)"
            @dp="openDp(r, $event)"
            @edit="openEdit(r)"
            @status="resStatus(r, $event)"
            @arrive="openArrive(r)"
          />
        </div>
        <KitSkel
          v-if="!reservations"
          :count="4"
        />
        <KitEmpty v-if="reservations && !reservations.length">
          Belum ada reservasi di tanggal ini.
        </KitEmpty>
      </template>
    </div>

    <div
      v-else-if="queue"
      class="space-y-5"
    >
      <div
        class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start"
      >
        <section>
          <KitErr :msg="err" />
          <p class="mb-3 text-sm rounded-xl bg-white p-3">
            <b v-if="queue.free">{{ queue.free }} meja kosong sekarang.</b>
            <template v-else>
              Semua meja terpakai. Perkiraan meja berikutnya kosong <b>{{ queue.next_free ? jam(queue.next_free * 1000) : '-' }}</b>{{ queue.ends.length > 1 ? `, lalu ${queue.ends.slice(1, 4).map(x => jam(x * 1000)).join(', ')}` : '' }}.
            </template>
          </p>
          <KitEmpty v-if="!waiting.length">
            Tidak ada tamu yang antre.
          </KitEmpty>
          <ol class="space-y-2">
            <li
              v-for="(r, i) in waiting"
              :key="r.id"
              class="rounded-2xl p-3 flex flex-wrap items-center gap-3"
              :class="r.status === 'dipanggil' ? 'bg-gold' : 'bg-white'"
            >
              <span class="size-10 rounded-full bg-felt text-tile grid place-items-center font-display text-xl font-extrabold">{{ i + 1 }}</span>
              <div class="flex-1 min-w-40">
                <p class="font-bold">
                  {{ r.name }}, {{ r.pax }} orang
                </p>
                <p class="text-sm text-ink/70">
                  {{ r.type_name || 'Meja apa saja' }}, antre {{ waitMin(r) }} menit{{ guess(r) }}{{ r.status === 'dipanggil' ? ', sudah dipanggil' : '' }}
                </p>
              </div>
              <div class="flex flex-wrap gap-2">
                <a
                  v-if="r.phone"
                  class="btn btn-soft py-1.5"
                  target="_blank"
                  rel="noreferrer"
                  :href="`https://wa.me/${wa(r.phone)}?text=${encodeURIComponent(`Halo ${r.name}, meja mahjong untuk ${r.pax} orang sudah siap. Silakan ke kasir.`)}`"
                >
                  <UIcon
                    name="i-lucide-message-circle"
                    class="size-[15px]"
                  /> Panggil lewat WA
                </a>
                <button
                  v-if="r.status === 'menunggu'"
                  type="button"
                  class="btn btn-soft py-1.5"
                  @click="queueStatus(r, 'dipanggil')"
                >
                  Tandai dipanggil
                </button>
                <select
                  v-if="free.length"
                  aria-label="Dudukkan di meja"
                  class="field !w-auto !py-1.5"
                  @change="seat(r, $event)"
                >
                  <option value="">
                    Dudukkan di...
                  </option>
                  <option
                    v-for="t in free.filter(x => !r.type_id || x.type_id === r.type_id)"
                    :key="t.id"
                    :value="t.id"
                  >
                    {{ t.name }}
                  </option>
                </select>
                <button
                  type="button"
                  class="btn btn-soft py-1.5"
                  @click="queueStatus(r, 'batal')"
                >
                  Batal
                </button>
              </div>
            </li>
          </ol>
          <details
            v-if="finished.length"
            class="mt-4"
          >
            <summary class="text-sm font-semibold cursor-pointer">
              Selesai hari ini ({{ finished.length }})
            </summary>
            <ul class="text-sm mt-2">
              <li
                v-for="r in finished"
                :key="r.id"
                class="py-1"
              >
                {{ r.name }}, {{ r.pax }} orang: {{ r.status === 'duduk' ? `duduk di ${r.table_name || 'meja'}` : 'batal' }}
              </li>
            </ul>
          </details>
        </section>
        <aside class="bg-white rounded-2xl p-5 space-y-4">
          <h2 class="text-lg font-bold">
            Tambah ke antrian
          </h2>
          <KitField label="Nama">
            <input
              v-model="f.name"
              class="field"
            >
          </KitField>
          <KitField label="Nomor WhatsApp (opsional)">
            <input
              v-model="f.phone"
              class="field num"
              inputmode="tel"
            >
          </KitField>
          <div class="grid grid-cols-2 gap-2">
            <KitField label="Orang">
              <input
                v-model.number="f.pax"
                class="field num"
                inputmode="numeric"
              >
            </KitField>
            <KitField label="Jenis meja">
              <select
                v-model="f.type_id"
                class="field"
              >
                <option value="">
                  Apa saja
                </option>
                <option
                  v-for="x in types"
                  :key="x.id"
                  :value="x.id"
                >
                  {{ x.name }}
                </option>
              </select>
            </KitField>
          </div>
          <button
            type="button"
            class="btn btn-main w-full"
            :disabled="f.name.length < 2"
            @click="addQueue"
          >
            Masukkan antrian
          </button>
        </aside>
      </div>
      <section>
        <h2 class="font-bold text-lg mb-2">
          Jadwal meja hari ini
        </h2>
        <PosTimeline
          :day="day"
          :cutoff="cutoff"
          :tables="tables"
          :slots="slots"
          :now="now"
          @pick="pickSlot"
          @create="createAt"
        />
        <p class="text-xs mt-3 text-ink/70">
          Kotak putus-putus adalah perkiraan giliran tamu, dengan anggapan main {{ QUEUE_HOURS }} jam. Meja jam terbuka tidak ikut dihitung karena selesainya tidak diketahui.
        </p>
      </section>
    </div>

    <KitModal
      v-if="opened && !edit && !dp && !arriving"
      title="Reservasi"
      @close="openId = 0"
    >
      <KitErr :msg="err" />
      <PosReservationCard
        class="!p-0"
        :r="opened"
        :money="money"
        :remind="reminder(opened)"
        @dp="openDp(opened, $event)"
        @edit="openEdit(opened)"
        @status="resStatus(opened, $event)"
        @arrive="openArrive(opened)"
      />
    </KitModal>

    <KitModal
      v-if="arriving"
      :title="`${arriving.name} datang`"
      @close="arriving = null"
    >
      <KitErr :msg="err" />
      <div class="space-y-3">
        <KitField label="Meja">
          <select
            v-model="arriveTable"
            class="field"
          >
            <option value="">
              Pilih meja kosong
            </option>
            <option
              v-for="t in free"
              :key="t.id"
              :value="t.id"
            >
              {{ t.name }}, {{ t.type_name }}
            </option>
          </select>
        </KitField>
        <p class="text-sm">
          Waktu dihitung mulai sekarang dengan jam terbuka.{{ arriving.dp_status === 'dibayar' ? ` DP ${rupiah(arriving.dp_amount)} otomatis dipotong saat bayar.` : '' }} Kalau tamu mau jam tetap atau paket, tekan Mulai di halaman Meja.
        </p>
        <button
          type="button"
          class="btn btn-main w-full"
          :disabled="!arriveTable"
          @click="startReserved"
        >
          Mulai meja
        </button>
      </div>
    </KitModal>

    <KitModal
      v-if="edit"
      :title="edit.id ? 'Ubah reservasi' : 'Reservasi baru'"
      @close="edit = null"
    >
      <KitErr :msg="err" />
      <div class="space-y-3">
        <button
          type="button"
          class="btn btn-soft w-full"
          @click="pick = true"
        >
          <UIcon
            name="i-lucide-user-plus"
            class="size-4"
          /> {{ edit.member_id ? 'Ganti member' : 'Ambil dari data member' }}
        </button>
        <KitField label="Nama pemesan">
          <input
            v-model="edit.name"
            class="field"
          >
        </KitField>
        <KitField label="Nomor WhatsApp">
          <input
            v-model="edit.phone"
            class="field num"
            inputmode="tel"
          >
        </KitField>
        <div class="grid grid-cols-2 gap-2">
          <KitField label="Tanggal">
            <input
              v-model="edit.date"
              type="date"
              class="field"
            >
          </KitField>
          <KitField label="Jam">
            <input
              v-model="edit.time"
              type="time"
              class="field"
            >
          </KitField>
          <KitField label="Lama main">
            <select
              v-model.number="edit.duration_min"
              class="field"
            >
              <option
                v-for="h in HOURS"
                :key="h"
                :value="h * 60"
              >
                {{ String(h).replace('.', ',') }} jam
              </option>
              <option
                v-if="!HOURS.includes(edit.duration_min / 60)"
                :value="edit.duration_min"
              >
                {{ durasi(edit.duration_min) }}
              </option>
            </select>
          </KitField>
          <KitField label="Jumlah orang">
            <input
              v-model.number="edit.pax"
              class="field num"
              inputmode="numeric"
            >
          </KitField>
        </div>
        <KitField label="Meja">
          <select
            v-model="edit.table_id"
            class="field"
          >
            <option value="">
              Tentukan nanti
            </option>
            <option
              v-for="t in tables"
              :key="t.id"
              :value="t.id"
            >
              {{ t.name }}, {{ t.type_name }}
            </option>
          </select>
        </KitField>
        <KitField label="Catatan">
          <input
            v-model="edit.note"
            class="field"
          >
        </KitField>
        <button
          type="button"
          class="btn btn-main w-full"
          :disabled="edit.name.length < 2"
          @click="saveRes"
        >
          Simpan reservasi
        </button>
      </div>
    </KitModal>

    <KitModal
      v-if="dp"
      :title="dp.mode === 'bayar' ? `DP ${dp.r.name}` : `DP ${dp.r.name}, ${rupiah(dp.r.dp_amount)}`"
      @close="dp = null"
    >
      <KitErr :msg="err" />
      <div
        v-if="dp.mode === 'bayar'"
        class="space-y-3"
      >
        <KitField label="Nominal DP">
          <KitMoney
            :model-value="dp.amount"
            label="Nominal DP"
            @update:model-value="(v: number | '') => { if (dp) dp.amount = v === '' ? 0 : v }"
          />
        </KitField>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="[k, l] in ([['tunai', 'Tunai'], ['qris', 'QRIS'], ['transfer', 'Transfer']] as const)"
            :key="k"
            type="button"
            class="btn"
            :class="dp.method === k ? 'btn-main' : 'btn-soft'"
            @click="dp.method = k"
          >
            {{ l }}
          </button>
        </div>
        <p class="text-xs">
          DP dicatat sebagai titipan tamu, bukan omzet, sampai dipakai bayar atau hangus.
        </p>
        <button
          type="button"
          class="btn btn-main w-full"
          @click="payDp"
        >
          Catat DP
        </button>
      </div>
      <div
        v-else
        class="space-y-3"
      >
        <p class="text-sm">
          Tamu tidak datang: DP hangus dan masuk pendapatan lain-lain. Batal dengan alasan wajar: kembalikan DP.
        </p>
        <button
          type="button"
          class="btn btn-red w-full"
          @click="endDp('hangus')"
        >
          DP hangus
        </button>
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            class="btn btn-soft"
            @click="endDp('kembalikan', 'tunai')"
          >
            Kembalikan tunai
          </button>
          <button
            type="button"
            class="btn btn-soft"
            @click="endDp('kembalikan', 'bank')"
          >
            Kembalikan transfer
          </button>
        </div>
      </div>
    </KitModal>
    <MemberPicker
      v-if="pick"
      @close="pick = false"
      @pick="takeMember"
    />
  </div>
</template>
