<script setup lang="ts">
/** Kotak putih berjudul, sama dengan Panel versi lama. */
defineProps<{ title?: string }>()
</script>

<template>
  <section class="bg-white rounded-2xl p-4">
    <div
      v-if="title || $slots.right"
      class="flex min-h-8 items-center justify-between gap-2 mb-2"
    >
      <h2 class="font-bold text-lg">
        {{ title }}
      </h2>
      <slot name="right" />
    </div>
    <slot />
  </section>
</template>
