<script setup lang="ts">
import type { PickedMember } from '~/components/MemberPicker.vue'
import { durasi, jam, parseServerTime, rupiah } from '~/utils/format'
import { ORDER_TYPE, orderPlace } from '~/utils/vendor'

definePageMeta({ layout: 'pos', middleware: 'staff' })

type Mode = 'terbuka' | 'jam' | 'paket'
interface Reservation { id: number, table_id: number | null, name: string, start_at: string, pax: number, dp_amount: number, dp_status: string }
interface Call { id: number, table_id: number, kind: string, occurred_at: string }
interface Table {
  id: number
  name: string
  code: string
  type_id: number
  type_name: string
  pos_x: number | null
  pos_y: number | null
  session_id: number | null
  started_at: string | null
  label: string | null
  mode: Mode | null
  planned_min: number | null
  started_by: number | null
  bill_id: number | null
  self_amount: number | null
  other_amount: number | null
  partner_amount: number | null
  guest_name: string | null
  member: string | null
  charge: { amount: number, hh_amount?: number } | null
  alarm: boolean
  game: { id: number, players: string, seated: number, hands: number } | null
  calls: Call[]
  pending: number
  reservation: Reservation | null
}
interface Board {
  day_closed: boolean
  tables: Table[]
  /** Pesanan tanpa meja yang belum dibayar. */
  orders: { id: number, label: string | null, total: number, order_no: number | null, order_type: string | null, opened_at: string, items: number, waiting: number, unsent: number }[]
  unpaid: { id: number, label: string | null, total: number, table_name: string | null }[]
  types: { id: number, name: string, rate_weekday: number, rate_weekend: number }[]
  queue: number
  shift: object | null
  packages: { id: number, name: string, minutes: number, price_weekday: number, price_weekend: number, type_ids: number[] }[]
  settings: { min_rent_min: number, block: number }
  calls: Call[]
  unassigned_reservations: Reservation[]
}

const MODE: Record<Mode, string> = { terbuka: 'Jam terbuka', jam: 'Jam tetap', paket: 'Paket' }

const { post } = useApi()
const { staffStatus } = useSession()
const { data, reload } = usePoll<Board>('/pos/tables', 5000)
const t = useNow(1000)
const err = ref('')
const moving = ref<Table | null>(null)
const starting = ref<Table | null>(null)
const extending = ref<Table | null>(null)
/** Meja yang QR-nya sedang ditampilkan, supaya tamu bisa scan dari layar kasir. */
const showQr = ref<Table | null>(null)
const type = ref(0)
const view = ref<'grid' | 'denah'>('grid')

async function act(fn: () => Promise<unknown>): Promise<void> {
  err.value = ''
  try {
    await fn()
  }
  catch (e) {
    err.value = (e as Error).message
  }
}

onMounted(() => {
  try {
    view.value = localStorage.getItem('hh_meja_view') === 'denah' ? 'denah' : 'grid'
  }
  catch { /* penyimpanan browser tidak tersedia */ }
})
watch(view, (v) => {
  try {
    localStorage.setItem('hh_meja_view', v)
  }
  catch { /* abaikan */ }
})

function beep(): void {
  try {
    const a = new AudioContext()
    const o = a.createOscillator()
    const g = a.createGain()
    o.connect(g)
    g.connect(a.destination)
    o.frequency.value = 880
    g.gain.value = 0.08
    o.start()
    o.stop(a.currentTime + 0.25)
  }
  catch { /* browser tanpa audio */ }
}
// Panggilan tamu dibunyikan bel oleh layout kasir; di sini hanya alarm jam meja.
const nAlarm = computed(() => (data.value ? data.value.tables.filter(m => m.alarm).length : 0))
watch(nAlarm, (n, prev) => {
  if (n > (prev ?? 0)) {
    beep()
  }
})

const tables = computed(() => (data.value?.tables ?? []).filter(m => !type.value || m.type_id === type.value))
const running = computed(() => (data.value?.tables ?? []).filter(x => x.session_id).length)
const tableName = (id: number): string | undefined => data.value?.tables.find(x => x.id === id)?.name
const typeTabs = computed(() => [[0, 'Semua'] as const, ...(data.value?.types ?? []).map(x => [x.id, x.name] as const)])

function openBill(m: Table): void {
  if (m.bill_id) {
    void navigateTo(`/pos/tagihan/${m.bill_id}`)
  }
}
const doneCall = (c: Call) => act(async () => {
  await post(`/pos/calls/${c.id}/done`)
  await reload()
})
const moveHere = (m: Table) => act(async () => {
  await post(`/pos/tables/${moving.value!.id}/move`, { to: m.id })
  moving.value = null
  await reload()
})

// Denah: posisi meja diatur pemilik di Pengaturan. Kalau belum diatur, disusun otomatis.
const placed = computed(() => tables.value.some(x => x.pos_x || x.pos_y))
const denahRows = computed(() => (placed.value ? Math.max(...tables.value.map(x => x.pos_y || 0)) + 1 : Math.ceil(tables.value.length / 4)))
function denahPos(m: Table, i: number): Record<string, string> {
  return placed.value
    ? { left: `${(m.pos_x || 0) * 25}%`, top: `${(m.pos_y || 0) * 170}px` }
    : { left: `${(i % 4) * 25}%`, top: `${Math.floor(i / 4) * 170}px` }
}

// Mulai meja
const pick = ref(false)
const form = reactive({ mode: 'terbuka' as Mode, minutes: 120, package_id: 0, guest_name: '', member: null as PickedMember | null })
const startType = computed(() => data.value?.types.find(x => x.id === starting.value?.type_id))
const startPkgs = computed(() => (data.value?.packages ?? []).filter(p => !p.type_ids.length || p.type_ids.includes(starting.value?.type_id ?? 0)))
const weekend = computed(() => [0, 6].includes(new Date(t.value + 7 * 3600e3).getUTCDay()))
const startRate = computed(() => (weekend.value ? startType.value?.rate_weekend : startType.value?.rate_weekday))
const soonResv = (m: Table): Reservation | null => (m.reservation && parseServerTime(m.reservation.start_at) - t.value < 3600e3 ? m.reservation : null)
function openStart(m: Table): void {
  const resv = soonResv(m)
  Object.assign(form, { mode: 'terbuka', minutes: 120, package_id: startPkgs.value[0]?.id ?? 0, guest_name: resv?.name ?? '', member: null })
  starting.value = m
  form.package_id = startPkgs.value[0]?.id ?? 0
}
const start = () => act(async () => {
  const m = starting.value!
  const r = await post<{ bill_id: number }>(`/pos/tables/${m.id}/start`, {
    mode: form.mode,
    minutes: form.mode === 'jam' ? form.minutes : undefined,
    package_id: form.mode === 'paket' ? form.package_id : undefined,
    guest_name: form.guest_name || undefined,
    label: form.guest_name || undefined,
    member_id: form.member?.id,
    reservation_id: soonResv(m)?.id,
  })
  await navigateTo(`/pos/tagihan/${r.bill_id}`)
})

const extend = (n: number) => act(async () => {
  await post(`/pos/sessions/${extending.value!.session_id}/extend`, { minutes: n })
  extending.value = null
  await reload()
})

// Tampilan kartu meja yang sedang jalan.
function card(m: Table) {
  const started = parseServerTime(m.started_at)
  const elapsed = (t.value - started) / 60000
  const timed = m.mode !== 'terbuka'
  const left = timed ? (m.planned_min ?? 0) - elapsed : 0
  const tone = timed && left < 0
    ? 'bg-cinnabar text-white shadow-[0_5px_0_var(--color-cinnabar-deep)]'
    : m.alarm ? 'bg-gold text-ink shadow-[0_5px_0_var(--color-gold-deep)]' : 'bg-table text-tile shadow-[0_5px_0_var(--color-jade-deep)]'
  return {
    tone,
    timed,
    big: timed ? (left < 0 ? `+${durasi(-left)}` : durasi(left)) : durasi(elapsed),
    small: timed ? (left < 0 ? 'lewat waktu' : `sisa, selesai ${jam(started + (m.planned_min ?? 0) * 60000)}`) : `sejak ${jam(started)}`,
    total: (m.charge?.amount ?? 0) + Number(m.self_amount ?? 0) + Number(m.other_amount ?? 0) + Number(m.partner_amount ?? 0),
  }
}
</script>

<template>
  <div v-if="data">
    <KitTitle :sub="`${running} dari ${data.tables.length} meja jalan${data.queue ? `, ${data.queue} tamu antre` : ''}.`">
      Meja &amp; kasir
      <template #right>
        <NuxtLink
          to="/pos/reservasi?tab=antrian"
          class="btn btn-soft"
        >
          <UIcon
            name="i-lucide-users"
            class="size-4"
          /> Antrian {{ data.queue ? `(${data.queue})` : '' }}
        </NuxtLink>
        <NuxtLink
          v-if="!featureList(staffStatus?.features_off).includes('menu')"
          to="/pos/tagihan/baru"
          class="btn btn-main"
        >
          <UIcon
            name="i-lucide-receipt"
            class="size-4"
          /> Pesanan tanpa meja
        </NuxtLink>
      </template>
    </KitTitle>
    <p
      v-if="data.day_closed"
      class="mb-4 rounded-xl bg-gold p-3 font-semibold"
    >
      Hari usaha ini sudah ditutup. Pembayaran baru ditolak sampai pemilik membuka kembali di menu Tutup kasir.
    </p>
    <p
      v-if="!data.shift"
      class="mb-4 rounded-xl bg-tile-dim p-3 text-sm"
    >
      Shift kamu belum dibuka. <NuxtLink
        to="/pos/tutup"
        class="underline font-semibold"
      >
        Buka shift
      </NuxtLink> supaya uang laci tercatat per kasir.
    </p>
    <KitErr :msg="err" />

    <section
      v-if="data.calls.length"
      class="mb-4 rounded-2xl bg-red-dot text-white p-3 flex flex-wrap gap-2 items-center"
      aria-live="polite"
    >
      <UIcon
        name="i-lucide-bell"
        class="size-[18px] motion-safe:animate-bounce"
      />
      <span
        v-for="c in data.calls"
        :key="c.id"
        class="inline-flex items-center gap-2 rounded-full bg-white/15 pl-3 pr-1 py-1 text-sm font-semibold"
      >
        {{ tableName(c.table_id) }}: {{ c.kind === 'tagihan' ? 'minta tagihan' : 'panggil staf' }}, {{ Math.max(0, Math.round((t - parseServerTime(c.occurred_at)) / 60000)) }} menit
        <button
          type="button"
          class="rounded-full bg-white text-red-dot px-2.5 py-0.5 text-xs font-bold"
          @click="doneCall(c)"
        >Selesai</button>
      </span>
    </section>

    <div class="flex flex-wrap items-center gap-2 mb-4">
      <div class="flex gap-1 rounded-xl bg-white p-1">
        <button
          v-for="[k, l] in typeTabs"
          :key="k"
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm font-semibold"
          :class="type === k ? 'bg-felt text-tile' : ''"
          @click="type = k"
        >
          {{ l }}
        </button>
      </div>
      <span class="flex-1" />
      <div
        class="flex gap-1 rounded-xl bg-white p-1"
        role="group"
        aria-label="Tampilan"
      >
        <button
          type="button"
          :aria-pressed="view === 'grid'"
          class="rounded-lg px-3 py-1.5 text-sm font-semibold flex items-center gap-1.5"
          :class="view === 'grid' ? 'bg-felt text-tile' : ''"
          @click="view = 'grid'"
        >
          <UIcon
            name="i-lucide-layout-grid"
            class="size-[15px]"
          /> Kartu
        </button>
        <button
          type="button"
          :aria-pressed="view === 'denah'"
          class="rounded-lg px-3 py-1.5 text-sm font-semibold flex items-center gap-1.5"
          :class="view === 'denah' ? 'bg-felt text-tile' : ''"
          @click="view = 'denah'"
        >
          <UIcon
            name="i-lucide-map"
            class="size-[15px]"
          /> Denah
        </button>
      </div>
    </div>
    <p
      v-if="moving"
      class="mb-3 rounded-xl bg-felt text-tile p-3 font-semibold flex justify-between"
    >
      Pilih meja kosong untuk memindahkan {{ moving.name }}.
      <button
        type="button"
        class="btn btn-xs btn-danger"
        @click="moving = null"
      >
        Batal
      </button>
    </p>

    <div
      :class="view === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4' : 'rounded-3xl bg-felt-deep/5 border-2 border-dashed border-line p-3 overflow-x-auto'"
    >
      <div
        :class="view === 'denah' ? 'relative min-w-[720px]' : 'contents'"
        :style="view === 'denah' ? { height: `${denahRows * 170}px` } : undefined"
      >
        <div
          v-for="(m, i) in tables"
          :key="m.id"
          :class="view === 'denah' ? 'absolute w-1/4 p-1.5' : 'contents'"
          :style="view === 'denah' ? denahPos(m, i) : undefined"
        >
          <!-- Meja jalan -->
          <div
            v-if="m.session_id"
            class="rounded-2xl p-3 sm:p-4 flex flex-col"
            :class="[card(m).tone, view === 'denah' ? 'min-h-36' : 'min-h-52']"
          >
            <button
              type="button"
              class="text-left flex-1"
              @click="openBill(m)"
            >
              <div class="flex justify-between items-start gap-2">
                <div>
                  <h2 class="text-2xl font-extrabold leading-none">
                    {{ m.name }}
                  </h2>
                  <p class="text-xs opacity-80 mt-1">
                    {{ m.type_name }} · {{ MODE[m.mode ?? 'terbuka'] }}{{ m.mode === 'jam' ? ` ${durasi(m.planned_min ?? 0)}` : '' }}{{ m.started_by === null ? ' · dimulai pemain' : '' }}
                  </p>
                </div>
                <div class="flex gap-1">
                  <span
                    v-if="m.calls.length"
                    class="rounded-full bg-white text-red-dot p-1"
                    title="Ada panggilan"
                  ><UIcon
                    name="i-lucide-hand"
                    class="size-3.5 block"
                  /></span>
                  <span
                    v-if="m.pending > 0"
                    class="rounded-full bg-white text-ink px-1.5 text-xs font-bold flex items-center gap-0.5"
                    title="Pesanan dari HP"
                  ><UIcon
                    name="i-lucide-chef-hat"
                    class="size-3"
                  />{{ m.pending }}</span>
                </div>
              </div>
              <p class="font-display text-4xl font-extrabold num mt-2 leading-none">
                {{ card(m).big }}
              </p>
              <p class="text-xs opacity-85">
                {{ card(m).small }}
              </p>
              <template v-if="view === 'grid'">
                <p
                  v-if="m.game"
                  class="text-sm mt-2 flex items-center gap-1.5"
                >
                  <UIcon
                    name="i-lucide-users"
                    class="size-3.5 shrink-0"
                  /> <span class="truncate">{{ m.game.players || `${m.game.seated} pemain` }}</span>
                </p>
                <p
                  v-else
                  class="text-sm mt-2 opacity-80"
                >
                  {{ m.member || m.guest_name || m.label || 'Belum ada pemain tercatat' }}
                </p>
                <p
                  v-if="m.game"
                  class="text-xs opacity-80"
                >
                  {{ m.game.hands }} hand dicatat
                </p>
              </template>
              <p class="num font-bold mt-2">
                {{ rupiah(card(m).total) }}<span
                  v-if="m.charge?.hh_amount"
                  class="ml-1.5 text-xs font-semibold opacity-80"
                >happy hour</span>
              </p>
            </button>
            <div
              v-if="view === 'grid'"
              class="flex gap-3 mt-2 text-xs font-semibold"
            >
              <button
                v-if="card(m).timed"
                type="button"
                class="btn btn-xs btn-line"
                @click="extending = m"
              >
                Tambah waktu
              </button>
              <button
                type="button"
                class="btn btn-xs btn-line"
                @click="moving = m"
              >
                Pindah meja
              </button>
              <button
                type="button"
                class="btn btn-xs btn-line"
                :aria-label="`QR ${m.name}`"
                @click="showQr = m"
              >
                <UIcon
                  name="i-lucide-qr-code"
                  class="size-3.5"
                /> QR
              </button>
            </div>
          </div>

          <!-- Meja kosong -->
          <div
            v-else
            class="tile p-3 sm:p-4 flex flex-col"
            :class="view === 'denah' ? 'min-h-36' : 'min-h-52'"
          >
            <div class="flex flex-wrap justify-between items-start gap-x-2 gap-y-1">
              <h2 class="text-2xl font-extrabold leading-none whitespace-nowrap">
                {{ m.name }}
              </h2>
              <span class="flex items-center gap-1.5">
                <KitPill>{{ m.type_name }}</KitPill>
                <button
                  type="button"
                  class="btn btn-xs btn-line px-2"
                  :aria-label="`Tampilkan QR ${m.name}`"
                  title="Tampilkan QR"
                  @click="showQr = m"
                >
                  <UIcon
                    name="i-lucide-qr-code"
                    class="size-4"
                  />
                </button>
              </span>
            </div>
            <p class="text-sm flex-1 mt-2">
              Kosong
            </p>
            <p
              v-if="m.reservation"
              class="text-xs rounded-lg bg-gold px-2 py-1 mb-2 flex gap-1 items-center"
            >
              <UIcon
                name="i-lucide-calendar-clock"
                class="size-3.5"
              /> {{ m.reservation.name }}, jam {{ jam(m.reservation.start_at) }}
            </p>
            <button
              v-if="moving"
              type="button"
              class="btn btn-gold w-full px-2"
              @click="moveHere(m)"
            >
              <UIcon
                name="i-lucide-move-right"
                class="size-4"
              /> Pindah ke sini
            </button>
            <button
              v-else
              type="button"
              class="btn btn-main w-full px-2"
              @click="openStart(m)"
            >
              <UIcon
                name="i-lucide-plus"
                class="size-4"
              /> {{ soonResv(m) ? `Mulai ${soonResv(m)!.name}` : 'Mulai meja' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <section
      v-if="data.orders.length"
      class="mt-8"
    >
      <h2 class="mb-2 text-xl font-bold">
        Pesanan tanpa meja
      </h2>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <NuxtLink
          v-for="o in data.orders"
          :key="o.id"
          :to="`/pos/tagihan/${o.id}`"
          class="flex items-center gap-3 rounded-2xl border-2 bg-white p-4"
          :class="o.unsent ? 'border-red-dot' : 'border-transparent'"
        >
          <span class="min-w-0 flex-1">
            <b class="block truncate text-lg leading-tight">{{ orderPlace({ order_no: o.order_no, place: o.label }) }}</b>
            <span class="block text-sm text-ink/70">{{ [ORDER_TYPE[o.order_type ?? ''], `${o.items} item`, `jam ${jam(o.opened_at)}`].filter(Boolean).join(', ') }}</span>
            <span
              class="block text-sm font-semibold"
              :class="o.unsent ? 'text-red-dot' : o.waiting ? 'text-ink' : 'text-bamboo'"
            >{{ o.unsent ? 'WA ke tetangga belum dikirim' : !o.items ? 'Belum ada pesanan' : o.waiting ? `${o.waiting} belum diantar` : 'Semua sudah diantar' }}</span>
          </span>
          <b class="num shrink-0 text-lg">{{ rupiah(o.total) }}</b>
        </NuxtLink>
      </div>
    </section>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-8">
      <section v-if="data.unassigned_reservations.length">
        <h2 class="text-xl font-bold mb-2">
          Reservasi belum dapat meja
        </h2>
        <ul class="bg-white rounded-2xl divide-y divide-pos">
          <li
            v-for="r in data.unassigned_reservations"
            :key="r.id"
            class="p-3 flex justify-between"
          >
            <span>{{ r.name }}, {{ r.pax }} orang{{ r.dp_status === 'dibayar' ? `, DP ${rupiah(r.dp_amount)}` : '' }}</span><span class="num">{{ jam(r.start_at) }}</span>
          </li>
        </ul>
      </section>
      <section v-if="data.unpaid.length">
        <h2 class="text-xl font-bold mb-2">
          Belum dibayar
        </h2>
        <ul class="bg-white rounded-2xl divide-y divide-pos">
          <li
            v-for="b in data.unpaid"
            :key="b.id"
          >
            <NuxtLink
              :to="`/pos/tagihan/${b.id}`"
              class="w-full flex justify-between p-3.5 font-semibold"
            >
              <span>{{ b.table_name || b.label || 'Pesanan' }}</span><span class="num">{{ rupiah(b.total) }}</span>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </div>

    <KitModal
      v-if="starting"
      :title="`Mulai ${starting.name}`"
      @close="starting = null"
    >
      <KitErr :msg="err" />
      <p class="text-sm mb-3">
        {{ startType?.name }}, tarif {{ rupiah(startRate) }} per jam hari ini. Minimal {{ durasi(data.settings.min_rent_min) }}, {{ data.settings.block > 1 ? `sesudahnya dibulatkan per ${data.settings.block} menit` : 'sesudahnya dihitung per menit' }}. Happy hour dan hari libur dihitung otomatis.
      </p>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="[k, l, s] in ([['terbuka', 'Jam terbuka', 'Bayar sesuai lama main'], ['jam', 'Jam tetap', 'Pilih durasi, ada alarm'], ['paket', 'Paket', `${startPkgs.length} paket`]] as const)"
          :key="k"
          type="button"
          :disabled="k === 'paket' && !startPkgs.length"
          class="rounded-xl p-3 text-left border-2 disabled:opacity-40"
          :class="form.mode === k ? 'border-felt bg-felt text-tile' : 'border-pos'"
          @click="form.mode = k"
        >
          <b class="block text-sm">{{ l }}</b><span class="text-xs opacity-80">{{ s }}</span>
        </button>
      </div>
      <div
        v-if="form.mode === 'jam'"
        class="flex flex-wrap gap-2 mt-3"
      >
        <button
          v-for="n in [60, 90, 120, 180, 240, 300]"
          :key="n"
          type="button"
          class="btn py-1.5"
          :class="form.minutes === n ? 'btn-main' : 'btn-soft'"
          @click="form.minutes = n"
        >
          {{ durasi(n) }}
        </button>
      </div>
      <div
        v-if="form.mode === 'paket'"
        class="space-y-2 mt-3"
      >
        <button
          v-for="p in startPkgs"
          :key="p.id"
          type="button"
          class="flex w-full justify-between gap-3 rounded-xl border-2 p-3 text-left"
          :class="form.package_id === p.id ? 'border-felt bg-tile-dim' : 'border-pos'"
          @click="form.package_id = p.id"
        >
          <span class="min-w-0">
            <span class="block font-semibold">{{ p.name }}</span>
            <span
              v-if="p.minutes < 60"
              class="block text-xs text-ink/70"
            >Tambahan tarif meja {{ 60 - p.minutes }} menit agar genap 1 jam.</span>
          </span>
          <span class="num shrink-0">{{ rupiah(weekend ? p.price_weekend : p.price_weekday) }}</span>
        </button>
      </div>
      <div class="mt-4 space-y-3">
        <KitField label="Nama tamu (opsional)">
          <input
            v-model="form.guest_name"
            class="field w-full"
            placeholder="Misalnya Pak Budi"
          >
        </KitField>
        <div
          v-if="form.member"
          class="rounded-xl bg-tile-dim p-3"
        >
          <KitMemberLine :m="form.member">
            <template #right>
              <button
                type="button"
                aria-label="Lepas member"
                @click="form.member = null"
              >
                <UIcon
                  name="i-lucide-x"
                  class="size-4"
                />
              </button>
            </template>
          </KitMemberLine>
        </div>
        <button
          v-else
          type="button"
          class="btn btn-soft w-full"
          @click="pick = true"
        >
          Pilih member pembayar (opsional)
        </button>
        <p
          v-if="soonResv(starting)"
          class="text-sm rounded-lg bg-gold px-3 py-2"
        >
          Untuk reservasi {{ soonResv(starting)!.name }}{{ soonResv(starting)!.dp_status === 'dibayar' ? `, DP ${rupiah(soonResv(starting)!.dp_amount)} bisa dipakai saat bayar` : '' }}.
        </p>
        <button
          type="button"
          class="btn btn-main w-full py-3 text-lg"
          @click="start"
        >
          Mulai meja
        </button>
      </div>
      <MemberPicker
        v-if="pick"
        @close="pick = false"
        @pick="(x) => { form.member = x; pick = false }"
      />
    </KitModal>

    <KitModal
      v-if="extending"
      :title="`Tambah waktu ${extending.name}`"
      @close="extending = null"
    >
      <KitErr :msg="err" />
      <p class="text-sm mb-3">
        Waktu ditambah dari jam selesai yang direncanakan, dengan tarif jam saat itu.
      </p>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="n in [30, 60, 90, 120, 180, 240]"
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
      v-if="showQr"
      :title="`QR ${showQr.name}`"
      @close="showQr = null"
    >
      <p class="mb-3 text-sm">
        Tamu bisa langsung scan dari layar ini untuk masuk ke meja {{ showQr.name }}.
      </p>
      <TableQr
        :table="showQr.name"
        :code="showQr.code"
      />
    </KitModal>
  </div>
  <KitSkel
    v-else
    kind="page"
  />
</template>
