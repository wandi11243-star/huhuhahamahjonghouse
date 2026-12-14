<script setup lang="ts">
/** Baris label kiri, angka kanan. `strong` = jumlah akhir, diberi latar supaya menonjol dari barisnya. */
defineProps<{ k: string, v: string | number, strong?: boolean, muted?: boolean, tone?: 'green' | 'red' }>()
const BG = { green: 'bg-jade/15 text-jade-deep', red: 'bg-red-dot/10 text-cinnabar-deep' }
</script>

<template>
  <div
    class="flex justify-between gap-3"
    :class="[strong ? `font-bold text-lg rounded-xl px-3 py-2 my-1 -mx-2 ${tone ? BG[tone] : 'bg-ink/6'}` : 'py-1.5', muted ? 'text-ink/70 text-sm' : '']"
  >
    <span>{{ k }}</span><span class="num text-right">{{ v }}</span>
  </div>
</template>
