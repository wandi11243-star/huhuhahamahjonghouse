<script setup lang="ts">
/** Kotak cari halaman pemain. */
defineProps<{ label: string, placeholder?: string }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <label class="relative block">
    <span class="sr-only">{{ label }}</span>
    <UIcon
      name="i-lucide-search"
      class="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-tile/60"
    />
    <input
      v-model="model"
      type="search"
      :placeholder="placeholder"
      class="min-h-12 w-full rounded-xl border border-[var(--tema-line)] bg-white py-2 pl-12 pr-4 text-base text-tile placeholder:text-tile/60"
    >
  </label>
</template>
