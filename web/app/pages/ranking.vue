<script setup lang="ts">
import { durasi, seasonLabel } from '~/utils/format'

definePageMeta({ layout: 'player' })

/** Papan skor mengisi points/wins/best; papan jam bermain mengisi minutes. */
interface Row { member_id: number, nickname: string, avatar: string, points?: number, minutes?: number, games: number, wins?: number, best?: number, rank: number, playing: boolean }
interface Board { rule: string, board: string, boards: { key: string, label: string }[], rows: Row[], key?: string, min_games?: number, prizes?: string[], awards?: { rank?: number, place?: number, nickname: string, prize: string }[] }

const { member, memberLoaded, loadMember } = useSession()
const PERIODS = [['malam', 'Malam ini'], ['minggu', 'Minggu ini'], ['bulan', 'Bulan ini'], ['musim', 'Musim']] as const
const period = ref<'malam' | 'minggu' | 'bulan' | 'musim'>('minggu')
/** Kosong berarti aturan utama venue. */
const board = ref('')
const { get } = useApi()
const data = ref<Board | null>(null)
const isHours = computed(() => data.value?.board === 'jam')

async function load(): Promise<void> {
  const [p, b] = [period.value, board.value]
  const result = await get<Board>('/public/leaderboard', b ? { period: p, board: b } : { period: p })
  // Jawaban yang datang terlambat untuk pilihan lama diabaikan.
  if (p !== period.value || b !== board.value) {
    return
  }
  // Aturan yang dipilih tidak dimainkan di periode ini: kembali ke aturan utama.
  if (b && !result.boards.some(c => c.key === b)) {
    board.value = ''
    return
  }
  data.value = result
}
let timer: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  if (!memberLoaded.value) {
    await loadMember()
  }
  await load()
  timer = setInterval(load, 20000)
})
onBeforeUnmount(() => clearInterval(timer))
watch([period, board], load)
const fmt = (n: number): string => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
</script>

<template>
  <div class="pt-5">
    <h1 class="mt-4 text-4xl font-extrabold">
      Peringkat
    </h1>
    <p class="text-sm text-tile/80">
      {{ data?.rule }}. Hanya untuk peringkat, tanpa taruhan.
    </p>
    <div
      class="no-bar mt-4 flex gap-1 overflow-x-auto"
      role="tablist"
    >
      <button
        v-for="[k, l] in PERIODS"
        :key="k"
        role="tab"
        :aria-selected="period === k"
        class="whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold"
        :class="period === k ? 'bg-gold text-ink' : 'bg-felt-deep'"
        @click="period = k"
      >
        {{ l }}
      </button>
    </div>
    <div
      v-if="data"
      class="mt-2 flex flex-wrap gap-2"
      role="group"
      aria-label="Jenis peringkat"
    >
      <button
        v-for="c in data.boards"
        :key="c.key"
        type="button"
        class="min-h-11 rounded-xl border-2 px-3 text-sm font-semibold"
        :class="data.board === c.key ? 'border-gold bg-felt-deep text-gold' : 'border-tile/20 text-tile/80'"
        :aria-pressed="data.board === c.key"
        @click="board = c.key"
      >
        {{ c.label }}
      </button>
    </div>
    <section
      v-if="period === 'musim' && data?.key"
      class="tile mt-4 p-4"
    >
      <p class="text-sm font-semibold">
        Musim {{ seasonLabel(data.key) }}
      </p>
      <p class="text-sm">
        Juara musim butuh minimal {{ data.min_games }} game. Hadiah: {{ data.prizes?.filter(Boolean).join(', ') }}.
      </p>
      <ul
        v-if="data.awards?.length"
        class="mt-2 text-sm"
      >
        <li
          v-for="a in data.awards"
          :key="a.rank ?? a.place"
        >
          <b>Juara {{ a.rank ?? a.place }}</b> {{ a.nickname }}, {{ a.prize }}
        </li>
      </ul>
    </section>
    <ol
      v-if="data"
      class="mt-4 space-y-1"
    >
      <li
        v-for="r in data.rows"
        :key="r.member_id"
        class="flex items-center gap-3 rounded-xl px-2 py-2"
        :class="r.member_id === member?.id ? 'bg-gold/20' : ''"
      >
        <span
          class="num grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold"
          :class="r.rank === 1 ? 'bg-gold text-ink' : 'bg-felt-deep'"
        >{{ r.rank }}</span>
        <TileAvatar
          :id="r.avatar"
          :size="26"
        />
        <NuxtLink
          :to="`/p/${encodeURIComponent(r.nickname)}`"
          class="min-w-0 flex-1"
        >
          <b class="block truncate">{{ r.nickname }}<span
            v-if="r.playing"
            class="ml-1.5 inline-block size-2 rounded-full bg-gold align-middle"
            title="Sedang main"
          /></b>
          <span class="text-xs text-tile/70">{{ r.games }} game<template v-if="!isHours">, {{ r.wins }} menang<template v-if="r.best">, terbaik {{ r.best }} poin</template></template></span>
        </NuxtLink>
        <b class="num text-lg">{{ isHours ? durasi(r.minutes ?? 0) : fmt(Number(r.points)) }}</b>
      </li>
      <li
        v-if="!data.rows.length"
        class="py-3 text-sm text-tile/75"
      >
        {{ isHours ? 'Belum ada yang main di periode ini.' : 'Belum ada skor di periode ini.' }}
      </li>
    </ol>
  </div>
</template>
