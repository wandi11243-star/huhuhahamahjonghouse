<script setup lang="ts">
import { monthOptions } from '~/utils/range'

/** Pilihan satu bulan. Nilainya YYYY-MM, kosong bila yang tampil bukan satu bulan penuh. */
const props = defineProps<{ today: string, active?: boolean }>()
const value = defineModel<string>({ required: true })
const years = computed(() => monthOptions(props.today))
</script>

<template>
  <select
    v-model="value"
    aria-label="Pilih bulan"
    class="field !w-auto !py-2 text-sm font-bold"
    :class="active ? '!border-cinnabar' : ''"
  >
    <option
      value=""
      disabled
    >
      Pilih bulan
    </option>
    <optgroup
      v-for="y in years"
      :key="y.year"
      :label="String(y.year)"
    >
      <option
        v-for="m in y.months"
        :key="m.value"
        :value="m.value"
      >
        {{ m.label }}
      </option>
    </optgroup>
  </select>
</template>
