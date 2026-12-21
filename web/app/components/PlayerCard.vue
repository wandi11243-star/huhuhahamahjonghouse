<script setup lang="ts">
import { parseServerTime, seasonLabel } from '~/utils/format'

interface HistoryRow { id: number, table_name: string | null, hands: number, wins: number, started_at: string, ended_at: string | null, points: number, ruleset: string }
export interface Card {
  history?: HistoryRow[]
  history_total?: number
  history_page?: number
  nickname: string
  avatar: string
  since: string
  play: { sessions: number, total_min: number, longest_min: number }
  live?: { tables: number, playing: number, free_seats: number } | null
  form: string[]
  life: { points: number, games: number, wins: number, hands: number }
  week: { rank: number } | null
  season: { rank: number } | null
  win_rate: number
  best_hands?: { faan: number, lines: string[], tiles?: string[] | null }[]
  awards: { season: string, place: number, prize: string }[]
}

const props = defineProps<{ card: Card, editable?: boolean, compact?: boolean }>()
const { get } = useApi()
const older = ref<Card | null>(null)
const loading = ref(false)
const failure = ref('')
const history = computed(() => older.value ?? props.card)
const page = computed(() => history.value.history_page ?? 1)
const pages = computed(() => Math.ceil((history.value.history_total ?? 0) / 20))
watch(() => props.card.nickname, () => {
  older.value = null
  failure.value = ''
})
async function changePage(next: number): Promise<void> {
  if (loading.value) return
  const nickname = props.card.nickname
  failure.value = ''
  loading.value = true
  try {
    const result = next === 1 ? null : await get<Card>(`/public/player/${encodeURIComponent(nickname)}`, { page: next })
    if (nickname === props.card.nickname) older.value = result
  }
  catch {
    failure.value = 'Riwayat belum bisa dimuat. Coba lagi.'
  }
  finally {
    loading.value = false
  }
}
defineEmits<{ avatar: [] }>()

/** Hasil per game: kelas warna, ikon, kata, dan penjelasan. M = ada hand yang dimenangkan di game itu. */
const FORM: Record<string, [string, string, string, string]> = {
  M: ['bg-jade text-white', 'i-lucide-trophy', 'Menang', 'Menang minimal satu hand di game ini'],
  K: ['bg-red-dot/10 text-red-dot ring-1 ring-inset ring-red-dot/30', 'i-lucide-x', 'Kalah', 'Tidak menang satu hand pun di game ini'],
  S: ['bg-[var(--tema-soft)] text-ink', 'i-lucide-minus', 'Seri', 'Seri'],
}
const jamMain = (min: number): string => `${Math.floor(min / 60)}j ${String(min % 60).padStart(2, '0')}m`
const since = (v: string): string => new Date(v.includes('T') ? v : `${v.replace(' ', 'T')}Z`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })
</script>

<template>
  <div>
    <section
      v-if="!compact"
      class="pt-3 text-center"
    >
      <button
        v-if="editable"
        aria-label="Ganti ubin"
        class="active:translate-y-0.5"
        @click="$emit('avatar')"
      >
        <TileAvatar
          :id="card.avatar"
          :size="108"
        />
      </button>
      <TileAvatar
        v-else
        :id="card.avatar"
        :size="108"
      />
      <h2 class="mt-5 text-4xl font-extrabold">
        {{ card.nickname }}
      </h2>
      <p class="text-sm text-tile/80">
        Member sejak {{ since(card.since) }}, {{ card.play.sessions }} sesi meja
      </p>
    </section>

    <div
      class="panel px-4 py-3 text-sm"
      :class="compact ? '' : 'mt-4'"
    >
      <p v-if="!card.live?.tables">
        Belum ada meja yang jalan.
      </p>
      <p v-else>
        <b>{{ card.live.playing }} orang main</b> di {{ card.live.tables }} meja<span v-if="card.live.free_seats > 0">, {{ card.live.free_seats }} kursi kosong</span>
      </p>
    </div>

    <section class="mt-3 panel px-4 py-3">
      <div class="flex items-baseline justify-between gap-2">
        <span class="text-sm font-semibold">5 game terakhir</span>
        <span
          v-if="card.form.length"
          class="text-xs text-tile/75"
        >{{ card.form.filter(f => f === 'M').length }} menang, {{ card.form.filter(f => f === 'K').length }} kalah</span>
      </div>
      <ol
        v-if="card.form.length"
        class="mt-2 grid grid-cols-5 gap-1.5"
      >
        <li
          v-for="(f, i) in card.form"
          :key="i"
          class="text-center"
        >
          <span
            :title="FORM[f]?.[3]"
            class="flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-xs font-bold"
            :class="FORM[f]?.[0]"
          >
            <UIcon
              :name="FORM[f]?.[1] ?? 'i-lucide-minus'"
              class="size-5"
            />
            {{ FORM[f]?.[2] ?? f }}
          </span>
          <span
            class="mt-0.5 block text-[11px] leading-tight text-tile/70"
          >{{ i === 0 ? 'Terbaru' : '' }}&nbsp;</span>
        </li>
      </ol>
      <p
        v-else
        class="mt-1 text-sm text-tile/75"
      >
        Belum ada game
      </p>
    </section>

    <details
      v-if="card.history"
      class="panel mt-3 px-4 py-3"
      open
    >
      <summary class="cursor-pointer py-1 font-bold">
        Riwayat semua game ({{ card.history_total ?? card.history.length }})
      </summary>
      <p
        v-if="!history.history?.length"
        class="mt-2 text-sm"
      >
        Belum ada game dengan skor tercatat.
      </p>
      <ul class="divide-y divide-[var(--tema-line)]">
        <li
          v-for="h in history.history"
          :key="h.id"
          class="flex items-center justify-between gap-3 py-3"
        >
          <div class="min-w-0 text-sm">
            <b>{{ h.table_name || 'Acara' }}</b> &middot; {{ h.hands }} hand, {{ h.wins }} menang
            <p class="mt-1 text-xs text-tile/75">
              {{ new Date(parseServerTime(h.started_at)).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }) }} WIB
              {{ h.ended_at ? '' : ' - Berlangsung' }}
            </p>
          </div>
          <b class="num shrink-0 text-lg">{{ fmtPoin(Number(h.points)) }}</b>
        </li>
      </ul>
      <p
        v-if="failure"
        role="alert"
      >
        {{ failure }}
      </p>
      <div
        v-if="pages > 1"
        class="mt-2 flex items-center justify-between gap-2"
      >
        <button
          type="button"
          class="btn btn-sm btn-ghost"
          :disabled="loading || page <= 1"
          @click="changePage(page - 1)"
        >
          Sebelumnya
        </button>
        <span class="text-xs">{{ loading ? 'Memuat...' : `${page} / ${pages}` }}</span>
        <button
          type="button"
          class="btn btn-sm btn-ghost"
          :disabled="loading || page >= pages"
          @click="changePage(page + 1)"
        >
          Berikutnya
        </button>
      </div>
    </details>

    <section class="mt-5 grid grid-cols-2 gap-4">
      <div class="tile col-span-2 flex items-end justify-between p-4">
        <div>
          <p class="text-sm font-semibold">
            Total skor peringkat
          </p>
          <p class="num mt-1 font-display text-6xl font-extrabold leading-none">
            {{ (card.life.points > 0 ? '+' : '') + card.life.points.toLocaleString('id-ID') }}
          </p>
        </div>
        <div class="text-right text-sm">
          <p>Minggu ini <b class="num">{{ card.week ? `#${card.week.rank}` : '-' }}</b></p>
          <p>Musim ini <b class="num">{{ card.season ? `#${card.season.rank}` : '-' }}</b></p>
        </div>
      </div>
      <div class="panel p-4">
        <b class="num block whitespace-nowrap font-display text-2xl">{{ jamMain(card.play.total_min) }}</b>
        <span class="text-sm">Total waktu main</span>
        <span class="block text-xs text-tile/75">Terlama {{ jamMain(card.play.longest_min) }}</span>
      </div>
      <div class="panel p-4">
        <b class="num block font-display text-2xl">{{ card.life.games || 0 }}</b>
        <span class="text-sm">Game dimainkan</span>
        <span class="block text-xs text-tile/75">{{ card.life.wins }} menang dari {{ card.life.hands || 0 }} hand ({{ card.win_rate }}%)</span>
      </div>
    </section>

    <section
      v-if="card.best_hands?.length"
      class="mt-6"
    >
      <h3 class="mb-2 text-xl font-bold">
        Hand terbaik
      </h3>
      <ul class="space-y-2">
        <li
          v-for="(h, i) in card.best_hands"
          :key="i"
          class="panel p-3"
        >
          <div class="flex items-baseline gap-2">
            <b class="num font-display text-3xl leading-none text-gold">{{ h.faan }}</b>
            <span class="text-sm font-semibold">poin</span>
          </div>
          <div
            v-if="h.tiles?.length"
            class="mt-2 overflow-x-auto no-bar"
          >
            <TileRow
              :tiles="h.tiles"
              :size="26"
            />
          </div>
          <ul class="mt-2 flex flex-wrap gap-1.5">
            <li
              v-for="(l, j) in h.lines"
              :key="j"
              class="rounded-full bg-[var(--tema-soft)] px-2.5 py-1 text-xs font-semibold text-ink"
            >
              {{ l }}
            </li>
          </ul>
        </li>
      </ul>
    </section>

    <section
      v-if="card.awards.length"
      class="mt-6"
    >
      <h3 class="mb-2 text-xl font-bold">
        Gelar
      </h3>
      <ul class="space-y-2">
        <li
          v-for="a in card.awards"
          :key="a.season"
          class="rounded-xl bg-felt-deep p-3"
        >
          <b class="text-gold">Juara {{ a.place }}, {{ seasonLabel(a.season) }}</b><br><span class="text-sm">{{ a.prize }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
