<script setup lang="ts">
/** Kartu angka, sama dengan Stat versi lama. tone="felt" = hijau. */
defineProps<{ label: string, value: string | number, sub?: string, tone?: 'felt' }>()
</script>

<template>
  <div
    class="rounded-2xl p-4"
    :class="tone === 'felt' ? 'bg-felt text-tile' : 'bg-white'"
  >
    <p
      class="text-sm"
      :class="tone === 'felt' ? 'text-tile/80' : 'text-ink/70'"
    >
      {{ label }}
    </p>
    <p class="font-display text-3xl font-extrabold num leading-tight mt-0.5">
      {{ value }}
    </p>
    <p
      v-if="sub"
      class="text-xs mt-0.5"
      :class="tone === 'felt' ? 'text-tile/75' : 'text-ink/60'"
    >
      {{ sub }}
    </p>
  </div>
</template>
