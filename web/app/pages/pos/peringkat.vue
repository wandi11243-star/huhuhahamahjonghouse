<script setup lang="ts">
import { jam, tanggal } from '~/utils/format'

/**
 * Peringkat untuk pemilik: poin tiap member, reset poin, sembunyikan skor satu game, dan riwayat perubahannya.
 * Data game tidak pernah dihapus, jadi semua perubahan bisa dibatalkan.
 */
definePageMeta({ layout: 'pos', middleware: 'staff', roles: ['owner'] })

type Period = 'malam' | 'minggu' | 'bulan' | 'musim'
type Scope = 'malam' | 'semua'
interface Row { member_id: number, nickname: string, avatar: string, points: number, games: number, wins: number, rank: number }
interface Change {
  id: number
  kind: 'reset' | 'hide'
  scope: Scope | null
  member_id: number | null
  game_id: number | null
  reason: string
  created_at: string
  undone_at: string | null
  nickname: string | null
  staff_name: string | null
  undone_name: string | null
  game_at: string | null
  table_name: string | null
}
interface Overview { label: string, board: string, rule: string, boards: { key: string, label: string }[], rows: Row[], changes: Change[] }
interface MemberGame { game_id: number, started_at: string, table_name: string | null, hands: number, wins: number, points: number, counted: number, hidden_id: number | null }

const { get, post } = useApi()
const period = ref<Period>('malam')
const board = ref('')
const path = computed(() => `/pos/ranks?period=${period.value}${board.value ? `&board=${board.value}` : ''}`)
const { data, reload } = usePoll<Overview>(path, 30000)
const PERIODS = [['malam', 'Malam ini'], ['minggu', 'Minggu ini'], ['bulan', 'Bulan ini'], ['musim', 'Musim']] as const
const SCOPE_TEXT: Record<Scope, string> = { malam: 'Peringkat malam ini', semua: 'Semua peringkat (dari 0)' }
const err = ref('')
const busy = ref(false)

async function act(fn: () => Promise<unknown>): Promise<boolean> {
  err.value = ''
  busy.value = true
  try {
    await fn()
    await reload()
    return true
  }
  catch (e) {
    err.value = (e as Error).message
    return false
  }
  finally {
    busy.value = false
  }
}

// Reset: semua member atau satu member.
const resetFor = ref<{ scope: Scope, member: Row | null } | null>(null)
const reason = ref('')
function openReset(scope: Scope, member: Row | null = null): void {
  reason.value = ''
  resetFor.value = { scope, member }
}
async function doReset(): Promise<void> {
  const r = resetFor.value!
  if (await act(() => post('/pos/ranks/reset', { scope: r.scope, member_id: r.member?.member_id ?? null, reason: reason.value }))) {
    resetFor.value = null
  }
}

// Riwayat game satu member, dengan tombol sembunyikan atau tampilkan lagi.
const history = ref<{ row: Row, games: MemberGame[] | null } | null>(null)
async function loadHistory(row: Row): Promise<void> {
  history.value = { row, games: null }
  try {
    const r = await get<{ games: MemberGame[] }>(`/pos/ranks/members/${row.member_id}`, { period: period.value, ...(board.value ? { board: board.value } : {}) })
    if (history.value?.row.member_id === row.member_id) {
      history.value = { row, games: r.games }
    }
  }
  catch (e) {
    err.value = (e as Error).message
    history.value = null
  }
}
async function toggleGame(g: MemberGame): Promise<void> {
  const row = history.value!.row
  const ok = await act(() => (g.hidden_id
    ? post(`/pos/ranks/changes/${g.hidden_id}/undo`, {})
    : post('/pos/ranks/hide', { member_id: row.member_id, game_id: g.game_id, reason: 'Dihapus dari riwayat peringkat' })))
  if (ok) {
    await loadHistory(row)
  }
}

const undo = (c: Change) => act(() => post(`/pos/ranks/changes/${c.id}/undo`, {}))
function describe(c: Change): string {
  if (c.kind === 'hide') {
    return `Skor ${c.nickname ?? 'member'} di game ${c.table_name ?? ''} ${c.game_at ? tanggal(c.game_at) : ''} disembunyikan`.replace(/\s+/g, ' ')
  }
  const who = c.nickname ?? 'semua member'
  return c.scope === 'malam' ? `Reset malam ini untuk ${who}` : `Reset dari 0 untuk ${who}`
}
const fmt = (n: number): string => n.toLocaleString('id-ID')
</script>

<template>
  <div>
    <KitTitle sub="Lihat poin member, reset, dan hapus skor dari peringkat. Data game tetap tersimpan, jadi semua perubahan tercatat dan bisa dibatalkan.">
      Peringkat
    </KitTitle>
    <KitErr :msg="err" />
    <KitTabs
      v-model="period"
      :items="PERIODS"
    />
    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="field-box min-w-48">
        <span class="text-sm font-semibold">Aturan main</span>
        <select
          v-model="board"
          class="field"
        >
          <option value="">Aturan utama</option>
          <option
            v-for="b in data?.boards ?? []"
            :key="b.key"
            :value="b.key"
          >{{ b.label }}</option>
        </select>
      </label>
      <span class="flex-1" />
      <button
        type="button"
        class="btn btn-line"
        :disabled="busy"
        @click="openReset('malam')"
      >
        <UIcon name="i-lucide-moon" /> Reset malam ini
      </button>
      <button
        type="button"
        class="btn btn-danger"
        :disabled="busy"
        @click="openReset('semua')"
      >
        <UIcon name="i-lucide-rotate-ccw" /> Reset semua dari 0
      </button>
    </div>

    <KitSkel
      v-if="!data"
      kind="rows"
    />
    <template v-else>
      <section class="rounded-2xl bg-white p-4">
        <h2 class="font-display text-lg font-extrabold">
          {{ data.label }} · {{ data.rule }}
        </h2>
        <p class="mb-3 text-sm text-ink/60">
          {{ data.rows.length }} member punya poin. Total {{ fmt(data.rows.reduce((s, r) => s + r.points, 0)) }} poin terkumpul.
        </p>
        <KitEmpty v-if="!data.rows.length">
          Belum ada poin di peringkat ini.
        </KitEmpty>
        <ul
          v-else
          class="divide-y divide-pos"
        >
          <li
            v-for="r in data.rows"
            :key="r.member_id"
            class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2"
          >
            <b class="num w-6 text-right">{{ r.rank }}</b>
            <TileAvatar
              :id="r.avatar"
              :size="28"
            />
            <div class="min-w-0 flex-1">
              <p class="truncate font-semibold">
                {{ r.nickname }}
              </p>
              <p class="text-xs text-ink/60">
                {{ r.games }} game, {{ r.wins }} menang
              </p>
            </div>
            <b class="num text-lg">{{ fmt(r.points) }}</b>
            <div class="flex gap-1">
              <button
                type="button"
                class="btn btn-xs btn-line"
                @click="loadHistory(r)"
              >
                Riwayat
              </button>
              <button
                type="button"
                class="btn btn-xs btn-danger"
                :disabled="busy"
                @click="openReset(period === 'malam' ? 'malam' : 'semua', r)"
              >
                Reset
              </button>
            </div>
          </li>
        </ul>
      </section>

      <section class="mt-4 rounded-2xl bg-white p-4">
        <h2 class="font-display text-lg font-extrabold">
          Riwayat perubahan
        </h2>
        <p class="mb-3 text-sm text-ink/60">
          Setiap reset dan skor yang dihapus dari peringkat. Batalkan kalau salah, skornya dihitung lagi.
        </p>
        <KitEmpty v-if="!data.changes.length">
          Belum ada perubahan.
        </KitEmpty>
        <ul
          v-else
          class="divide-y divide-pos"
        >
          <li
            v-for="c in data.changes"
            :key="c.id"
            class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
          >
            <div class="min-w-0 flex-1">
              <p
                class="font-semibold"
                :class="{ 'text-ink/50 line-through': c.undone_at }"
              >
                {{ describe(c) }}
              </p>
              <p class="text-xs text-ink/60">
                {{ tanggal(c.created_at) }} {{ jam(c.created_at) }} oleh {{ c.staff_name ?? '-' }}<template v-if="c.reason">
                  · {{ c.reason }}
                </template>
              </p>
              <p
                v-if="c.undone_at"
                class="text-xs text-ink/60"
              >
                Dibatalkan {{ tanggal(c.undone_at) }} {{ jam(c.undone_at) }} oleh {{ c.undone_name ?? '-' }}
              </p>
            </div>
            <button
              v-if="!c.undone_at"
              type="button"
              class="btn btn-xs btn-line"
              :disabled="busy"
              @click="undo(c)"
            >
              Batalkan
            </button>
          </li>
        </ul>
      </section>
    </template>

    <KitModal
      v-if="resetFor"
      :title="resetFor.member ? `Reset poin ${resetFor.member.nickname}?` : resetFor.scope === 'malam' ? 'Reset peringkat malam ini?' : 'Reset semua peringkat dari 0?'"
      @close="resetFor = null"
    >
      <div
        v-if="resetFor.member"
        class="mb-3 grid grid-cols-2 gap-2"
        role="group"
        aria-label="Bagian yang direset"
      >
        <button
          v-for="s in (['malam', 'semua'] as const)"
          :key="s"
          type="button"
          class="btn btn-sm"
          :class="resetFor.scope === s ? 'btn-main' : 'btn-soft'"
          :aria-pressed="resetFor.scope === s"
          @click="resetFor.scope = s"
        >
          {{ s === 'malam' ? 'Malam ini' : 'Dari 0' }}
        </button>
      </div>
      <p class="mb-2 text-sm">
        {{ SCOPE_TEXT[resetFor.scope] }} mulai dari 0 untuk {{ resetFor.member ? resetFor.member.nickname : 'semua member' }}.
        {{ resetFor.scope === 'malam' ? 'Peringkat minggu, bulan, dan musim tidak berubah.' : 'Skor sebelum sekarang tidak dihitung lagi di peringkat mana pun.' }}
        Data game tetap tersimpan dan reset ini bisa dibatalkan di Riwayat perubahan.
      </p>
      <input
        v-model="reason"
        aria-label="Alasan"
        class="field"
        placeholder="Alasan, misalnya mulai turnamen baru"
      >
      <button
        type="button"
        class="btn btn-red mt-3 w-full"
        :disabled="busy"
        @click="doReset"
      >
        Reset sekarang
      </button>
    </KitModal>

    <KitModal
      v-if="history"
      wide
      :title="`Riwayat ${history.row.nickname}`"
      @close="history = null"
    >
      <p class="mb-3 text-sm text-ink/70">
        Game di {{ data?.label.toLowerCase() }}. Hapus untuk mengeluarkan skor game itu dari peringkat. Bisa ditampilkan lagi kapan saja.
      </p>
      <KitSkel
        v-if="!history.games"
        :count="3"
      />
      <KitEmpty v-else-if="!history.games.length">
        Tidak ada game di periode ini.
      </KitEmpty>
      <ul
        v-else
        class="divide-y divide-pos"
      >
        <li
          v-for="g in history.games"
          :key="g.game_id"
          class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
        >
          <div class="min-w-0 flex-1">
            <p class="font-semibold">
              {{ g.table_name ?? 'Meja' }} · {{ tanggal(g.started_at) }} {{ jam(g.started_at) }}
            </p>
            <p class="text-xs text-ink/60">
              {{ g.hands }} hand, {{ g.wins }} menang<template v-if="g.counted !== g.points">
                · dihitung {{ fmt(g.counted) }}
              </template>
            </p>
          </div>
          <b
            class="num"
            :class="{ 'text-ink/40 line-through': g.hidden_id }"
          >{{ fmt(g.points) }}</b>
          <button
            type="button"
            class="btn btn-xs"
            :class="g.hidden_id ? 'btn-line' : 'btn-danger'"
            :disabled="busy"
            @click="toggleGame(g)"
          >
            {{ g.hidden_id ? 'Tampilkan lagi' : 'Hapus' }}
          </button>
        </li>
      </ul>
    </KitModal>
  </div>
</template>
