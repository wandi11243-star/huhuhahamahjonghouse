<script setup lang="ts">
import { durasi, fmtPoin, jam, parseServerTime } from '~/utils/format'

/** Papan TV: satu papan besar yang berganti sendiri, ukurannya mengikuti layar. */
definePageMeta({ layout: false })

interface Row { member_id: number, nickname: string, avatar: string, points: number, rank: number, playing?: boolean, games?: number, wins?: number }
interface Slide { key: string, label: string, title: string, unit: 'skor' | 'poin' | 'menit', rows: Row[] }
interface Tv {
  slides: Slide[]
  slide_seconds: number
  tables: number
  live: { name: string, started_at: string, hands: number }[]
  champion: { nickname: string } | null
  next_event: { name: string, starts_at: string } | null
}

const TONES = ['tone-felt', 'tone-cinnabar', 'tone-plum', 'tone-gold']

const { data } = usePoll<Tv>('/public/tv', 10000)
const { logo, name: venue } = useVenue()
const now = useNow(10000)
const step = ref(0)
const unit = ref(12.8)
/** Lama satu papan tampil, dari Pengaturan. */
const seconds = computed(() => data.value?.slide_seconds ?? 15)
let timer: ReturnType<typeof setInterval> | undefined
function run(): void {
  clearInterval(timer)
  timer = setInterval(() => {
    step.value++
  }, seconds.value * 1000)
}
watch(seconds, run)

/** Satuan ukuran yang sama dengan --u di CSS, untuk avatar yang butuh angka piksel. */
const measure = (): void => {
  unit.value = Math.min(window.innerWidth / 100, window.innerHeight / 56.25)
}
onMounted(() => {
  measure()
  window.addEventListener('resize', measure)
  run()
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', measure)
  clearInterval(timer)
})

const slides = computed(() => data.value?.slides ?? [])
const at = computed(() => (slides.value.length ? step.value % slides.value.length : 0))
const slide = computed(() => slides.value[at.value])
const leader = computed(() => slide.value?.rows[0])
const coming = computed(() => slides.value.slice(1).map((_, i) => slides.value[(at.value + i + 1) % slides.value.length]!))
const comingName = (s: Slide): string => (s.key.startsWith('bulan-') ? `${s.title} bulan ini` : s.title)

const score = (r: Row): string => {
  if (slide.value?.unit === 'menit') {
    return durasi(Number(r.points))
  }
  return slide.value?.unit === 'poin' ? `${Number(r.points).toLocaleString('id-ID')} poin` : fmtPoin(Number(r.points))
}
const detail = (r: Row): string => [r.games ? `${r.games} game` : '', r.wins ? `${r.wins} menang` : ''].filter(Boolean).join(', ')

const day = (v: string): string => new Date(parseServerTime(v)).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' })
/** Kabar di baris bawah, berganti bersama papannya. */
const news = computed(() => {
  const d = data.value
  if (!d) {
    return []
  }
  return [
    'Mau namamu ada di sini? Scan QR di meja, lalu duduk.',
    ...(d.live.length ? [`${d.live.length} dari ${d.tables} meja sedang main. ${d.live.slice(0, 3).map(m => `${m.name}: ${m.hands} hand, ${durasi(Math.max(0, Math.round((now.value - parseServerTime(m.started_at)) / 60000)))}`).join(' · ')}`] : []),
    ...(d.next_event ? [`Acara berikutnya: ${d.next_event.name}, ${day(d.next_event.starts_at)}`] : []),
    ...(d.champion ? [`Juara musim lalu: ${d.champion.nickname}`] : []),
  ]
})
</script>

<template>
  <div
    class="tv text-tile"
    :class="TONES[at % TONES.length]"
  >
    <template v-if="data && slide">
      <header class="flex items-center justify-between">
        <div class="flex items-center gap-[calc(var(--u)*1.2)]">
          <img
            :src="logo"
            alt=""
            class="h-[calc(var(--u)*5)] w-auto"
          >
          <p class="font-display text-[calc(var(--u)*2)] font-extrabold">
            {{ venue }}
          </p>
        </div>
        <p class="num font-display text-[calc(var(--u)*3)] font-extrabold leading-none">
          {{ jam(now) }} <span class="text-[calc(var(--u)*1.2)] font-semibold opacity-70">WIB</span>
        </p>
      </header>

      <main class="grid min-h-0 flex-1 grid-cols-[43fr_57fr] gap-[calc(var(--u)*2.4)]">
        <div class="flex min-w-0 flex-col">
          <p class="text-[calc(var(--u)*1.5)] font-semibold opacity-80">
            Peringkat {{ slide.label.toLowerCase() }}
          </p>
          <h1 class="mt-[calc(var(--u)*.3)] font-display text-[calc(var(--u)*4.6)] font-extrabold leading-[1.05]">
            {{ slide.title }}
          </h1>
          <div
            v-if="leader"
            class="mt-auto flex items-center gap-[calc(var(--u)*2)] rounded-[calc(var(--u)*1.6)] bg-black/25 p-[calc(var(--u)*2)]"
          >
            <TileAvatar
              :id="leader.avatar"
              :size="Math.round(unit * 8)"
            />
            <div class="min-w-0">
              <p class="flex items-center gap-[calc(var(--u)*.6)] text-[calc(var(--u)*1.4)] font-semibold text-gold">
                <UIcon name="i-lucide-trophy" /> Peringkat 1
              </p>
              <p class="truncate text-[calc(var(--u)*3)] font-extrabold leading-tight">
                {{ leader.nickname }}
              </p>
              <p class="num font-display text-[calc(var(--u)*4)] font-extrabold leading-none text-gold">
                {{ score(leader) }}
              </p>
            </div>
          </div>
        </div>

        <section
          :key="slide.key"
          class="flex min-h-0 min-w-0 flex-col justify-center overflow-hidden rounded-[calc(var(--u)*1.6)] bg-white p-[calc(var(--u)*1.2)] text-ink"
          :aria-label="slide.title"
        >
          <div
            v-if="!slide.rows.length"
            class="text-center"
          >
            <img
              :src="logo"
              alt=""
              class="mx-auto h-[calc(var(--u)*12)] w-auto"
            >
            <p class="mt-[calc(var(--u)*1.5)] text-[calc(var(--u)*2.4)] font-extrabold">
              Papan masih kosong
            </p>
            <p class="text-[calc(var(--u)*1.4)] text-ink/70">
              Pemenang pertama langsung jadi peringkat 1.
            </p>
          </div>
          <ol
            v-else
            class="flex h-full flex-col"
          >
            <li
              v-for="(r, i) in slide.rows"
              :key="`${r.member_id}-${i}`"
              class="flex max-h-[calc(var(--u)*4.6)] min-h-0 flex-1 items-center gap-[calc(var(--u)*1)] rounded-[calc(var(--u)*.8)] px-[calc(var(--u)*1)]"
              :class="r.rank === 1 ? 'bg-gold/30' : i % 2 ? 'bg-pos/60' : ''"
            >
              <b
                class="num w-[calc(var(--u)*2.4)] font-display text-[calc(var(--u)*1.9)]"
                :class="r.rank <= 3 ? 'text-cinnabar' : 'text-ink/60'"
              >{{ r.rank }}</b>
              <TileAvatar
                :id="r.avatar"
                :size="Math.round(unit * 2.1)"
              />
              <span class="min-w-0 flex-1 truncate text-[calc(var(--u)*1.7)] font-bold">{{ r.nickname }}</span>
              <span
                v-if="r.playing"
                class="rounded-full bg-felt px-[calc(var(--u)*.8)] text-[calc(var(--u)*1)] font-bold text-tile"
              >Main</span>
              <span class="num text-[calc(var(--u)*1.1)] text-ink/70">{{ detail(r) }}</span>
              <b class="num min-w-[calc(var(--u)*6)] text-right font-display text-[calc(var(--u)*2)]">{{ score(r) }}</b>
            </li>
          </ol>
        </section>
      </main>

      <footer class="space-y-[calc(var(--u)*1.2)]">
        <p class="truncate rounded-[calc(var(--u)*1)] bg-black/25 px-[calc(var(--u)*1.5)] py-[calc(var(--u)*.9)] text-[calc(var(--u)*1.5)] font-semibold">
          {{ news[step % news.length] }}
        </p>
        <div class="flex items-center gap-[calc(var(--u)*2)] text-[calc(var(--u)*1.15)]">
          <p
            v-if="coming.length"
            class="min-w-0 truncate opacity-85"
          >
            Berikutnya: {{ coming.map(comingName).join(' · ') }}
          </p>
          <span
            v-if="coming.length"
            class="h-[calc(var(--u)*.4)] w-[calc(var(--u)*8)] shrink-0 overflow-hidden rounded-full bg-white/25"
            aria-hidden="true"
          ><span
            :key="`${step}-${seconds}`"
            class="tv-progress block h-full rounded-full bg-tile"
            :style="{ animationDuration: `${seconds}s` }"
          /></span>
          <p class="ml-auto shrink-0 opacity-85">
            Tanpa taruhan. Main buat seru.
          </p>
        </div>
      </footer>
    </template>
  </div>
</template>

<style scoped>
/* --u = 1% lebar layar 16:9 yang muat di jendela, jadi isi tidak pernah keluar layar. */
.tv {
  --u: min(1vw, 1.7778vh);
  display: flex;
  flex-direction: column;
  gap: calc(var(--u) * 1.8);
  height: 100vh;
  overflow: hidden;
  padding: calc(var(--u) * 2.2) calc(var(--u) * 3);
}
.tone-felt { background: radial-gradient(circle at 85% 0%, #1f9a4f, #0f6b35 45%, #084a24); }
.tone-cinnabar { background: radial-gradient(circle at 85% 0%, #d8322f, #a81c20 45%, #6e1014); }
.tone-plum { background: radial-gradient(circle at 85% 0%, #8a3a6b, #5f2249 45%, #3b122c); }
.tone-gold { background: radial-gradient(circle at 85% 0%, #a8701a, #7a4d0e 45%, #4c2e06); }
.tv-progress { animation: tv-fill linear both; }
@keyframes tv-fill { from { width: 0; } to { width: 100%; } }
</style>
