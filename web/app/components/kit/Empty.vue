<script setup lang="ts">
/** Kotak putus-putus untuk keadaan kosong, sama dengan Empty versi lama. */
defineProps<{ dark?: boolean }>()
</script>

<template>
  <div
    class="rounded-2xl border-2 border-dashed p-6 text-center text-sm"
    :class="dark ? 'border-tile/30 text-tile/80' : 'border-line text-ink/70'"
  >
    <slot />
    <div
      v-if="$slots.action"
      class="mt-3"
    >
      <slot name="action" />
    </div>
  </div>
</template>
