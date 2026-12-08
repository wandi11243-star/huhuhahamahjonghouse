<script setup lang="ts">
import { durasi, fmtPoin, jam, parseServerTime, seasonLabel } from '~/utils/format'

definePageMeta({ layout: false })

interface Row { member_id: number, nickname: string, avatar: string, points: number, rank: number, playing?: boolean }
interface Tv {
  venue: string
  logo?: string
  malam: Row[]
  minggu: Row[]
  musim: Row[]
  best_hand: Row[]
  season_key: string
  tables: number
  live: { name: string, started_at: string, hands: number }[]
  champion: { nickname: string } | null
  next_event: { name: string, starts_at: string } | null
}

const { data } = usePoll<Tv>('/public/tv', 8000)
const now = useNow(30000)
const width = ref(1280)
onMounted(() => {
  width.value = window.innerWidth
})
const avatar = computed(() => Math.round(width.value * 0.017))
const day = (v: string): string => new Date(parseServerTime(v)).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })
</script>

<template>
  <div
    v-if="data"
    class="flex min-h-screen flex-col gap-[1.3vw] overflow-hidden bg-festive p-[2vw] text-tile"
  >
    <header class="flex items-end justify-between gap-[2vw]">
      <div class="flex items-end gap-[1.6vw]">
        <h1 class="font-display text-[5vw] font-extrabold leading-none">
          {{ data.venue || 'Huhu Haha' }}
        </h1>
        <p class="flex items-center gap-[.5vw] pb-[.3vw] text-[1.15vw] font-semibold">
          <span class="size-[.75vw] rounded-full bg-gold motion-safe:animate-pulse" /> Live, {{ data.live.length }} dari {{ data.tables }} meja jalan
        </p>
      </div>
      <p class="num text-[2vw] font-semibold">
        {{ jam(now) }}
      </p>
    </header>
    <div class="grid min-h-0 flex-1 grid-cols-4 gap-[1vw]">
      <section
        v-for="b in [
          { t: 'Malam ini', n: 'Sejak buka hari ini', rows: data.malam, signed: true, e: 'Belum ada hand malam ini.' },
          { t: 'Top minggu ini', n: 'Reset setiap Senin', rows: data.minggu, signed: true, e: 'Belum ada skor minggu ini.' },
          { t: 'Hand terbesar', n: `Poin kombinasi tertinggi, ${seasonLabel(data.season_key)}`, rows: data.best_hand, signed: false, e: 'Belum ada hand musim ini.' },
          { t: 'Juara musim', n: seasonLabel(data.season_key), rows: data.musim, signed: true, e: 'Belum ada skor musim ini.' },
        ]"
        :key="b.t"
        class="flex min-h-0 flex-col rounded-[1.1vw] bg-felt-deep p-[1.1vw]"
      >
        <h2 class="text-[1.75vw] font-extrabold leading-tight">
          {{ b.t }}
        </h2>
        <p class="mb-[.7vw] text-[.9vw] text-tile/75">
          {{ b.n }}
        </p>
        <p
          v-if="!b.rows.length"
          class="text-[1.1vw] text-tile/75"
        >
          {{ b.e }}
        </p>
        <ol class="flex flex-1 flex-col gap-[.42vw]">
          <li
            v-for="r in b.rows"
            :key="r.member_id"
            class="flex items-center gap-[.6vw] rounded-[.6vw] px-[.6vw] py-[.42vw]"
            :class="r.rank === 1 ? 'bg-tile text-ink' : ''"
          >
            <b
              class="num w-[1.7vw] text-[1.25vw]"
              :class="r.rank === 1 ? 'text-red-dot' : ''"
            >{{ r.rank }}</b>
            <TileAvatar
              :id="r.avatar"
              :size="avatar"
            />
            <span class="min-w-0 flex-1 truncate text-[1.2vw] font-semibold">{{ r.nickname }}</span>
            <span
              v-if="r.playing"
              class="rounded-full bg-gold px-[.5vw] text-[.75vw] font-bold text-ink"
            >Main</span>
            <b class="num font-display text-[1.4vw]">{{ b.signed ? fmtPoin(Number(r.points)) : Number(r.points).toLocaleString('id-ID') }}</b>
          </li>
        </ol>
      </section>
    </div>
    <footer class="flex items-center justify-between text-[1.15vw]">
      <p class="font-semibold">
        Tanpa taruhan. Main buat seru.
      </p>
      <p class="flex gap-[2vw]">
        <span v-if="data.next_event"><b class="text-gold">Acara:</b> {{ data.next_event.name }}, {{ day(data.next_event.starts_at) }}</span>
        <span
          v-for="m in data.live"
          :key="m.name"
        >{{ m.name }}: <span class="num">{{ m.hands }} hand, {{ durasi(Math.max(0, Math.round((now - parseServerTime(m.started_at)) / 60000))) }}</span></span>
        <span v-if="data.champion"><b class="text-gold">Juara lalu:</b> {{ data.champion.nickname }}</span>
      </p>
    </footer>
  </div>
  <div
    v-else
    class="min-h-screen bg-festive"
  />
</template>
