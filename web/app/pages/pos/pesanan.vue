<script setup lang="ts">
import { jam, parseServerTime } from '~/utils/format'
import { ORDER_TYPE, orderMessage, orderPlace, waLink, waNumber } from '~/utils/vendor'

definePageMeta({ layout: 'pos', middleware: 'staff' })

type Status = 'menunggu' | 'baru' | 'proses' | 'siap' | 'diantar' | 'ditolak'
interface Row {
  id: number
  bill_id: number
  name: string
  qty: number
  note: string | null
  options: string | null
  status: Status
  station: string
  source: string
  added_at: string
  place: string | null
  price: number
  partner_id: number | null
  partner_name: string | null
  partner_phone: string | null
  sent_at: string | null
  order_no: number | null
  order_type: string | null
  session_id: number | null
  bill_status: string
}
interface Ticket {
  key: string
  place: string
  type: string | null
  paid: boolean
  /** Pesanan tetangga sudah dikabari lewat WA. */
  sent: boolean
  status: Status
  station: string
  at: number
  items: Row[]
  partner: string | null
  partnerId: number | null
  phone: string | null
}

const STATIONS = [['', 'Semua', 'i-lucide-chef-hat'], ['bar', 'Bar', 'i-lucide-cup-soda'], ['dapur', 'Dapur', 'i-lucide-chef-hat'], ['tetangga', 'Tetangga', 'i-lucide-soup'], ['tanpa', 'Tanpa meja', 'i-lucide-shopping-bag']] as const
const NEXT: Partial<Record<Status, [Status, string]>> = { baru: ['proses', 'Mulai buat'], proses: ['siap', 'Siap'], siap: ['diantar', 'Sudah diantar'] }
/** Tetangga yang memasak, jadi langkahnya lebih pendek: dikabari, diproses, lalu diantar. */
const NEXT_VENDOR: Partial<Record<Status, [Status, string]>> = { baru: ['proses', 'Diproses'], proses: ['diantar', 'Sudah diantar'], siap: ['diantar', 'Sudah diantar'] }
const next = (k: Ticket) => (k.station !== 'tetangga' ? NEXT[k.status] : k.status === 'baru' && !k.sent ? undefined : NEXT_VENDOR[k.status])
const LABEL: Record<Status, string> = { menunggu: 'Menunggu', baru: 'Baru', proses: 'Dibuat', siap: 'Siap', diantar: 'Diantar', ditolak: 'Ditolak' }

const route = useRoute()
const router = useRouter()
const { post } = useApi()
const { name: venue } = useVenue()
const screen = computed(() => (typeof route.query.layar === 'string' ? route.query.layar : ''))
const station = ref(screen.value === 'dapur' || screen.value === 'bar' ? screen.value : '')
const scope = ref<'aktif' | 'selesai'>('aktif')
/** Layar atau rekap harian tetangga. */
const recap = computed(() => route.query.bagian === 'rekap')
const setPart = (r: boolean) => router.replace({ query: r ? { bagian: 'rekap' } : {} })
const remove = ref<Ticket | null>(null)
const { data, reload } = usePoll<{ rows: Row[], late_min: number }>(() => `/pos/orders?scope=${scope.value}${station.value && station.value !== 'tanpa' ? `&station=${station.value}` : ''}`, 4000)
const now = useNow(15000)
const err = ref('')

/** Kelompokkan per tagihan, status, dan stasiun, supaya satu tiket = satu meja. */
function tickets(rows: Row[]): Ticket[] {
  const map = new Map<string, Ticket>()
  for (const r of rows) {
    const k = `${r.bill_id}-${r.status}-${r.station}-${r.partner_id ?? 0}-${r.partner_id && r.sent_at ? 1 : 0}`
    const at = parseServerTime(r.added_at)
    let t = map.get(k)
    if (!t) {
      t = { key: k, place: orderPlace(r), type: r.order_type, paid: r.bill_status === 'paid', sent: !!r.sent_at, status: r.status, station: r.station, at, items: [], partner: r.partner_name, partnerId: r.partner_id, phone: r.partner_phone }
      map.set(k, t)
    }
    t.items.push(r)
    t.at = Math.min(t.at, at)
  }
  return [...map.values()].sort((a, b) => a.at - b.at)
}

const all = computed(() => (data.value?.rows ?? []).filter(r => station.value !== 'tanpa' || !r.session_id))
const waiting = computed(() => tickets(all.value.filter(r => r.status === 'menunggu')))
const active = computed(() => tickets(all.value.filter(r => r.status !== 'menunggu')))
const unsent = computed(() => (scope.value === 'aktif' ? active.value.filter(k => needsWa(k)).length : 0))
const needsWa = (k: Ticket): boolean => k.station === 'tetangga' && k.status === 'baru' && !k.sent
const lateMin = computed(() => data.value?.late_min ?? 15)
const ageOf = (k: Ticket) => Math.round((now.value - k.at) / 60000)
const isLate = (k: Ticket) => scope.value === 'aktif' && ageOf(k) >= lateMin.value && k.status !== 'siap'

async function act(fn: () => Promise<unknown>): Promise<void> {
  err.value = ''
  try {
    await fn()
    await reload()
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
const move = (k: Ticket, status: Status) => act(() => post('/pos/orders/status', { ids: k.items.map(i => i.id), status }))
const confirm = (k: Ticket, accept: boolean) => act(() => post('/pos/orders/confirm', { ids: k.items.map(i => i.id), accept, reason: accept ? undefined : 'Ditolak staf' }))

const markSent = (k: Ticket, sent: boolean) => act(() => post('/pos/orders/sent', { ids: k.items.map(i => i.id), sent }))
const message = (k: Ticket): string => orderMessage({ venue: venue.value, place: k.place, type: k.type, at: k.at, items: k.items })
const setScreen = (v: string | null) => router.replace({ query: v ? { layar: v } : {} })
</script>

<template>
  <div
    v-if="data"
    :class="screen ? 'fixed inset-0 z-50 bg-felt-deep text-tile overflow-y-auto p-5' : ''"
  >
    <div
      v-if="screen"
      class="flex items-center gap-3 mb-4"
    >
      <h1 class="text-3xl font-extrabold flex-1">
        Layar {{ station === 'bar' ? 'bar' : station === 'dapur' ? 'dapur' : 'pesanan' }}
      </h1>
      <div class="flex gap-1 rounded-xl bg-felt p-1">
        <button
          v-for="[k, l] in STATIONS"
          :key="k"
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm font-semibold"
          :class="station === k ? 'bg-tile text-ink' : ''"
          @click="station = k"
        >
          {{ l }}
        </button>
      </div>
      <button
        type="button"
        class="btn btn-soft"
        @click="setScreen(null)"
      >
        Keluar
      </button>
    </div>
    <template v-else>
      <KitTitle :sub="`Merah berarti lebih dari ${lateMin} menit belum siap. Pesanan dari HP tamu tidak memotong stok sebelum diterima.`">
        Pesanan &amp; dapur
        <template #right>
          <button
            type="button"
            class="btn btn-soft"
            @click="setScreen(station || 'dapur')"
          >
            <UIcon
              name="i-lucide-maximize-2"
              class="size-4"
            /> Layar penuh
          </button>
        </template>
      </KitTitle>
    </template>
    <KitTabs
      v-if="!screen"
      :model-value="recap ? 'rekap' : 'layar'"
      :items="([['layar', 'Pesanan berjalan'], ['rekap', 'Rekap tetangga']] as const)"
      @update:model-value="setPart($event === 'rekap')"
    />
    <PosVendorRecap v-if="recap && !screen" />
    <KitErr :msg="err" />
    <div
      v-if="!screen && !recap"
      class="flex flex-wrap gap-2 mb-4"
    >
      <div class="flex flex-wrap gap-1 rounded-xl bg-white p-1">
        <button
          v-for="[k, l, icon] in STATIONS"
          :key="k"
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm font-semibold flex items-center gap-1.5"
          :class="station === k ? 'bg-felt text-tile' : ''"
          @click="station = k"
        >
          <UIcon
            :name="icon"
            class="size-[15px]"
          /> {{ l }}
        </button>
      </div>
      <div class="flex gap-1 rounded-xl bg-white p-1">
        <button
          v-for="[k, l] in ([['aktif', 'Berjalan'], ['selesai', 'Selesai 24 jam']] as const)"
          :key="k"
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm font-semibold"
          :class="scope === k ? 'bg-felt text-tile' : ''"
          @click="scope = k"
        >
          {{ l }}
        </button>
      </div>
    </div>

    <section
      v-if="waiting.length && scope === 'aktif' && !recap"
      class="mb-5 rounded-2xl p-4"
      :class="screen ? 'bg-gold text-ink' : 'bg-gold/30'"
    >
      <h2 class="text-xl font-extrabold mb-2">
        Pesanan dari HP tamu, perlu dikonfirmasi
      </h2>
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        <div
          v-for="k in waiting"
          :key="k.key"
          class="rounded-xl bg-white p-3 text-ink"
        >
          <p class="font-bold">
            {{ k.place }} <span class="font-normal text-sm text-ink/60">{{ jam(k.at) }}</span>
          </p>
          <ul class="text-sm my-1">
            <li
              v-for="i in k.items"
              :key="i.id"
            >
              <b>{{ i.qty }}x</b> {{ i.name }}{{ i.options ? ` (${i.options})` : '' }}
              <span
                v-if="i.note"
                class="block text-xs text-ink/70"
              >{{ i.note }}</span>
            </li>
          </ul>
          <div class="flex gap-2">
            <button
              type="button"
              class="btn btn-main flex-1 py-1.5"
              @click="confirm(k, true)"
            >
              <UIcon
                name="i-lucide-check"
                class="size-[15px]"
              /> Terima
            </button>
            <button
              type="button"
              class="btn btn-soft py-1.5"
              @click="confirm(k, false)"
            >
              <UIcon
                name="i-lucide-x"
                class="size-[15px]"
              /> Tolak
            </button>
          </div>
        </div>
      </div>
    </section>

    <p
      v-if="unsent && !recap"
      role="status"
      class="mb-3 rounded-xl bg-red-dot px-4 py-3 font-semibold text-white"
    >
      {{ unsent }} pesanan tetangga belum dikirim lewat WA.
    </p>
    <KitEmpty
      v-if="!active.length && !recap"
      :dark="!!screen"
    >
      {{ scope === 'aktif' ? 'Tidak ada pesanan yang perlu dibuat.' : 'Belum ada pesanan selesai hari ini.' }}
    </KitEmpty>
    <div
      v-if="!recap"
      class="grid grid-cols-1 gap-3"
      :class="screen ? 'sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4' : 'sm:grid-cols-2 xl:grid-cols-3'"
    >
      <article
        v-for="k in active"
        :key="k.key"
        class="rounded-2xl p-4 flex flex-col"
        :class="isLate(k) ? 'bg-red-dot text-white' : k.status === 'siap' ? 'bg-bamboo text-white' : screen ? 'bg-tile text-ink' : 'bg-white'"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <h3 class="break-words text-2xl font-extrabold leading-none">
              {{ k.place }}
            </h3>
            <p class="text-xs opacity-80 mt-1">
              {{ k.station === 'tetangga' ? k.partner : k.station === 'bar' ? 'Bar' : 'Dapur' }} · masuk {{ jam(k.at) }}{{ k.type ? ` · ${ORDER_TYPE[k.type]}` : '' }}{{ k.paid ? ' · sudah dibayar' : '' }}
            </p>
          </div>
          <div class="shrink-0 text-right">
            <KitPill :tone="isLate(k) ? 'white' : needsWa(k) ? 'red' : k.station === 'tetangga' && k.status === 'baru' ? 'blue' : 'soft'">
              {{ k.station === 'tetangga' ? (needsWa(k) ? 'Belum dikirim' : k.status === 'baru' ? 'Sudah dikirim' : k.status === 'proses' ? 'Diproses' : LABEL[k.status]) : LABEL[k.status] }}
            </KitPill>
            <p
              class="num font-bold mt-1"
              :class="screen ? 'text-2xl' : ''"
            >
              {{ ageOf(k) }} mnt
            </p>
          </div>
        </div>
        <ul
          class="mt-3 space-y-1 flex-1"
          :class="screen ? 'text-lg' : ''"
        >
          <li
            v-for="i in k.items"
            :key="i.id"
          >
            <b class="num">{{ i.qty }}x</b> {{ i.name }}<span
              v-if="i.source === 'tamu'"
              class="ml-1 text-xs opacity-70"
            >dari HP</span>
            <span
              v-if="i.options || i.note"
              class="block text-sm opacity-80 pl-6"
            >{{ [i.options, i.note].filter(Boolean).join(', ') }}</span>
          </li>
        </ul>
        <template v-if="k.station === 'tetangga' && k.status === 'baru'">
          <a
            v-if="waNumber(k.phone)"
            class="btn mt-3"
            :class="k.sent ? 'btn-soft' : 'btn-gold py-3'"
            target="_blank"
            rel="noreferrer"
            :href="waLink(k.phone, message(k))"
          >
            <UIcon
              name="i-lucide-send"
              class="size-4 shrink-0"
            /> {{ k.sent ? 'Kirim WA lagi' : `1. Kirim WA ke ${k.partner}` }}
          </a>
          <p
            v-else-if="!k.sent"
            class="mt-3 rounded-xl bg-gold/30 p-2.5 text-sm"
          >
            Nomor WA {{ k.partner }} belum diisi.<PosVendorPhone :id="k.partnerId" />
          </p>
          <button
            v-if="!k.sent"
            type="button"
            class="btn btn-main mt-2 py-3"
            @click="markSent(k, true)"
          >
            <UIcon
              name="i-lucide-check"
              class="size-4 shrink-0"
            /> {{ waNumber(k.phone) ? '2. Sudah dikirim' : 'Sudah dikabari' }}
          </button>
        </template>
        <button
          v-if="next(k)"
          type="button"
          class="btn mt-3 py-3"
          :class="isLate(k) || k.status === 'siap' ? 'bg-white text-ink' : 'btn-main'"
          @click="move(k, next(k)![0])"
        >
          {{ next(k)![1] }}
        </button>
        <div
          v-if="!screen && scope === 'aktif'"
          class="mt-2 flex flex-wrap gap-2"
        >
          <NuxtLink
            :to="`/pos/tagihan/${k.items[0]!.bill_id}`"
            class="btn btn-sm btn-line flex-1"
          >
            Buka tagihan
          </NuxtLink>
          <button
            type="button"
            class="btn btn-sm btn-danger flex-1"
            @click="remove = k"
          >
            Hapus
          </button>
        </div>
      </article>
    </div>
    <PosRemoveOrder
      v-if="remove"
      :items="remove.items"
      :paid="remove.paid"
      @close="remove = null"
      @done="reload"
    />
  </div>
  <KitSkel
    v-else
    kind="page"
  />
</template>
