<script setup lang="ts">
/** Baris label kiri, angka kanan, sama dengan Row versi lama. */
defineProps<{ k: string, v: string | number, strong?: boolean, muted?: boolean }>()
</script>

<template>
  <div
    class="flex justify-between gap-3 py-1"
    :class="[strong ? 'font-bold text-lg' : '', muted ? 'text-ink/70 text-sm' : '']"
  >
    <span>{{ k }}</span><span class="num text-right">{{ v }}</span>
  </div>
</template>
