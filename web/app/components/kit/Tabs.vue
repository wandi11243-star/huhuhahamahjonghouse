<script setup lang="ts" generic="T extends string | number">
/** Tab berupa tombol merah (aktif) dan krem, sama dengan Tabs versi lama. */
defineProps<{ items: readonly (readonly [T, string])[] }>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div
    class="no-bar flex gap-1 overflow-x-auto pb-1 mb-3 print:hidden"
    role="tablist"
  >
    <button
      v-for="[k, t] in items"
      :key="k"
      type="button"
      role="tab"
      :aria-selected="model === k"
      class="btn whitespace-nowrap"
      :class="model === k ? 'btn-main' : 'btn-soft'"
      @click="model = k"
    >
      {{ t }}
    </button>
  </div>
</template>
