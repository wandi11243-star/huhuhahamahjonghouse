<script setup lang="ts">
import { seasonLabel } from '~/utils/format'

export interface Card {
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
  best_hands?: { faan: number, lines: string[] }[]
  awards: { season: string, place: number, prize: string }[]
}

defineProps<{ card: Card, editable?: boolean, compact?: boolean }>()
defineEmits<{ avatar: [] }>()

const FORM: Record<string, [string, string]> = { M: ['bg-jade text-white', 'Ada menang'], K: ['bg-tile-dim text-ink', 'Belum menang'], S: ['bg-tile-dim text-ink', 'Seri'] }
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

    <section class="mt-3 flex items-center justify-between gap-3 panel px-4 py-3">
      <span class="text-sm font-semibold">5 game terakhir</span>
      <span
        v-if="card.form.length"
        class="flex gap-1.5"
      >
        <span
          v-for="(f, i) in card.form"
          :key="i"
          :title="FORM[f]?.[1]"
          class="grid size-8 place-items-center rounded-lg text-sm font-bold"
          :class="FORM[f]?.[0]"
        >{{ f }}</span>
      </span>
      <span
        v-else
        class="text-sm text-tile/75"
      >Belum ada game</span>
    </section>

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
          class="flex items-center gap-3 rounded-xl bg-felt-deep p-3"
        >
          <b class="num font-display text-3xl text-gold">{{ h.faan }}</b><span class="text-sm">{{ h.lines.join(', ') }}</span>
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
