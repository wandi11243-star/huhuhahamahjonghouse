<script setup lang="ts">
import { rupiah } from '~/utils/format'

/** Grafik batang sederhana dari HTML, sama dengan Bars versi lama. */
const props = withDefaults(defineProps<{
  data: { label: string, value: number }[]
  format?: (n: number) => string
  height?: number
  label?: string
}>(), { format: (n: number) => rupiah(n), height: 160, label: undefined })

const max = computed(() => Math.max(1, ...props.data.map(d => d.value)))
const step = computed(() => (props.data.length > 16 ? Math.ceil(props.data.length / 10) : 1))
</script>

<template>
  <figure :aria-label="label">
    <div
      class="flex items-end gap-[3px]"
      :style="{ height: `${height}px` }"
    >
      <div
        v-for="(d, i) in data"
        :key="i"
        class="flex-1 min-w-0 flex flex-col justify-end h-full"
        :title="`${d.label}: ${format(d.value)}`"
      >
        <div
          class="rounded-t"
          :class="d.value ? 'bg-felt-light' : 'bg-pos'"
          :style="{ height: `${Math.max(d.value ? 3 : 1, (d.value / max) * 100)}%` }"
        />
      </div>
    </div>
    <div class="flex gap-[3px] mt-1 text-[10px] text-ink/70">
      <span
        v-for="(d, i) in data"
        :key="i"
        class="flex-1 min-w-0 text-center truncate"
      >{{ i % step === 0 ? d.label : '' }}</span>
    </div>
  </figure>
</template>
