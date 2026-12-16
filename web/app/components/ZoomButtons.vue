<script setup lang="ts">
/** Tombol perkecil dan perbesar tulisan untuk pemain yang merasa tulisannya terlalu kecil. */
const { level, canUp, canDown, up, down } = useTextZoom()
</script>

<template>
  <div
    class="flex shrink-0 items-center gap-1"
    role="group"
    aria-label="Ukuran tulisan"
  >
    <button
      type="button"
      class="grid size-10 place-items-center rounded-xl bg-white/12 font-display text-sm font-extrabold ring-1 ring-white/30 disabled:opacity-40"
      aria-label="Perkecil tulisan"
      :disabled="!canDown"
      @click="down"
    >
      A−
    </button>
    <button
      type="button"
      class="grid size-10 place-items-center rounded-xl bg-white/12 font-display text-lg font-extrabold ring-1 ring-white/30 disabled:opacity-40"
      :aria-label="`Perbesar tulisan (sekarang ${level}%)`"
      :disabled="!canUp"
      @click="up"
    >
      A+
    </button>
  </div>
</template>
