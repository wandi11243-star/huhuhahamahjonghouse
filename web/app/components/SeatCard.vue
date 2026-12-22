<script setup lang="ts">
import { WIND_NAMES } from '~/utils/mahjong'
import type { Seat } from '~/types/game'

defineProps<{ s: Seat, canSit?: boolean, canGuest?: boolean, canKick?: boolean }>()
defineEmits<{ sit: [seat: number], guest: [seat: number], kick: [seat: number] }>()

const HAN = ['東', '南', '西', '北']
const BAR = ['bg-jade', 'bg-[#1F4FA3]', 'bg-red-dot', 'bg-[#6d4aa8]']
const fmt = (n: number): string => (n > 0 ? '+' : '') + (n || 0).toLocaleString('id-ID')
</script>

<template>
  <div
    v-if="s.empty"
    class="flex h-full min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/40 bg-white/10 p-2 text-center"
  >
    <span class="font-serif text-2xl leading-none font-bold text-tile/80">{{ HAN[s.wind] }}</span>
    <span class="text-xs leading-tight text-tile/75">Kursi {{ s.seat + 1 }}<br>{{ WIND_NAMES[s.wind] }}</span>
    <button
      v-if="canSit"
      type="button"
      class="btn btn-sm btn-gold"
      :aria-label="`Duduk di sini, kursi ${s.seat + 1}`"
      @click="$emit('sit', s.seat)"
    >
      Duduk
    </button>
    <button
      v-if="canGuest"
      class="btn btn-xs btn-ghost"
      @click="$emit('guest', s.seat)"
    >
      Isi tamu
    </button>
  </div>
  <div
    v-else
    class="tile relative h-full min-h-28 overflow-hidden py-3 pr-3 pl-4"
    :class="s.you ? 'ring-4 ring-gold' : ''"
  >
    <span
      class="absolute inset-y-0 left-0 w-1.5"
      :class="BAR[s.seat]"
      aria-hidden="true"
    />
    <div class="flex items-center gap-2">
      <TileAvatar
        v-if="s.avatar"
        :id="s.avatar"
        :size="26"
      />
      <span
        v-else
        class="grid size-6 place-items-center rounded-md bg-tile-dim text-xs font-bold"
        aria-hidden="true"
      >T</span>
      <b class="min-w-0 flex-1 truncate">{{ s.name }}</b>
      <button
        v-if="canKick && !s.you"
        type="button"
        class="-my-1.5 -mr-1.5 grid size-9 shrink-0 place-items-center rounded-full bg-red-dot/10 text-red-dot"
        :aria-label="`Keluarkan ${s.name} dari meja`"
        title="Keluarkan dari meja"
        @click="$emit('kick', s.seat)"
      >
        <UIcon
          name="i-lucide-user-x"
          class="size-4.5"
        />
      </button>
    </div>
    <div class="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
      <span class="font-serif text-base font-bold leading-none">{{ HAN[s.wind] }}</span><span>{{ WIND_NAMES[s.wind] }}</span>
      <span
        v-if="s.dealer"
        class="rounded-full bg-felt px-2 py-0.5 font-bold text-tile"
      >Dealer</span>
      <span
        v-if="s.you"
        class="rounded-full bg-[var(--tema)] px-2 py-0.5 font-bold text-white"
      >Kamu</span>
      <span
        v-if="s.guest"
        class="rounded-full bg-tile-dim px-2 py-0.5"
      >Tamu</span>
    </div>
    <p
      class="num mt-2 font-display text-4xl leading-none font-extrabold"
      :class="s.total > 0 ? 'text-jade' : s.total < 0 ? 'text-red-dot' : ''"
    >
      {{ fmt(s.total) }}
    </p>
  </div>
</template>
