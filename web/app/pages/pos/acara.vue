<script setup lang="ts">
import { parseServerTime } from '~/utils/format'
import { RETIRED_RULES, RULESETS } from '~/utils/mahjong'

definePageMeta({ layout: 'pos', middleware: 'staff' })

interface EventRow { id: number, kind: string, name: string, starts_at: string, status: string, players: number, max_players: number, rounds: number, rounds_done: number, prize: string }
interface EventPlayer { member_id: number, nickname: string, avatar: string | null, phone?: string | null, status: string }
interface RoundTable { id: number, status: string, table_name: string | null, hands: number, seats: { seat: number, nickname: string | null, points: number }[] }
interface EventRound { number: number, status?: string, tables: RoundTable[] }
interface Standing { member_id: number, nickname: string, avatar: string | null, points: number, wins: number, best: number, games: number, rank: number }
interface EventDetail {
  id: number
  kind: string
  name: string
  starts_at: string
  status: string
  ruleset: string
  max_players: number
  hands_per_round: number
  prize: string
  note: string
  public_signup: number | boolean
  table_ids: number[]
  round_count: number
  players: EventPlayer[]
  rounds: EventRound[]
  standing: Standing[]
  counts: { daftar: number, hadir: number }
  rule: string
}
interface Form { id?: number, kind: string, name: string, date: string, time: string, ruleset: string, rounds: number, hands_per_round: number, max_players: number, table_ids: number[], prize: string, public_signup: boolean, note: string }

const STATUS: Record<string, [string, 'soft' | 'gold' | 'red']> = { draf: ['Draf', 'soft'], daftar: ['Pendaftaran', 'gold'], main: ['Berjalan', 'red'], selesai: ['Selesai', 'soft'] }
const when = (v: string) => new Date(parseServerTime(v)).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
const fmt = (n: number) => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
const wib = (v: string) => new Date(parseServerTime(v) + 7 * 3600e3).toISOString()

const route = useRoute()
const router = useRouter()
const { get, post } = useApi()
const { staff } = useSession()
const isOwner = computed(() => staff.value?.role === 'owner')
const id = computed(() => Number(route.query.id) || 0)
const { data: list, reload: reloadList } = usePoll<EventRow[]>('/pos/events', 20000)
const { data: e, reload } = usePoll<EventDetail | null>(() => (id.value ? `/pos/events/${id.value}` : ''), 10000)
const tables = ref<{ id: number, name: string }[]>([])
const err = ref('')
const edit = ref<Form | null>(null)
const pick = ref(false)

/** Aturan yang dinyalakan pemilik, dan aturan utama sebagai pilihan awal. */
const ruleOn = ref<string[]>(Object.keys(RULESETS).filter(k => !RETIRED_RULES.includes(k)))
const mainRule = ref('orama108')
const ruleChoices = computed(() => Object.entries(RULESETS).filter(([k]) => ruleOn.value.includes(k) || k === edit.value?.ruleset))
onMounted(async () => {
  tables.value = (await get<{ tables: { id: number, name: string }[] }>('/pos/tables').catch(() => ({ tables: [] }))).tables
  const r = await get<{ main: string, rules: { key: string }[] }>('/public/rules').catch(() => null)
  if (r) {
    ruleOn.value = r.rules.map(x => x.key)
    mainRule.value = r.main
  }
})

function blank(): Form {
  const d = new Date(Date.now() + 7 * 864e5 + 7 * 3600e3).toISOString()
  return { kind: 'turnamen', name: '', date: d.slice(0, 10), time: '19:00', ruleset: mainRule.value, rounds: 3, hands_per_round: 8, max_players: 16, table_ids: [], prize: '', public_signup: true, note: '' }
}
function editEvent(x: EventDetail): void {
  const w = wib(x.starts_at)
  edit.value = { id: x.id, kind: x.kind, name: x.name, date: w.slice(0, 10), time: w.slice(11, 16), ruleset: x.ruleset, rounds: x.round_count, hands_per_round: x.hands_per_round, max_players: x.max_players, table_ids: [...x.table_ids], prize: x.prize, public_signup: Boolean(x.public_signup), note: x.note }
}
function toggleTable(tid: number): void {
  const f = edit.value
  if (f) {
    f.table_ids = f.table_ids.includes(tid) ? f.table_ids.filter(x => x !== tid) : [...f.table_ids, tid]
  }
}
async function act(fn: () => Promise<unknown>): Promise<boolean> {
  err.value = ''
  try {
    await fn()
    await Promise.all([reloadList(), id.value ? reload() : Promise.resolve()])
    return true
  }
  catch (x) {
    err.value = (x as Error).message
    return false
  }
}
async function save(): Promise<void> {
  const f = edit.value
  if (f && await act(() => post('/pos/events', { ...f, rounds: Number(f.rounds), hands_per_round: Number(f.hands_per_round), max_players: Number(f.max_players), prize: f.prize || undefined, note: f.note || undefined }))) {
    edit.value = null
  }
}
const setStatus = (s: string) => act(() => post(`/pos/events/${id.value}/status`, { status: s }))
const player = (mid: number, st: string) => act(() => post(`/pos/events/${id.value}/players`, { member_id: mid, status: st }))
const draw = () => act(() => post(`/pos/events/${id.value}/round`))
const finish = () => act(() => post(`/pos/events/${id.value}/round/finish`))
const live = computed(() => e.value?.rounds.find(r => r.status === 'main' || r.tables.some(t => t.status === 'main')) ?? null)
const done = computed(() => e.value?.rounds.length ?? 0)
const show = (eid: number | null) => router.push({ query: eid ? { id: eid } : {} })
</script>

<template>
  <div>
    <template v-if="!id">
      <KitTitle sub="Turnamen dengan undian meja per ronde, atau main bareng komunitas. Hadiah hanya barang atau pengalaman, bukan uang.">
        Acara
        <template
          v-if="isOwner"
          #right
        >
          <button
            type="button"
            class="btn btn-main"
            @click="edit = blank()"
          >
            <UIcon
              name="i-lucide-calendar-plus"
              class="size-4"
            /> Acara baru
          </button>
        </template>
      </KitTitle>
      <KitErr :msg="err" />
      <KitSkel
        v-if="!list"
        :count="4"
      />
      <KitEmpty v-if="list && !list.length">
        Belum ada acara. Turnamen bulanan biasanya jadi alasan member datang lagi.
        <template
          v-if="isOwner"
          #action
        >
          <button
            type="button"
            class="btn btn-main"
            @click="edit = blank()"
          >
            Buat acara pertama
          </button>
        </template>
      </KitEmpty>
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        <button
          v-for="x in list ?? []"
          :key="x.id"
          type="button"
          class="bg-white rounded-2xl p-4 block text-left hover:shadow-[0_3px_0_var(--color-line)]"
          @click="show(x.id)"
        >
          <div class="flex justify-between gap-2">
            <span class="text-xs font-semibold text-felt">{{ x.kind === 'turnamen' ? 'Turnamen' : 'Main bareng' }}</span>
            <KitPill :tone="STATUS[x.status]?.[1] ?? 'soft'">
              {{ STATUS[x.status]?.[0] ?? x.status }}
            </KitPill>
          </div>
          <h2 class="text-xl font-extrabold leading-tight mt-1">
            {{ x.name }}
          </h2>
          <p class="text-sm text-ink/70">
            {{ when(x.starts_at) }}
          </p>
          <p class="text-sm mt-2">
            <b class="num">{{ x.players }}</b>/{{ x.max_players }} pemain, ronde {{ x.rounds_done }}/{{ x.rounds }}
          </p>
        </button>
      </div>
    </template>

    <template v-else-if="e">
      <KitTitle>
        {{ e.name }}
        <template #sub>
          <span class="flex flex-wrap gap-1.5 items-center">
            <KitPill :tone="STATUS[e.status]?.[1] ?? 'soft'">{{ STATUS[e.status]?.[0] ?? e.status }}</KitPill>
            <span>{{ when(e.starts_at) }}, {{ e.rule }}, {{ e.round_count }} ronde × {{ e.hands_per_round }} hand{{ e.prize ? `, hadiah ${e.prize}` : '' }}</span>
          </span>
        </template>
        <template #right>
          <button
            type="button"
            class="btn btn-soft"
            @click="show(null)"
          >
            <UIcon
              name="i-lucide-arrow-left"
              class="size-4"
            /> Semua acara
          </button>
          <a
            class="btn btn-soft"
            :href="`/acara/${e.id}`"
            target="_blank"
            rel="noreferrer"
          >
            <UIcon
              name="i-lucide-external-link"
              class="size-4"
            /> Halaman publik
          </a>
          <button
            v-if="isOwner && e.status !== 'selesai'"
            type="button"
            class="btn btn-soft"
            @click="editEvent(e)"
          >
            Ubah
          </button>
        </template>
      </KitTitle>
      <KitErr :msg="err" />
      <section
        v-if="isOwner"
        class="mb-4 bg-white rounded-2xl p-4 flex flex-wrap gap-2 items-center"
      >
        <button
          v-if="e.status === 'draf'"
          type="button"
          class="btn btn-main"
          @click="setStatus('daftar')"
        >
          Buka pendaftaran
        </button>
        <button
          v-if="(e.status === 'daftar' || e.status === 'main') && !live && done < e.round_count"
          type="button"
          class="btn btn-main"
          @click="draw"
        >
          <UIcon
            name="i-lucide-shuffle"
            class="size-4"
          /> Undi meja ronde {{ done + 1 }}
        </button>
        <button
          v-if="live"
          type="button"
          class="btn btn-gold"
          @click="finish"
        >
          <UIcon
            name="i-lucide-check"
            class="size-4"
          /> Selesaikan ronde {{ live.number }}
        </button>
        <button
          v-if="e.status !== 'selesai' && done > 0 && !live"
          type="button"
          class="btn btn-soft"
          @click="setStatus('selesai')"
        >
          Tutup acara
        </button>
        <span class="text-sm text-ink/70 ml-auto">{{ e.counts.hadir }} hadir dari {{ e.counts.daftar }} terdaftar. Undian butuh pemain hadir kelipatan 4 dan {{ Math.max(1, Math.ceil(e.counts.hadir / 4)) }} meja.</span>
      </section>
      <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
        <div class="space-y-4">
          <KitPanel
            v-if="e.standing.length"
            title="Klasemen"
          >
            <ol class="divide-y divide-pos">
              <li
                v-for="r in e.standing"
                :key="r.member_id"
                class="flex items-center gap-3 py-2"
              >
                <b
                  class="size-8 rounded-full grid place-items-center num"
                  :class="r.rank === 1 ? 'bg-gold' : 'bg-pos'"
                >{{ r.rank }}</b>
                <TileAvatar
                  :id="r.avatar ?? undefined"
                  :size="24"
                />
                <span class="flex-1">{{ r.nickname }}<span class="block text-xs text-ink/60">{{ r.games }} game, {{ r.wins }} menang{{ r.best ? `, terbaik ${r.best}` : '' }}</span></span>
                <b class="num text-lg">{{ fmt(r.points) }}</b>
              </li>
            </ol>
          </KitPanel>
          <KitPanel
            v-for="r in e.rounds"
            :key="r.number"
            :title="`Ronde ${r.number}`"
          >
            <template #right>
              <KitPill :tone="live?.number === r.number ? 'red' : 'soft'">
                {{ live?.number === r.number ? 'Berjalan' : 'Selesai' }}
              </KitPill>
            </template>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <NuxtLink
                v-for="t in r.tables"
                :key="t.id"
                :to="`/pos/game/${t.id}`"
                class="rounded-xl bg-pos p-3 block"
              >
                <p class="font-bold">
                  {{ t.table_name }} <span class="font-normal text-xs text-ink/60">{{ t.hands }}/{{ e.hands_per_round }} hand</span>
                </p>
                <ul class="text-sm">
                  <li
                    v-for="s in t.seats"
                    :key="s.seat"
                    class="flex justify-between"
                  >
                    <span>{{ s.nickname }}</span><b class="num">{{ fmt(s.points) }}</b>
                  </li>
                </ul>
              </NuxtLink>
            </div>
          </KitPanel>
          <KitEmpty v-if="!e.rounds.length">
            Belum ada ronde. Tandai pemain yang hadir, lalu undi meja.
          </KitEmpty>
        </div>
        <aside class="bg-white rounded-2xl p-4 lg:sticky lg:top-20">
          <div class="flex justify-between items-center mb-2">
            <h2 class="font-bold text-lg">
              Pemain
            </h2>
            <button
              type="button"
              class="btn btn-soft py-1.5 text-sm"
              @click="pick = true"
            >
              <UIcon
                name="i-lucide-user-plus"
                class="size-[15px]"
              /> Tambah
            </button>
          </div>
          <ul class="divide-y divide-pos max-h-[60vh] overflow-y-auto">
            <li
              v-for="p in e.players"
              :key="p.member_id"
              class="py-2 flex items-center gap-2"
              :class="p.status === 'batal' ? 'opacity-45' : ''"
            >
              <TileAvatar
                :id="p.avatar ?? undefined"
                :size="22"
              />
              <span class="flex-1 text-sm truncate">{{ p.nickname }}<span
                v-if="p.phone"
                class="block text-xs text-ink/60 num"
              >{{ p.phone }}</span></span>
              <button
                v-if="p.status === 'daftar'"
                type="button"
                class="btn btn-main py-1 px-2.5 text-xs"
                @click="player(p.member_id, 'hadir')"
              >
                Hadir
              </button>
              <KitPill
                v-if="p.status === 'hadir'"
                tone="green"
              >
                hadir
              </KitPill>
              <button
                type="button"
                class="btn btn-xs btn-line"
                @click="player(p.member_id, p.status !== 'batal' ? 'batal' : 'daftar')"
              >
                {{ p.status !== 'batal' ? 'Batal' : 'Daftarkan' }}
              </button>
            </li>
          </ul>
          <p
            v-if="!e.players.length"
            class="text-sm text-ink/60"
          >
            Belum ada pendaftar.
          </p>
        </aside>
      </div>
      <MemberPicker
        v-if="pick"
        @close="pick = false"
        @pick="(m) => { pick = false; void player(m.id, 'hadir') }"
      />
    </template>

    <KitModal
      v-if="edit"
      :title="edit.id ? 'Ubah acara' : 'Acara baru'"
      wide
      @close="edit = null"
    >
      <KitErr :msg="err" />
      <div class="space-y-3">
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="[k, l, s] in [['turnamen', 'Turnamen', 'Undian meja, klasemen'], ['komunitas', 'Main bareng', 'Santai, tetap tercatat']]"
            :key="k"
            type="button"
            class="rounded-xl p-3 text-left border-2"
            :class="edit.kind === k ? 'border-felt bg-felt text-tile' : 'border-pos'"
            @click="edit.kind = k!"
          >
            <b class="block">{{ l }}</b><span class="text-xs opacity-80">{{ s }}</span>
          </button>
        </div>
        <KitField label="Nama acara">
          <input
            v-model="edit.name"
            class="field"
            placeholder="Misalnya Huhu Haha Cup Desember"
          >
        </KitField>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
          <KitField label="Ronde">
            <input
              v-model.number="edit.rounds"
              class="field num"
              inputmode="numeric"
            >
          </KitField>
          <KitField label="Hand per ronde">
            <input
              v-model.number="edit.hands_per_round"
              class="field num"
              inputmode="numeric"
            >
          </KitField>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <KitField label="Aturan">
            <select
              v-model="edit.ruleset"
              class="field"
            >
              <option
                v-for="[k, r] in ruleChoices"
                :key="k"
                :value="k"
              >
                {{ r.name }}
              </option>
            </select>
          </KitField>
          <KitField
            label="Kuota pemain"
            hint="Kelipatan 4 supaya semua meja penuh"
          >
            <input
              v-model.number="edit.max_players"
              class="field num"
              inputmode="numeric"
            >
          </KitField>
        </div>
        <KitField label="Meja yang dipakai">
          <div class="flex flex-wrap gap-2">
            <button
              v-for="t in tables"
              :key="t.id"
              type="button"
              class="rounded-full px-3 py-1.5 text-sm font-semibold border-2"
              :class="edit.table_ids.includes(t.id) ? 'border-felt bg-felt text-tile' : 'border-pos'"
              @click="toggleTable(t.id)"
            >
              {{ t.name }}
            </button>
          </div>
        </KitField>
        <KitField
          label="Hadiah"
          hint="Trofi, medali, kaus, atau pengalaman. Uang, voucher, dan saldo ditolak sistem."
        >
          <input
            v-model="edit.prize"
            class="field"
            placeholder="Trofi dan kaus juara"
          >
        </KitField>
        <KitField label="Catatan untuk peserta">
          <input
            v-model="edit.note"
            class="field"
          >
        </KitField>
        <label class="flex gap-2 text-sm"><input
          v-model="edit.public_signup"
          type="checkbox"
        > Member bisa daftar sendiri dari HP</label>
        <button
          type="button"
          class="btn btn-main w-full"
          :disabled="edit.name.length < 3"
          @click="save"
        >
          Simpan acara
        </button>
      </div>
    </KitModal>
  </div>
</template>
