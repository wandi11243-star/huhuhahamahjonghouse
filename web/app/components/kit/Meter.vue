<script setup lang="ts">
/** Batang kemajuan tipis, sama dengan Meter versi lama. */
defineProps<{ value: number, max: number }>()
</script>

<template>
  <div class="h-2 rounded-full bg-pos overflow-hidden">
    <div
      class="h-full bg-bamboo"
      :style="{ width: `${Math.min(100, max ? (value / max) * 100 : 0)}%` }"
    />
  </div>
</template>
