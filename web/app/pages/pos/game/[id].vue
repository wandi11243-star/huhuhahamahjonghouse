<script setup lang="ts">
import { jam, tanggal } from '~/utils/format'
import type { GameView, HandInput, HandRow, Seat } from '~/types/game'
import { ruleDef } from '~/utils/mahjong'

definePageMeta({ layout: 'pos', middleware: 'staff' })

type StaffGame = GameView & { event_id: number | null, event_round: number | null, log: { id: number, message: string, occurred_at: string, nickname: string | null, staff_name: string | null }[] }
interface RuleInfo { key: string, name: string, short: string }

const route = useRoute()
const id = Number(route.params.id)
const { get, post } = useApi()
const err = ref('')
const { data: g, reload } = usePoll<StaffGame>(`/pos/games/${id}`, 6000)
const sheet = ref<{ kind: 'hand' | 'kong' | 'penalty' | 'manual' | 'setup', seat?: number, edit?: number } | null>(null)
const seatEdit = ref<Seat | null>(null)
const showLog = ref(false)
const rules = ref<RuleInfo[]>([])
const handRef = ref<{ fail: (m: string) => void } | null>(null)
const smallRef = ref<{ fail: (e: unknown) => void } | null>(null)

const fmt = (n: number): string => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
const WIND = ['Timur', 'Selatan', 'Barat', 'Utara']
const live = computed(() => g.value?.status === 'main')
const def = computed(() => ruleDef(g.value?.rule.def ?? g.value?.ruleset))
const noHands = computed(() => !g.value?.hands.some(h => h.status !== 'batal'))
const counted = computed(() => g.value?.hands.filter(h => h.status !== 'batal' && ['menang', 'seri', 'manual'].includes(h.kind)).length ?? 0)

onMounted(async () => {
  try {
    rules.value = (await get<{ rules: RuleInfo[] }>('/public/rules')).rules
  }
  catch {
    // daftar aturan hanya dipakai di sheet pengaturan
  }
})

async function act(fn: () => Promise<unknown>, _ok?: string): Promise<boolean> {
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
  const editing = sheet.value?.edit
  try {
    await post(editing ? `/pos/hands/${editing}/edit` : `/pos/games/${id}/hand`, input)
    await reload()
    sheet.value = null
  }
  catch (e) {
    handRef.value?.fail((e as Error).message)
    smallRef.value?.fail(e)
  }
}
async function saveSetup(dealer: number, rule: string): Promise<void> {
  try {
    await post(`/pos/games/${id}/setup`, { first_dealer: dealer, ruleset: rule })
    await reload()
    sheet.value = null
  }
  catch (e) {
    smallRef.value?.fail(e)
  }
}
const draw = () => act(() => post(`/pos/games/${id}/hand`, { kind: 'seri' }))
const approve = (h: HandRow) => act(() => post(`/pos/hands/${h.id}/approve`), 'Hand disetujui')
function voidHand(h: HandRow): void {
  const reason = window.prompt('Alasan membatalkan hand ini?')
  if (reason !== null) {
    void act(() => post(`/pos/hands/${h.id}/void`, { reason }), 'Hand dibatalkan')
  }
}
function endGame(): void {
  if (window.confirm('Selesaikan game ini? Skor dikunci dan poin datang serta jam main member diberikan.')) {
    void act(() => post(`/pos/games/${id}/end`), 'Game selesai')
  }
}
function pickKong(e: Event): void {
  const el = e.target as HTMLSelectElement
  if (el.value !== '') {
    sheet.value = { kind: 'kong', seat: Number(el.value) }
    el.value = ''
  }
}

// Mengisi kursi
const pick = ref(false)
const guest = ref('')
async function seatTo(body: Record<string, unknown>): Promise<void> {
  const s = seatEdit.value
  if (s && await act(() => post(`/pos/games/${id}/seat`, { seat: s.seat, ...body }))) {
    seatEdit.value = null
    guest.value = ''
  }
}
</script>

<template>
  <div v-if="g">
    <KitTitle>
      {{ g.table?.name ?? 'Game' }} #{{ g.id }}
      <template #sub>
        <span class="flex flex-wrap gap-1.5">
          <KitPill tone="felt">{{ g.rule.name }}</KitPill>
          <KitPill>{{ live ? `Ronde ${g.position.wind_name}, hand ${g.position.in_babak}` : 'Selesai' }}</KitPill>
          <KitPill>{{ counted }} hand tercatat</KitPill>
          <NuxtLink
            v-if="g.event_id"
            to="/pos/acara"
          >
            <KitPill tone="gold">Acara, ronde {{ g.event_round }}</KitPill>
          </NuxtLink>
        </span>
      </template>
      <template #right>
        <NuxtLink
          to="/pos/game"
          class="btn btn-soft"
        >
          <UIcon
            name="i-lucide-arrow-left"
            class="size-4"
          /> Semua game
        </NuxtLink>
        <button
          v-if="live"
          type="button"
          class="btn btn-red"
          @click="endGame"
        >
          <UIcon
            name="i-lucide-flag"
            class="size-4"
          /> Selesaikan game
        </button>
      </template>
    </KitTitle>
    <KitErr :msg="err" />
    <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
      <div class="space-y-4">
        <section class="grid grid-cols-2 gap-3">
          <div
            v-for="s in g.seats"
            :key="s.seat"
            class="rounded-2xl p-4"
            :class="s.dealer && live ? 'bg-felt text-tile' : 'bg-white'"
          >
            <div class="flex items-center gap-3">
              <span
                v-if="s.empty"
                class="size-10 rounded-lg border-2 border-dashed border-current opacity-40"
              />
              <TileAvatar
                v-else
                :id="s.avatar || 'haku'"
                :size="36"
              />
              <div class="flex-1 min-w-0">
                <p class="font-bold truncate">
                  {{ s.name }}<span
                    v-if="s.guest"
                    class="text-xs font-normal opacity-70"
                  > tamu</span>
                </p>
                <p class="text-xs opacity-75">
                  Kursi {{ s.seat + 1 }}, angin {{ WIND[s.wind] }}{{ s.dealer && live ? ', dealer' : '' }}
                </p>
              </div>
              <UIcon
                v-if="s.dealer && live"
                name="i-lucide-crown"
                class="size-[18px] text-gold"
                aria-label="Dealer"
              />
            </div>
            <p class="font-display text-4xl font-extrabold num mt-2">
              {{ fmt(s.total) }}
            </p>
            <button
              v-if="live"
              type="button"
              class="btn btn-xs btn-line mt-1"
              @click="seatEdit = s"
            >
              {{ s.empty ? 'Isi kursi' : 'Ganti pemain' }}
            </button>
          </div>
        </section>
        <section
          v-if="live"
          class="bg-white rounded-2xl p-4"
        >
          <h2 class="font-bold text-lg mb-2">
            Catat oleh staf
          </h2>
          <div class="flex flex-wrap gap-2">
            <template v-if="!g.rule.manual">
              <button
                type="button"
                class="btn btn-main"
                @click="sheet = { kind: 'hand' }"
              >
                <UIcon
                  name="i-lucide-plus"
                  class="size-4"
                /> Ada yang menang
              </button>
              <button
                type="button"
                class="btn btn-soft"
                @click="draw"
              >
                Seri
              </button>
              <select
                v-if="def.kong"
                aria-label="Catat kong"
                class="field !w-auto !py-2"
                @change="pickKong"
              >
                <option value="">
                  Catat kong...
                </option>
                <option
                  v-for="s in g.seats.filter(x => !x.empty)"
                  :key="s.seat"
                  :value="s.seat"
                >
                  {{ s.name }}
                </option>
              </select>
              <button
                v-if="def.penalty > 0"
                type="button"
                class="btn btn-soft"
                @click="sheet = { kind: 'penalty' }"
              >
                Penalti
              </button>
            </template>
            <button
              v-else
              type="button"
              class="btn btn-main"
              @click="sheet = { kind: 'manual' }"
            >
              <UIcon
                name="i-lucide-plus"
                class="size-4"
              /> Catat ronde
            </button>
            <button
              v-if="noHands"
              type="button"
              class="btn btn-soft"
              @click="sheet = { kind: 'setup' }"
            >
              <UIcon
                name="i-lucide-settings-2"
                class="size-4"
              /> Dealer dan aturan
            </button>
          </div>
        </section>
        <KitPanel title="Hand">
          <p
            v-if="!g.hands.length"
            class="text-sm text-ink/60"
          >
            Belum ada hand.
          </p>
          <ul class="divide-y divide-pos">
            <li
              v-for="h in g.hands"
              :key="h.id"
              class="py-2.5"
              :class="h.status === 'batal' ? 'opacity-45 line-through' : ''"
            >
              <div class="flex items-start gap-3">
                <span class="num font-bold w-8 text-ink/60">#{{ h.number }}</span>
                <div class="flex-1 min-w-0">
                  <p class="font-semibold">
                    {{ h.title }}
                    <KitPill
                      v-if="h.status === 'tunda'"
                      tone="gold"
                    >
                      menunggu
                    </KitPill>
                  </p>
                  <p
                    v-if="h.lines.length"
                    class="text-xs text-ink/70"
                  >
                    {{ h.lines.map(l => `${l.name} ${l.points}`).join(', ') }}{{ h.faan ? ` = ${h.faan} poin` : '' }}
                  </p>
                  <p class="text-xs text-ink/60 num">
                    {{ h.scores.map((v, i) => `${(g?.seats[i]?.name ?? '').split(' ')[0]} ${fmt(v)}`).join(' · ') }}, {{ jam(h.occurred_at) }} oleh {{ h.by || '-' }}
                  </p>
                </div>
                <div
                  v-if="h.status !== 'batal'"
                  class="flex gap-1"
                >
                  <button
                    v-if="h.status === 'tunda'"
                    type="button"
                    aria-label="Setujui"
                    class="btn btn-main !p-1.5"
                    @click="approve(h)"
                  >
                    <UIcon
                      name="i-lucide-check"
                      class="size-[15px]"
                    />
                  </button>
                  <button
                    v-if="h.kind === 'menang'"
                    type="button"
                    aria-label="Perbaiki"
                    class="btn btn-soft !p-1.5"
                    @click="sheet = { kind: 'hand', edit: h.id }"
                  >
                    <UIcon
                      name="i-lucide-pencil"
                      class="size-[15px]"
                    />
                  </button>
                  <button
                    type="button"
                    aria-label="Batalkan hand"
                    class="btn btn-soft !p-1.5 text-red-dot"
                    @click="voidHand(h)"
                  >
                    <UIcon
                      name="i-lucide-trash-2"
                      class="size-[15px]"
                    />
                  </button>
                </div>
              </div>
            </li>
          </ul>
        </KitPanel>
      </div>
      <aside class="space-y-4 lg:sticky lg:top-20">
        <KitPanel
          v-if="g.table?.code"
          title="Layar pemain"
        >
          <p class="text-sm">
            Pemain mencatat sendiri lewat QR meja. Staf bisa membantu dari sini.
          </p>
          <a
            class="btn btn-soft w-full mt-2"
            target="_blank"
            rel="noreferrer"
            :href="`/m/${g.table.code}`"
          >Buka halaman meja</a>
        </KitPanel>
        <KitPanel title="Riwayat perubahan">
          <template #right>
            <button
              type="button"
              class="btn btn-xs btn-line"
              @click="showLog = !showLog"
            >
              <UIcon
                name="i-lucide-scroll-text"
                class="size-3.5 align-[-2px]"
              /> {{ showLog ? 'Tutup' : 'Lihat' }}
            </button>
          </template>
          <ul
            v-if="showLog"
            class="text-xs space-y-1 max-h-96 overflow-y-auto"
          >
            <li
              v-for="l in g.log"
              :key="l.id"
            >
              <span class="num text-ink/60">{{ tanggal(l.occurred_at) }} {{ jam(l.occurred_at) }}</span> {{ l.message }} <span class="text-ink/60">{{ l.staff_name || l.nickname || '' }}</span>
            </li>
          </ul>
          <p
            v-else
            class="text-sm text-ink/60"
          >
            {{ g.log.length }} catatan. Semua perubahan skor tercatat dan tidak bisa dihapus.
          </p>
        </KitPanel>
      </aside>
    </div>

    <HandSheet
      v-if="sheet?.kind === 'hand'"
      ref="handRef"
      staff
      :game="g"
      @close="sheet = null"
      @save="record"
    />
    <SimpleSheets
      v-else-if="sheet"
      ref="smallRef"
      :kind="(sheet.kind as 'kong' | 'penalty' | 'manual' | 'setup')"
      :game="g"
      :seat="sheet.seat"
      :rules="rules"
      @close="sheet = null"
      @hand="record"
      @setup="saveSetup"
    />

    <KitModal
      v-if="seatEdit"
      :title="`Kursi ${seatEdit.seat + 1}`"
      @close="seatEdit = null"
    >
      <KitErr :msg="err" />
      <div class="space-y-3">
        <button
          type="button"
          class="btn btn-main w-full"
          @click="pick = true"
        >
          <UIcon
            name="i-lucide-user-plus"
            class="size-4"
          /> Pilih member
        </button>
        <div class="flex gap-2">
          <input
            v-model="guest"
            aria-label="Nama tamu"
            class="field"
            maxlength="20"
            placeholder="Atau nama tamu tanpa akun"
          >
          <button
            type="button"
            class="btn btn-soft"
            :disabled="guest.trim().length < 2"
            @click="seatTo({ guest_name: guest.trim() })"
          >
            Isi
          </button>
        </div>
        <button
          v-if="!seatEdit.empty"
          type="button"
          class="btn btn-soft w-full"
          @click="seatTo({})"
        >
          Kosongkan kursi
        </button>
        <p class="text-xs text-ink/60">
          Tamu tanpa akun tetap tercatat skornya di game ini, tapi tidak masuk peringkat.
        </p>
      </div>
      <MemberPicker
        v-if="pick"
        @close="pick = false"
        @pick="(m) => { pick = false; void seatTo({ member_id: m.id }) }"
      />
    </KitModal>
  </div>
  <KitSkel
    v-else
    kind="page"
  />
</template>
