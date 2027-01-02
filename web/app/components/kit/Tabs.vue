<script setup lang="ts" generic="T extends string | number">
/** Tab berupa tombol merah (aktif) dan krem, sama dengan Tabs versi lama. */
defineProps<{ items: readonly (readonly [T, string])[] }>()
const model = defineModel<T>({ required: true })
const bar = useTemplateRef<HTMLElement>('bar')
/** Di HP tab yang dibuka bisa berada di luar layar: geser barisnya sampai terlihat. */
function reveal(): void {
  const el = bar.value?.querySelector<HTMLElement>('[aria-selected="true"]')
  if (el && bar.value) {
    bar.value.scrollLeft = el.offsetLeft - bar.value.offsetLeft - 24
  }
}
onMounted(reveal)
watch(model, () => nextTick(reveal))
</script>

<template>
  <div
    ref="bar"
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
