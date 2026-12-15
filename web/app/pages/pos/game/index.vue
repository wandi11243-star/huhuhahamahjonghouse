<script setup lang="ts">
import { jam, tanggal } from '~/utils/format'
import { RULESETS } from '~/utils/mahjong'

definePageMeta({ layout: 'pos', middleware: 'staff' })

interface Game { id: number, table_id: number | null, table_name: string | null, status: 'main' | 'selesai' | 'batal', ruleset: string, event_id: number | null, started_at: string, hands: number, players: string[] }
interface Pending { id: number, game_id: number, number: number, faan: number | null, occurred_at: string, table_name: string | null, recorder: string | null, lines: string[] }

const { post } = useApi()
const tab = ref<'main' | 'hari' | 'tunda'>('main')
const { data: games, reload } = usePoll<Game[]>(() => (tab.value === 'hari' ? '/pos/games' : '/pos/games?status=main'), 8000)
const { data: checks, reload: reloadChecks } = usePoll<{ pending: Pending[] }>('/pos/checks/game', 15000)
const { data: board } = usePoll<{ tables: { id: number, name: string, session_id: number | null, game: unknown }[] }>('/pos/tables', 15000)
const noGame = computed(() => (board.value?.tables ?? []).filter(t => t.session_id && !t.game))
const err = ref('')
const tabs = computed(() => [['main', 'Sedang main'], ['hari', 'Riwayat'], ['tunda', `Perlu disetujui${checks.value?.pending.length ? ` (${checks.value.pending.length})` : ''}`]] as const)

async function act(fn: () => Promise<unknown>): Promise<void> {
  err.value = ''
  try {
    await fn()
    await Promise.all([reload(), reloadChecks()])
  }
  catch (e) {
    err.value = (e as Error).message
  }
}
const openGame = (t: { id: number }) => act(async () => {
  const g = await post<{ id: number }>(`/pos/tables/${t.id}/game`)
  await navigateTo(`/pos/game/${g.id}`)
})
const approve = (h: Pending) => act(() => post(`/pos/hands/${h.id}/approve`))
const reject = (h: Pending) => act(() => post(`/pos/hands/${h.id}/void`, { reason: 'Ditolak saat dicek' }))
</script>

<template>
  <div>
    <KitTitle sub="Skor hanya untuk peringkat. Tidak terhubung ke uang, deposit, atau poin belanja.">
      Game &amp; skor
    </KitTitle>
    <KitErr :msg="err" />
    <KitTabs
      v-model="tab"
      class="mb-4"
      :items="tabs"
    />
    <div
      v-if="tab === 'tunda'"
      class="space-y-2"
    >
      <KitEmpty v-if="!checks?.pending.length">
        Tidak ada hand besar yang menunggu.
      </KitEmpty>
      <div
        v-for="h in checks?.pending ?? []"
        :key="h.id"
        class="bg-white rounded-2xl p-4 flex flex-wrap gap-3 items-center"
      >
        <b class="font-display text-4xl num text-felt">{{ h.faan }}</b>
        <div class="flex-1 min-w-48">
          <p class="font-bold">
            {{ h.table_name || 'Tanpa meja' }}, hand #{{ h.number }}
          </p>
          <p class="text-sm text-ink/70">
            {{ h.lines.join(', ') }}
          </p>
          <p class="text-xs text-ink/60">
            Dicatat {{ h.recorder || 'staf' }} {{ jam(h.occurred_at) }}
          </p>
        </div>
        <NuxtLink
          :to="`/pos/game/${h.game_id}`"
          class="btn btn-soft py-1.5"
        >
          Lihat game
        </NuxtLink>
        <button
          type="button"
          class="btn btn-main py-1.5"
          @click="approve(h)"
        >
          <UIcon
            name="i-lucide-check"
            class="size-[15px]"
          /> Setujui
        </button>
        <button
          type="button"
          class="btn btn-soft py-1.5"
          @click="reject(h)"
        >
          Tolak
        </button>
      </div>
      <p class="text-xs text-ink/60">
        Hand dengan poin sangat tinggi yang dicatat pemain dari HP ditahan dulu supaya peringkat tidak bisa diakali. Cek ubinnya di meja, lalu setujui.
      </p>
    </div>
    <template v-else>
      <section
        v-if="tab === 'main' && noGame.length"
        class="mb-4 rounded-2xl bg-white p-3 flex flex-wrap gap-2 items-center"
      >
        <span class="text-sm font-semibold">Meja jalan tanpa skor:</span>
        <button
          v-for="t in noGame"
          :key="t.id"
          type="button"
          class="btn btn-soft py-1.5"
          @click="openGame(t)"
        >
          <UIcon
            name="i-lucide-play"
            class="size-3.5"
          /> {{ t.name }}
        </button>
      </section>
      <KitSkel
        v-if="!games"
        kind="cards"
        :count="4"
      />
      <KitEmpty v-if="games && !games.length">
        {{ tab === 'main' ? 'Belum ada game berjalan. Pemain bisa mulai dengan scan QR di meja, atau staf membuat dari meja yang sedang jalan.' : 'Belum ada game.' }}
      </KitEmpty>
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        <NuxtLink
          v-for="g in games ?? []"
          :key="g.id"
          :to="`/pos/game/${g.id}`"
          class="rounded-2xl p-4"
          :class="g.status === 'main' ? 'bg-felt text-tile' : 'bg-white'"
        >
          <div class="flex justify-between items-start">
            <h2 class="text-2xl font-extrabold">
              {{ g.table_name || 'Tanpa meja' }}
            </h2>
            <KitPill :tone="g.status === 'main' ? 'gold' : 'soft'">
              {{ g.status === 'main' ? 'Main' : 'Selesai' }}
            </KitPill>
          </div>
          <p class="text-sm opacity-80">
            {{ RULESETS[g.ruleset]?.name ?? g.ruleset }}, {{ g.hands }} hand, mulai {{ tanggal(g.started_at) }} {{ jam(g.started_at) }}{{ g.event_id ? ', acara' : '' }}
          </p>
          <p class="text-sm mt-2 truncate">
            {{ g.players.join(', ') || 'Belum ada pemain' }}
          </p>
        </NuxtLink>
      </div>
    </template>
    <p class="text-sm mt-6">
      <button
        type="button"
        class="btn btn-sm btn-line"
        @click="reload"
      >
        Muat ulang
      </button>
    </p>
  </div>
</template>
