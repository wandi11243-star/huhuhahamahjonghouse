<script setup lang="ts">
/** Label + kontrol + petunjuk, sama dengan Field versi lama. */
defineProps<{ label: string, hint?: string }>()
</script>

<template>
  <label class="block text-sm font-semibold space-y-1">
    <span>{{ label }}</span>
    <slot />
    <span
      v-if="hint"
      class="block font-normal text-xs text-ink/70"
    >{{ hint }}</span>
  </label>
</template>
