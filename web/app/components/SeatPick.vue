<script setup lang="ts">
import { WIND_NAMES } from '~/utils/mahjong'
import type { Seat } from '~/types/game'

defineProps<{ seats: Seat[], value: number | null, exclude?: number | null }>()
defineEmits<{ pick: [seat: number] }>()

const TONE = ['border-l-jade', 'border-l-[#1F4FA3]', 'border-l-red-dot', 'border-l-[#6d4aa8]']
const HAN = ['東', '南', '西', '北']
</script>

<template>
  <div class="grid grid-cols-2 gap-2">
    <button
      v-for="s in seats"
      :key="s.seat"
      :disabled="s.empty || exclude === s.seat"
      class="rounded-2xl border-2 border-l-8 p-3 text-left disabled:opacity-35"
      :class="[TONE[s.seat], value === s.seat ? 'border-felt bg-felt/10' : 'border-pos bg-white']"
      @click="$emit('pick', s.seat)"
    >
      <b class="block truncate">{{ s.name }}</b>
      <span class="text-sm text-ink/70">{{ WIND_NAMES[s.wind] }} {{ HAN[s.wind] }}{{ s.dealer ? ', dealer' : '' }}</span>
    </button>
  </div>
</template>
