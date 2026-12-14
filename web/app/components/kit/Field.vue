<script setup lang="ts">
/** Label + kontrol + petunjuk, sama dengan Field versi lama. */
defineProps<{ label: string, hint?: string }>()
</script>

<template>
  <label class="field-box text-sm font-semibold">
    <span>{{ label }}</span>
    <slot />
    <span
      v-if="hint"
      class="font-normal text-sm text-ink/70"
    >{{ hint }}</span>
  </label>
</template>
