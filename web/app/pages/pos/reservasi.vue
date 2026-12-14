<script setup lang="ts">
import { jam, parseServerTime, rupiah, todayKey, ZONE } from '~/utils/format'

definePageMeta({ layout: 'pos', middleware: 'staff' })

interface Reservation {
  id: number
  name: string
  phone: string | null
  nickname: string | null
  member_id: number | null
  table_id: number | null
  table_name: string | null
  start_at: string
  duration_min: number
  pax: number
  note: string
  status: 'aktif' | 'datang' | 'batal' | 'tidak_datang'
  dp_status: 'tidak' | 'dibayar' | 'dipakai' | 'hangus' | 'dikembalikan'
  dp_amount: number
}
interface QueueRow { id: number, name: string, phone: string | null, pax: number, status: string, type_id: number | null, type_name: string | null, table_name: string | null, created_at: string }
interface Queue { rows: QueueRow[], free: number, next_free: number | null, ends: number[] }
interface TableRow { id: number, name: string, type_id: number | null, type_name: string | null, session_id: number | null, needs_clean: boolean }
interface MemberRow { id: number, nickname: string, name: string, phone: string }

const route = useRoute()
const router = useRouter()
const { staff } = useSession()
const { get, post } = useApi()
const err = ref('')
const tab = computed(() => (route.query.tab === 'antrian' ? 'antrian' : 'reservasi'))
const money = computed(() => staff.value?.role !== 'floor')
const now = useNow(30000)

const STATUS: Record<string, [string, 'gold' | 'green' | 'soft' | 'red']> = {
  aktif: ['Menunggu', 'gold'],
  datang: ['Sudah datang', 'green'],
  batal: ['Batal', 'soft'],
  tidak_datang: ['Tidak datang', 'red'],
}
const DP: Record<string, string> = { dibayar: 'DP dibayar', dipakai: 'DP terpakai', hangus: 'DP hangus', dikembalikan: 'DP dikembalikan' }
const wa = (p: string): string => p.replace(/\D/g, '').replace(/^0/, '62')

const day = ref(todayKey())
const days = ref(1)
const { data: reservations, reload: reloadRes } = usePoll<Reservation[]>(computed(() => `/pos/reservations?day=${day.value}&days=${days.value}`), 30000)
const { data: queue, reload: reloadQueue } = usePoll<Queue>('/pos/queue', 8000)
const { data: board } = usePoll<{ tables: TableRow[] }>('/pos/tables', 15000)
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
const byDay = computed(() => {
  const out = new Map<string, Reservation[]>()
  for (const r of reservations.value ?? []) {
    const k = wib(parseServerTime(r.start_at)).date
    out.set(k, [...(out.get(k) ?? []), r])
  }
  return [...out]
})
const dayTitle = (k: string): string => new Date(`${k}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

function setTab(k: 'reservasi' | 'antrian'): void {
  void router.replace({ query: k === 'reservasi' ? {} : { tab: k } })
}
async function run(fn: () => Promise<unknown>, _ok?: string): Promise<boolean> {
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
const edit = ref<{ id?: number, name: string, phone: string, date: string, time: string, duration_min: number, pax: number, table_id: number | '', note: string, member_id: number | null } | null>(null)
const pick = ref(false)
function blank(): NonNullable<typeof edit.value> {
  return { name: '', phone: '', date: day.value, time: '19:00', duration_min: 180, pax: 4, table_id: '', note: '', member_id: null }
}
function openEdit(r: Reservation): void {
  const w = wib(parseServerTime(r.start_at))
  edit.value = { id: r.id, name: r.name, phone: r.phone ?? '', date: w.date, time: w.time, duration_min: r.duration_min, pax: r.pax, table_id: r.table_id ?? '', note: r.note ?? '', member_id: r.member_id }
}
function takeMember(m: MemberRow): void {
  if (edit.value) {
    Object.assign(edit.value, { member_id: m.id, name: m.name || m.nickname, phone: m.phone || edit.value.phone })
  }
  pick.value = false
}
async function saveRes(): Promise<void> {
  const e = edit.value
  if (e && await run(() => post('/pos/reservations', { ...e, phone: e.phone || undefined, note: e.note || undefined, table_id: e.table_id || undefined, member_id: e.member_id ?? undefined }), 'Reservasi disimpan')) {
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
  if (d && await run(() => post(`/pos/reservations/${d.r.id}/dp`, { amount: d.amount, method: d.method }), 'DP dicatat')) {
    dp.value = null
  }
}
async function endDp(action: 'hangus' | 'kembalikan', method?: 'tunai' | 'bank'): Promise<void> {
  const d = dp.value
  if (d && await run(() => post(`/pos/reservations/${d.r.id}/dp`, { action, method }), action === 'hangus' ? 'DP hangus' : 'DP dikembalikan')) {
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
}, 'Masuk antrian')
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
const waitMin = (r: QueueRow): number => Math.max(0, Math.round((now.value - parseServerTime(r.created_at)) / 60000))
</script>

<template>
  <div>
    <KitTitle>Reservasi &amp; antrian</KitTitle>
    <div
      role="tablist"
      class="flex gap-1 overflow-x-auto pb-1 mb-3"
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
        <button
          v-for="n in [0, 1, 2]"
          :key="n"
          type="button"
          class="btn py-1.5 text-sm"
          :class="day === addDay(todayKey(), n) && days === 1 ? 'btn-main' : 'btn-soft'"
          @click="day = addDay(todayKey(), n); days = 1"
        >
          {{ ['Hari ini', 'Besok', 'Lusa'][n] }}
        </button>
        <button
          type="button"
          class="btn py-1.5 text-sm"
          :class="days === 7 ? 'btn-main' : 'btn-soft'"
          @click="day = todayKey(); days = 7"
        >
          7 hari
        </button>
        <input
          v-model="day"
          aria-label="Tanggal"
          type="date"
          class="field !w-auto !py-1.5"
          @change="days = 1"
        >
        <span class="flex-1" />
        <button
          type="button"
          class="btn btn-main"
          @click="edit = blank()"
        >
          <UIcon
            name="i-lucide-calendar-plus"
            class="size-[17px]"
          /> Reservasi baru
        </button>
      </div>

      <section
        v-for="[d, list] in byDay"
        :key="d"
        class="mb-5"
      >
        <h2
          v-if="days > 1"
          class="font-bold mb-2"
        >
          {{ dayTitle(d) }}
        </h2>
        <div class="space-y-2">
          <div
            v-for="r in list"
            :key="r.id"
            class="bg-white rounded-2xl p-3 flex flex-wrap items-center gap-3"
            :class="r.status === 'batal' ? 'opacity-55' : ''"
          >
            <div class="font-display text-2xl font-extrabold num w-20">
              {{ jam(r.start_at) }}
            </div>
            <div class="flex-1 min-w-48">
              <p class="font-bold">
                {{ r.name }}{{ r.nickname ? ` (${r.nickname})` : '' }}, {{ r.pax }} orang
              </p>
              <p class="text-sm text-ink/70">
                {{ r.table_name || 'Meja belum ditentukan' }}, {{ Math.round(r.duration_min / 6) / 10 }} jam{{ r.note ? `. ${r.note}` : '' }}
              </p>
              <div class="flex gap-1.5 mt-1">
                <KitPill :tone="STATUS[r.status]?.[1] ?? 'soft'">
                  {{ STATUS[r.status]?.[0] ?? r.status }}
                </KitPill>
                <KitPill
                  v-if="r.dp_status !== 'tidak'"
                  :tone="r.dp_status === 'dibayar' ? 'felt' : 'soft'"
                >
                  {{ DP[r.dp_status] }} {{ rupiah(r.dp_amount) }}
                </KitPill>
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              <a
                v-if="r.phone"
                class="btn btn-soft py-1.5"
                target="_blank"
                rel="noreferrer"
                :href="reminder(r)"
              >
                <UIcon
                  name="i-lucide-message-circle"
                  class="size-4"
                /> WA
              </a>
              <button
                v-if="money && r.status === 'aktif' && r.dp_status === 'tidak'"
                type="button"
                class="btn btn-soft py-1.5"
                @click="openDp(r, 'bayar')"
              >
                <UIcon
                  name="i-lucide-wallet"
                  class="size-4"
                /> Catat DP
              </button>
              <button
                v-if="money && r.dp_status === 'dibayar' && r.status !== 'datang'"
                type="button"
                class="btn btn-soft py-1.5"
                @click="openDp(r, 'akhir')"
              >
                Urus DP
              </button>
              <template v-if="r.status === 'aktif'">
                <button
                  type="button"
                  class="btn btn-soft py-1.5"
                  @click="openEdit(r)"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  class="btn btn-soft py-1.5"
                  @click="resStatus(r, 'tidak_datang')"
                >
                  Tidak datang
                </button>
                <button
                  type="button"
                  class="btn btn-soft py-1.5"
                  @click="resStatus(r, 'batal')"
                >
                  Batal
                </button>
              </template>
              <button
                v-if="r.status === 'batal' || r.status === 'tidak_datang'"
                type="button"
                class="btn btn-soft py-1.5"
                @click="resStatus(r, 'aktif')"
              >
                Aktifkan lagi
              </button>
            </div>
          </div>
        </div>
      </section>
      <KitEmpty v-if="reservations && !reservations.length">
        Belum ada reservasi di tanggal ini.
        <template #action>
          <button
            type="button"
            class="btn btn-main"
            @click="edit = blank()"
          >
            Buat reservasi
          </button>
        </template>
      </KitEmpty>
      <p class="text-xs mt-4 text-ink/70">
        Meja yang direservasi muncul di halaman Meja satu jam sebelumnya. Tekan Mulai di meja itu saat tamu datang, statusnya otomatis jadi Sudah datang dan DP bisa dipakai saat bayar.
      </p>
    </div>

    <div
      v-else-if="queue"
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
                {{ r.type_name || 'Meja apa saja' }}, antre {{ waitMin(r) }} menit{{ r.status === 'dipanggil' ? ', sudah dipanggil' : '' }}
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
          <KitField label="Lama (menit)">
            <input
              v-model.number="edit.duration_min"
              class="field num"
              inputmode="numeric"
            >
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
