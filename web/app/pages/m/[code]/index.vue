<script setup lang="ts">
import { durasi, jam, parseServerTime, rupiah } from '~/utils/format'
import type { GameView, HandInput, HandRow, Seat, TablePage } from '~/types/game'
import { evaluateTiles, jokerText, ruleDef } from '~/utils/mahjong'

definePageMeta({ layout: false })

const route = useRoute()
const code = String(route.params.code)
const { post } = useApi()
const now = useNow(30000)
const { data, reload } = usePoll<TablePage>(`/play/table/${encodeURIComponent(code)}`, 4000)
const err = ref('')
const sheet = ref<{ kind: 'hand' | 'kong' | 'penalty' | 'manual' | 'guest' | 'setup', seat?: number } | null>(null)
const handRef = ref<{ fail: (m: string) => void } | null>(null)
const smallRef = ref<{ fail: (e: unknown) => void } | null>(null)
const open = ref<number | null>(null)
const shown = ref(20)
/** Tampilan riwayat: daftar hand atau lembar skor ala kertas catatan. */
const view = ref<'daftar' | 'lembar'>('daftar')
const scoreRef = ref<{ reset: () => void } | null>(null)
const saving = ref(false)

const HAN = ['東', '南', '西', '北']
const fmt = (n: number): string => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
// Hand yang dicatat dengan ubin: tunjukkan joker menggantikan ubin apa.
function jokerLine(h: HandRow): string {
  if (!h.tiles?.includes('jk')) {
    return ''
  }
  const r = evaluateTiles(h.tiles, { jokerAs: h.joker_as ?? undefined, rule: def.value, selfDrawn: h.from === null, roundWind: h.round_wind ?? 0, seatWind: h.winner !== null ? (h.winner - (h.dealer ?? 0) + 4) % 4 : 0 })
  return r.ok ? jokerText(r.jokerAs) : ''
}

const g = computed<GameView | null>(() => data.value?.game ?? null)
/** Aturan lengkap game ini (termasuk buatan pemilik): kong dan penalti hanya bila aturannya memakai. */
const def = computed(() => ruleDef(g.value?.rule.def ?? g.value?.ruleset))
const me = computed(() => g.value?.seats.find(s => s.you)?.seat)
const seated = computed(() => me.value !== undefined)
const live = computed(() => g.value?.hands.filter(h => h.status !== 'batal') ?? [])
const lastLive = computed(() => g.value?.hands.find(h => h.status !== 'batal'))
const canRecord = computed(() => seated.value && g.value?.status === 'main')
const winCount = computed(() => live.value.filter(h => ['menang', 'seri', 'manual'].includes(h.kind)).length)

// Meja dilihat dari kursi sendiri: kamu di bawah, kanan pemain berikutnya, lalu seberang, lalu kiri.
const arranged = computed(() => {
  const seats = g.value?.seats ?? []
  const base = me.value ?? 0
  const at = (k: number): Seat | undefined => seats.find(s => s.seat === (base + k) % 4)
  return { bottom: at(0), right: at(1), top: at(2), left: at(3) }
})
const minutes = computed(() => (data.value?.started_at || g.value?.started_at ? Math.max(0, Math.round((now.value - parseServerTime(data.value?.started_at ?? g.value?.started_at)) / 60000)) : 0))
const staffCalled = computed(() => data.value?.calls.some(c => c.kind === 'staf') ?? false)

async function act(fn: () => Promise<unknown>): Promise<boolean> {
  err.value = ''
  try {
    await fn()
    await reload()
    return true
  }
  catch (e) {
    err.value = (e as Error).message
    return false
  }
}
async function record(input: HandInput): Promise<void> {
  saving.value = true
  err.value = ''
  try {
    await post('/play/hand', { code, ...input })
    await reload()
    sheet.value = null
    scoreRef.value?.reset()
  }
  catch (e) {
    handRef.value?.fail((e as Error).message)
    smallRef.value?.fail(e)
    if (!sheet.value) {
      err.value = (e as Error).message
    }
  }
  finally {
    saving.value = false
  }
}
async function saveGuest(seat: number, name: string): Promise<void> {
  try {
    await post('/play/guest', { code, seat, name })
    await reload()
    sheet.value = null
  }
  catch (e) {
    smallRef.value?.fail(e)
  }
}
async function saveSetup(dealer: number, rule: string): Promise<void> {
  try {
    await post('/play/setup', { code, first_dealer: dealer, ruleset: rule })
    await reload()
    sheet.value = null
  }
  catch (e) {
    smallRef.value?.fail(e)
  }
}
const sit = (seat?: number) => act(() => post('/play/join', { code, ...(seat !== undefined ? { seat } : {}) }))
const starting = ref(false)
async function startTable(): Promise<void> {
  starting.value = true
  await act(() => post('/play/start', { code }))
  starting.value = false
}
const callStaff = () => act(() => post('/play/call', { code, kind: 'staf' }))
const cancelHand = (h: HandRow) => act(() => post(`/play/hand/${h.id}/cancel`))
const draw = () => act(() => post('/play/hand', { code, kind: 'seri' }))
// Konfirmasi digambar di halaman sendiri: window.confirm tidak muncul di banyak browser dalam aplikasi,
// sehingga tombolnya terlihat tidak bisa ditekan.
const confirmBox = ref<{ title: string, text: string, yes: string, done: (ok: boolean) => void } | null>(null)
const ask = (title: string, text: string, yes: string): Promise<boolean> => new Promise((done) => {
  confirmBox.value = { title, text, yes, done }
})
function answer(ok: boolean): void {
  confirmBox.value?.done(ok)
  confirmBox.value = null
}
async function leave(): Promise<void> {
  if (await ask('Tinggalkan kursi ini?', 'Kamu bisa duduk lagi. Kalau kursinya diisi orang lain, poin kursi ini pindah ke penggantinya.', 'Ya, tinggalkan')) {
    await act(() => post('/play/leave'))
  }
}
/** Semua yang duduk bisa mengeluarkan pemain lain. Meja acara diatur staf. */
const canKick = computed(() => canRecord.value && !g.value?.event_id)
async function kick(seat: number): Promise<void> {
  const name = g.value?.seats.find(s => s.seat === seat)?.name
  if (await ask(`Keluarkan ${name} dari meja?`, 'Poin kursi ini pindah ke orang yang menggantikan. Namamu tercatat di riwayat game.', 'Ya, keluarkan')) {
    await act(() => post('/play/kick', { code, seat }))
  }
}
async function end(confirmFirst = true): Promise<void> {
  if ((!confirmFirst || await ask('Selesaikan game ini?', 'Skor disimpan dan kursi dikosongkan.', 'Ya, selesaikan')) && await act(() => post('/play/end', { code }))) {
    sheet.value = null
  }
}

// Hasil game: muncul tiap 8 hand (bisa lanjut atau selesai) dan saat game ditutup, juga bila ditutup dari HP lain.
const ROUND = 8
const summary = ref<{ seats: Seat[], hands: number, ended: boolean } | null>(null)
const seenKey = (id: number): string => `huhu-hasil-${id}`
const seen = (id: number): number => Number(localStorage.getItem(seenKey(id)) || 0)
let last: { id: number, seats: Seat[], hands: number } | null = null
watch(g, (now) => {
  if (now && now.status === 'main') {
    const n = winCount.value
    last = { id: now.id, seats: now.seats, hands: n }
    if (summary.value && !summary.value.ended) {
      summary.value = { ...summary.value, seats: now.seats }
    }
    else if (!summary.value && n > 0 && n % ROUND === 0 && n > seen(now.id)) {
      summary.value = { seats: now.seats, hands: n, ended: false }
    }
    return
  }
  if (!now && last && last.hands > 0) {
    summary.value = { seats: last.seats, hands: last.hands, ended: true }
  }
  last = null
}, { immediate: true })
function nextRound(): void {
  if (g.value && summary.value) {
    localStorage.setItem(seenKey(g.value.id), String(summary.value.hands))
  }
  summary.value = null
}
const showSummary = (): void => {
  if (g.value) {
    summary.value = { seats: g.value.seats, hands: winCount.value, ended: false }
    sheet.value = null
  }
}
const canCancel = (h: HandRow): boolean => h.mine && h.id === lastLive.value?.id && Date.now() - parseServerTime(h.occurred_at) < 10 * 60000
const { logo } = useVenue()

/** Salin alamat meja ini untuk dikirim ke teman semeja, supaya tidak perlu mengetik. */
const copied = ref(false)
async function copyLink(): Promise<void> {
  const link = `${publicOrigin()}/m/${code}`
  try {
    await navigator.clipboard.writeText(link)
  }
  catch {
    window.prompt('Salin link meja ini:', link)
    return
  }
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 2000)
}
</script>

<template>
  <div class="theme-light min-h-screen text-tile">
    <div class="mx-auto max-w-5xl px-4 pb-40 pt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
      <div v-if="data">
        <header class="-mx-4 -mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--tema-line)] bg-white px-4 py-2 lg:mx-0 lg:mt-0 lg:rounded-2xl lg:border">
          <NuxtLink
            to="/"
            class="flex min-w-0 items-center gap-2"
          >
            <img
              :src="logo"
              :alt="data.venue"
              class="h-11 w-auto shrink-0"
            >
            <span class="hidden font-display text-sm font-extrabold leading-tight min-[420px]:block">{{ data.venue }}</span>
          </NuxtLink>
          <span class="flex-1" />
          <ZoomButtons />
          <NuxtLink
            v-if="data.me"
            to="/"
            class="flex items-center gap-2 rounded-full bg-felt-deep py-1 pl-1 pr-3 text-sm font-semibold"
          >
            <TileAvatar
              :id="data.me.avatar"
              :size="24"
            /> {{ data.me.nickname }}
          </NuxtLink>
          <UButton
            v-else
            :to="`/masuk?next=/m/${code}`"
            color="primary"
            size="sm"
          >
            Masuk
          </UButton>
        </header>

        <div class="mt-4 flex items-end justify-between gap-3">
          <div>
            <p class="text-xs font-semibold text-tile/70">
              {{ data.table.type }}
            </p>
            <h2 class="text-4xl font-extrabold leading-none">
              {{ data.table.name }}
            </h2>
          </div>
          <NuxtLink
            v-if="g"
            :to="`/hitung?tab=aturan&r=${g.ruleset}`"
            class="flex items-center gap-1 rounded-full bg-felt-deep px-3 py-1.5 text-xs font-semibold"
          >
            <UIcon name="i-lucide-book-open" /> {{ g.rule.short }}
          </NuxtLink>
        </div>
        <!-- Belum masuk: ajakan masuk yang besar di atas, supaya pemain langsung tahu cara mulai main. -->
        <section
          v-if="!data.me"
          class="bg-tema mt-4 rounded-3xl p-5 shadow-[0_10px_24px_rgb(var(--tema-rgb)/.30)]"
          aria-label="Masuk untuk main"
        >
          <p class="font-display text-2xl leading-tight font-extrabold">
            Masuk dulu untuk duduk dan main
          </p>
          <p class="mt-1 text-sm text-white/85">
            Skor kamu tercatat dan masuk peringkat. Belum punya akun? Daftar gratis, cukup nomor HP dan PIN.
          </p>
          <div class="mt-4 grid gap-2 sm:grid-cols-2">
            <NuxtLink
              :to="`/masuk?next=/m/${code}`"
              class="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white text-lg font-extrabold text-[var(--tema-deep)] shadow-[0_4px_0_rgb(0_0_0/.18)] active:translate-y-0.5"
            >
              <UIcon
                name="i-lucide-log-in"
                class="size-6"
              /> Masuk
            </NuxtLink>
            <NuxtLink
              :to="`/masuk?mode=daftar&next=/m/${code}`"
              class="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-gold text-lg font-extrabold text-ink shadow-[0_4px_0_var(--color-gold-deep)] active:translate-y-0.5"
            >
              <UIcon
                name="i-lucide-user-plus"
                class="size-6"
              /> Daftar member
            </NuxtLink>
          </div>
          <p class="mt-3 text-xs text-white/80">
            Tidak mau daftar? Main sebagai tamu: minta pemain yang sudah duduk mengisi kursimu lewat tombol Isi tamu.
          </p>
        </section>

        <p
          v-if="err"
          role="alert"
          class="mt-3 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
        >
          {{ err }}
        </p>

        <div
          v-if="!data.running && (!g || data.self_start?.allowed)"
          class="mt-4 panel p-4"
        >
          <p class="font-semibold">
            Meja ini belum dibuka.
          </p>
          <template v-if="data.self_start?.allowed">
            <p class="mt-1 text-sm text-tile/80">
              Kamu bisa memulainya sendiri. Waktu dan tagihan meja langsung berjalan, dibayar di kasir setelah selesai.
            </p>
            <p
              v-if="data.self_start.rate"
              class="num mt-3 text-lg font-bold"
            >
              {{ rupiah(data.self_start.rate) }} per jam<span
                v-if="data.self_start.min_minutes"
                class="block text-sm font-normal text-tile/80"
              >Minimal {{ durasi(data.self_start.min_minutes) }}</span>
            </p>
            <button
              v-if="data.me"
              type="button"
              class="btn btn-gold mt-3 min-h-12 w-full"
              :disabled="starting"
              @click="startTable"
            >
              {{ starting ? 'Memulai meja...' : 'Mulai meja dan duduk' }}
            </button>
            <NuxtLink
              v-else
              :to="`/masuk?next=/m/${code}`"
              class="btn btn-gold mt-3 min-h-12 w-full"
            >
              Masuk untuk mulai meja
            </NuxtLink>
          </template>
          <p
            v-else
            class="mt-1 text-sm text-tile/80"
          >
            {{ data.self_start?.reason ?? 'Minta kasir membuka meja.' }} Halaman ini berubah sendiri, tidak perlu scan ulang.
          </p>
        </div>

        <div
          v-if="g && live.length === 0"
          class="mt-4 panel p-4"
        >
          <p class="text-xs font-semibold text-tile/70">
            Aturan main meja ini
          </p>
          <p class="font-display text-2xl font-extrabold leading-tight">
            {{ g.rule.name }}
          </p>
          <p class="text-sm text-tile/80">
            {{ g.rule.short }}
          </p>
          <div class="mt-3 grid gap-2 sm:grid-cols-2">
            <button
              v-if="canRecord"
              type="button"
              class="btn btn-gold min-h-12"
              @click="sheet = { kind: 'setup' }"
            >
              <UIcon name="i-lucide-settings-2" /> Pilih aturan dan dealer
            </button>
            <NuxtLink
              :to="`/hitung?tab=aturan&r=${g.ruleset}`"
              class="btn btn-line min-h-12"
            >
              <UIcon name="i-lucide-book-open" /> Baca aturannya
            </NuxtLink>
          </div>
          <p
            v-if="canRecord"
            class="mt-2 text-xs text-tile/70"
          >
            Aturan bisa diganti sampai hand pertama dicatat.
          </p>
        </div>

        <section
          v-if="g"
          class="mt-4"
        >
          <div
            aria-label="Skor meja"
            class="papan relative rounded-[28px] bg-felt p-3 shadow-[inset_0_0_0_6px_var(--tema-deep),inset_0_0_40px_rgba(0,0,0,.35)]"
          >
            <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-[1fr_1.1fr_1fr]">
              <div class="order-1 sm:order-none sm:col-start-2 sm:row-start-1">
                <SeatCard
                  v-if="arranged.top"
                  :s="arranged.top"
                  :can-sit="!!data.me && !seated && data.running"
                  :can-guest="seated"
                  :can-kick="canKick"
                  @sit="sit"
                  @kick="kick"
                  @guest="seat => sheet = { kind: 'guest', seat }"
                />
              </div>
              <div class="order-3 sm:order-none sm:col-start-1 sm:row-start-2">
                <SeatCard
                  v-if="arranged.left"
                  :s="arranged.left"
                  :can-sit="!!data.me && !seated && data.running"
                  :can-guest="seated"
                  :can-kick="canKick"
                  @sit="sit"
                  @kick="kick"
                  @guest="seat => sheet = { kind: 'guest', seat }"
                />
              </div>
              <div class="order-first col-span-2 bg-felt-deep grid place-items-center rounded-2xl py-3 text-center sm:order-none sm:col-span-1 sm:col-start-2 sm:row-start-2">
                <div>
                  <p
                    class="font-serif text-5xl font-bold leading-none text-gold"
                    aria-hidden="true"
                  >
                    {{ HAN[g.position.round_wind] }}
                  </p>
                  <p class="mt-1 text-sm font-semibold">
                    Putaran {{ g.position.wind_name }}
                  </p>
                  <p
                    v-if="g.position.per > 0"
                    class="num text-xs text-tile/75"
                  >
                    Hand {{ g.position.in_babak }}/{{ g.position.per }}
                  </p>
                  <p
                    v-else
                    class="text-xs text-tile/75"
                  >
                    Ronde {{ g.position.number }}
                  </p>
                  <p class="mt-1 flex items-center justify-center gap-1 text-xs text-tile/75">
                    <UIcon name="i-lucide-clock" /> {{ minutes }} menit
                  </p>
                </div>
              </div>
              <div class="order-2 sm:order-none sm:col-start-3 sm:row-start-2">
                <SeatCard
                  v-if="arranged.right"
                  :s="arranged.right"
                  :can-sit="!!data.me && !seated && data.running"
                  :can-guest="seated"
                  :can-kick="canKick"
                  @sit="sit"
                  @kick="kick"
                  @guest="seat => sheet = { kind: 'guest', seat }"
                />
              </div>
              <div class="order-4 sm:order-none sm:col-start-2 sm:row-start-3">
                <SeatCard
                  v-if="arranged.bottom"
                  :s="arranged.bottom"
                  :can-sit="!!data.me && !seated && data.running"
                  :can-guest="seated"
                  :can-kick="canKick"
                  @sit="sit"
                  @kick="kick"
                  @guest="seat => sheet = { kind: 'guest', seat }"
                />
              </div>
            </div>
          </div>
          <p
            v-if="data.me && !seated"
            class="mt-3 text-sm text-tile/80"
          >
            Ketuk kursi kosong untuk duduk. Skormu masuk peringkat setelah duduk.
          </p>
        </section>

        <div
          v-if="!g && data.running"
          class="mt-4 panel p-4"
        >
          <p class="font-semibold">
            Meja sudah dibuka. Belum ada yang duduk.
          </p>
          <div class="mt-3 grid gap-2 sm:grid-cols-2">
            <NuxtLink
              to="/hitung?tab=aturan"
              class="btn btn-line min-h-12 text-base"
            >
              <UIcon
                name="i-lucide-book-open"
                class="size-5"
              /> Lihat aturan main
            </NuxtLink>
            <button
              v-if="data.me"
              type="button"
              class="btn btn-gold min-h-12 text-base"
              @click="sit()"
            >
              Duduk dan mulai
            </button>
            <NuxtLink
              v-else
              :to="`/masuk?next=/m/${code}`"
              class="btn btn-gold min-h-12 text-base"
            >
              Masuk untuk duduk
            </NuxtLink>
          </div>
        </div>

        <nav
          v-if="data.running"
          class="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5"
          aria-label="Aksi meja"
        >
          <NuxtLink
            v-if="!data.orders_held"
            :to="`/m/${code}/pesan`"
            class="aksi-meja"
          >
            <UIcon
              name="i-lucide-utensils-crossed"
              class="size-5"
            /> Pesan
          </NuxtLink>
          <NuxtLink
            :to="`/m/${code}/pesan?tab=tagihan`"
            class="aksi-meja"
          >
            <UIcon
              name="i-lucide-receipt-text"
              class="size-5"
            /> Tagihan
          </NuxtLink>
          <button
            type="button"
            class="aksi-meja"
            @click="callStaff"
          >
            <UIcon
              name="i-lucide-bell-ring"
              class="size-5"
            /> {{ staffCalled ? 'Dipanggil' : 'Panggil staf' }}
          </button>
          <NuxtLink
            :to="`/hitung?tab=aturan&r=${g?.ruleset || ''}`"
            class="aksi-meja"
          >
            <UIcon
              name="i-lucide-book-open"
              class="size-5"
            /> Aturan main
          </NuxtLink>
          <button
            v-if="g && winCount > 0"
            type="button"
            class="aksi-meja"
            @click="showSummary"
          >
            <UIcon
              name="i-lucide-trophy"
              class="size-5"
            /> Hasil sementara
          </button>
          <button
            v-if="canRecord && g && def.penalty > 0"
            type="button"
            class="aksi-meja"
            @click="sheet = { kind: 'penalty' }"
          >
            <UIcon
              name="i-lucide-triangle-alert"
              class="size-5"
            /> Catat penalti
          </button>
          <button
            type="button"
            class="aksi-meja"
            @click="copyLink"
          >
            <UIcon
              :name="copied ? 'i-lucide-check' : 'i-lucide-link'"
              class="size-5"
            /> {{ copied ? 'Tersalin' : 'Salin link' }}
          </button>
          <button
            v-if="seated"
            type="button"
            class="aksi-meja aksi-merah"
            @click="leave"
          >
            <UIcon
              name="i-lucide-log-out"
              class="size-5"
            /> Tinggalkan kursi
          </button>
          <button
            v-if="canRecord"
            type="button"
            class="aksi-meja aksi-merah"
            @click="end()"
          >
            <UIcon
              name="i-lucide-flag"
              class="size-5"
            /> Selesai main
          </button>
        </nav>

        <section
          v-if="canRecord && g && def.kong"
          class="mt-5"
        >
          <div class="flex items-baseline justify-between">
            <h3 class="text-lg font-bold">
              Catat kong
            </h3><span class="text-xs text-tile/70">Langsung dapat poin, siapa pun yang menang</span>
          </div>
          <div class="mt-2 grid grid-cols-4 gap-2">
            <button
              v-for="s in g.seats"
              :key="s.seat"
              :disabled="s.empty"
              class="truncate rounded-xl bg-felt-deep px-1 py-2 text-sm font-semibold disabled:opacity-30"
              @click="sheet = { kind: 'kong', seat: s.seat }"
            >
              {{ s.name }}
            </button>
          </div>
        </section>

        <section
          v-if="g"
          class="mt-6"
        >
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-lg font-bold">
              Hand <span class="num text-tile/60">{{ winCount }}</span>
            </h3>
            <div
              class="grid grid-cols-2 gap-1 rounded-xl bg-[var(--tema-soft)] p-1"
              role="tablist"
              aria-label="Tampilan skor"
            >
              <button
                v-for="[k, t] in ([['daftar', 'Daftar hand'], ['lembar', 'Lembar skor']] as const)"
                :key="k"
                type="button"
                role="tab"
                :aria-selected="view === k"
                class="min-h-10 rounded-lg px-3 text-sm font-bold"
                :class="view === k ? 'bg-[var(--tema)] text-white' : 'text-ink'"
                @click="view = k"
              >
                {{ t }}
              </button>
            </div>
          </div>
          <ScoreSheet
            v-if="view === 'lembar'"
            ref="scoreRef"
            :game="g"
            :hands="live"
            :can-record="canRecord"
            :busy="saving"
            @hand="record"
          />
          <p
            v-else-if="!g.hands.length"
            class="text-sm text-tile/75"
          >
            <template v-if="canRecord">
              Belum ada hand. Tekan <b>Siapa yang menang?</b> di bawah setiap ada yang hu.
            </template>
            <template v-else>
              Belum ada hand. Tombol <b>Siapa yang menang?</b> muncul setelah kamu duduk di salah satu kursi.
            </template>
          </p>
          <ul
            v-if="view === 'daftar'"
            class="space-y-2"
          >
            <li
              v-for="h in g.hands.slice(0, shown)"
              :key="h.id"
              class="panel p-3"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="font-semibold">
                    <span class="num text-tile/60">#{{ h.number }}</span> {{ h.title }}<span
                      v-if="h.faan"
                      class="text-tile/70"
                    > · {{ h.faan }} poin</span>
                  </p>
                  <p class="text-xs text-tile/60">
                    {{ jam(h.occurred_at) }}<template v-if="h.by">
                      , dicatat {{ h.by }}
                    </template>
                  </p>
                </div>
                <span
                  v-if="h.status === 'tunda'"
                  class="shrink-0 rounded-full bg-gold px-2 py-0.5 text-xs font-bold text-ink"
                >Menunggu cek staf</span>
                <span
                  v-if="h.status === 'batal'"
                  class="shrink-0 rounded-full bg-tile/20 px-2 py-0.5 text-xs"
                >Dibatalkan</span>
              </div>
              <div
                class="mt-2 grid grid-cols-4 gap-1"
                :class="h.status === 'batal' ? 'line-through opacity-40' : ''"
              >
                <span
                  v-for="s in g.seats"
                  :key="s.seat"
                  class="num min-w-0 rounded-lg px-1 py-1 text-center text-sm font-bold"
                  :class="(h.scores[s.seat] ?? 0) > 0 ? 'bg-jade text-white' : (h.scores[s.seat] ?? 0) < 0 ? 'bg-red-dot text-white' : 'bg-[var(--tema-soft)] text-ink'"
                ><span class="block truncate text-xs font-semibold opacity-85">{{ h.names[s.seat] }}</span>{{ fmt(h.scores[s.seat] ?? 0) }}</span>
              </div>
              <div
                v-if="h.tiles?.length"
                class="mt-2 rounded-xl bg-tile p-2"
                :class="h.status === 'batal' ? 'opacity-40' : ''"
              >
                <TileRow
                  :tiles="h.tiles"
                  :size="26"
                />
              </div>
              <button
                v-if="h.lines.length"
                class="mt-2 flex items-center gap-1 text-sm text-tile/85"
                @click="open = open === h.id ? null : h.id"
              >
                <UIcon :name="open === h.id ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" /> Lihat hitungan
              </button>
              <div
                v-if="open === h.id"
                class="mt-2 space-y-2 rounded-xl bg-tile p-3 text-ink"
              >
                <p
                  v-if="jokerLine(h)"
                  class="mt-2 rounded-xl bg-gold/20 px-3 py-2 text-sm font-semibold"
                >
                  {{ jokerLine(h) }}
                </p>
                <ul class="text-sm">
                  <li
                    v-for="l in h.lines"
                    :key="l.id"
                    class="flex justify-between"
                  >
                    <span>{{ l.name }}<template v-if="l.n > 1">
                      ×{{ l.n }}
                    </template></span><b class="num">{{ l.points }}</b>
                  </li>
                </ul>
              </div>
              <button
                v-if="canCancel(h)"
                class="btn btn-sm btn-ghost mt-3"
                @click="cancelHand(h)"
              >
                Batalkan hand ini
              </button>
            </li>
          </ul>
          <button
            v-if="view === 'daftar' && g.hands.length > shown"
            type="button"
            class="btn btn-line mt-3 w-full"
            @click="shown += 20"
          >
            Tampilkan {{ Math.min(20, g.hands.length - shown) }} hand sebelumnya
          </button>
        </section>

        <section
          v-if="g && g.seats.some(s => s.guest)"
          class="mt-6 panel p-4"
        >
          <h3 class="flex items-center gap-2 font-bold">
            <UIcon name="i-lucide-user-plus" /> Ajak teman jadi member
          </h3>
          <p class="mt-1 text-sm text-tile/80">
            Skor tamu tidak masuk peringkat. Daftar dari HP masing-masing lewat QR meja ini, lalu duduk di kursinya. Poin kursinya ikut pindah ke akun baru.
          </p>
        </section>
        <p class="mt-8 text-center text-xs text-tile/60">
          Skor hanya untuk peringkat, tanpa taruhan.
        </p>
      </div>
      <aside class="hidden lg:block">
        <div class="sticky top-4">
          <MiniBoard />
        </div>
      </aside>
    </div>

    <div
      v-if="canRecord && g"
      class="fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-[var(--tema-bg)] via-[var(--tema-bg)] to-transparent pb-4 pt-6"
      style="padding-bottom: max(16px, env(safe-area-inset-bottom))"
    >
      <div class="mx-auto flex max-w-5xl gap-2 px-4 lg:pr-[364px]">
        <UButton
          v-if="g.rule.manual"
          block
          size="xl"
          color="primary"
          icon="i-lucide-plus"
          class="flex-1"
          @click="sheet = { kind: 'manual' }"
        >
          Isi skor ronde
        </UButton>
        <template v-else>
          <UButton
            size="xl"
            color="primary"
            icon="i-lucide-plus"
            class="flex-1 justify-center"
            @click="sheet = { kind: 'hand' }"
          >
            Siapa yang menang?
          </UButton>
          <button
            class="rounded-2xl border-2 border-felt/30 bg-tile px-4 leading-tight text-ink"
            @click="draw"
          >
            <b class="block">Seri</b><span class="text-[11px]">tidak ada yang menang</span>
          </button>
        </template>
      </div>
    </div>

    <GameSummary
      v-if="summary && !sheet"
      :seats="summary.seats"
      :hands="summary.hands"
      :ended="summary.ended"
      :can-end="canRecord"
      @next="nextRound"
      @end="end(false)"
      @close="summary = null"
    />
    <HandSheet
      v-if="sheet?.kind === 'hand' && g"
      ref="handRef"
      :game="g"
      @close="sheet = null"
      @save="record"
    />
    <SimpleSheets
      v-else-if="sheet && ['kong', 'penalty', 'manual', 'guest', 'setup'].includes(sheet.kind)"
      ref="smallRef"
      :kind="(sheet.kind as 'kong' | 'penalty' | 'manual' | 'guest' | 'setup')"
      :game="g"
      :seat="sheet.seat"
      :rules="data?.rules"
      @close="sheet = null"
      @hand="record"
      @guest="saveGuest"
      @setup="saveSetup"
    />
    <AppSheet
      v-if="confirmBox"
      :title="confirmBox.title"
      :sub="confirmBox.text"
      @close="answer(false)"
    >
      <template #footer>
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            class="btn btn-soft"
            @click="answer(false)"
          >
            Batal
          </button>
          <button
            type="button"
            class="btn btn-main"
            @click="answer(true)"
          >
            {{ confirmBox.yes }}
          </button>
        </div>
      </template>
    </AppSheet>
  </div>
</template>
