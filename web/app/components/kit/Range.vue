<script setup lang="ts">
import { rangePresets } from '~/utils/range'

/** Pilihan rentang hari usaha, sama dengan RangePicker versi lama. Kasir hanya melihat hari ini. */
const props = withDefaults(defineProps<{ today: string, owner?: boolean }>(), { owner: true })
const value = defineModel<[string, string]>({ required: true })
const custom = ref(false)
const list = computed(() => rangePresets(props.today))

function setFrom(v: string): void {
  value.value = [v, value.value[1] < v ? v : value.value[1]]
}
function setTo(v: string): void {
  value.value = [value.value[0] > v ? v : value.value[0], v]
}
</script>

<template>
  <span
    v-if="!owner"
    class="text-sm font-semibold"
  >Hari ini</span>
  <div
    v-else
    class="flex flex-wrap gap-1 items-center print:hidden"
  >
    <button
      v-for="[k, t, f, to] in list"
      :key="k"
      type="button"
      class="btn py-1.5 text-sm"
      :class="!custom && value[0] === f && value[1] === to ? 'btn-main' : 'btn-soft'"
      @click="custom = false; value = [f, to]"
    >
      {{ t }}
    </button>
    <button
      type="button"
      class="btn py-1.5 text-sm"
      :class="custom ? 'btn-main' : 'btn-soft'"
      @click="custom = !custom"
    >
      Pilih tanggal
    </button>
    <template v-if="custom">
      <input
        aria-label="Dari"
        type="date"
        class="field !w-auto !py-1.5"
        :value="value[0]"
        @change="setFrom(($event.target as HTMLInputElement).value)"
      >
      <input
        aria-label="Sampai"
        type="date"
        class="field !w-auto !py-1.5"
        :value="value[1]"
        @change="setTo(($event.target as HTMLInputElement).value)"
      >
    </template>
  </div>
</template>
