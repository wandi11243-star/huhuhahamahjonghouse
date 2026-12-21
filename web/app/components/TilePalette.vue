<script setup lang="ts">
import { DRAGONS, SUITS, WINDS } from '~/utils/mahjong'

defineEmits<{ pick: [tile: string] }>()
const rows = [
  ...SUITS.map(s => Array.from({ length: 9 }, (_, i) => s + (i + 1))),
  [...WINDS, ...DRAGONS],
]
</script>

<template>
  <div class="space-y-3">
    <div
      v-for="row in rows"
      :key="row[0]"
      class="grid grid-cols-[repeat(auto-fit,minmax(38px,1fr))] justify-items-center gap-2"
    >
      <MTile
        v-for="tile in row"
        :key="tile"
        :t="tile"
        :size="50"
        @click="$emit('pick', tile)"
      />
    </div>
  </div>
</template>
