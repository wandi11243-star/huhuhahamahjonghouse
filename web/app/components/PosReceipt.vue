<script setup lang="ts">
/** Struk termal 58 atau 80 mm. Dicetak lewat dialog cetak browser (`window.print()`). */
export type ReceiptRow = [label: string, value: string, bold?: boolean] | '-'

const props = defineProps<{
  settings: Record<string, string | number> | null
  title: string
  meta?: string[]
  rows: ReceiptRow[]
  hidden?: boolean
}>()

const width = computed(() => Number(props.settings?.receipt_width) === 80 ? 80 : 58)
useHead({ style: [{ innerHTML: computed(() => `@media print { @page { size: ${width.value}mm auto; margin: 2mm } }`) }] })
</script>

<template>
  <div
    class="print-area bg-white font-mono text-[12px] leading-snug text-ink"
    :class="hidden ? 'hidden print:block' : 'rounded-xl border border-line p-3'"
    :style="{ width: `${width}mm`, maxWidth: '100%' }"
  >
    <p class="text-center text-[14px] font-bold">
      {{ settings?.venue_name || 'Huhu Haha' }}
    </p>
    <p
      v-if="settings?.venue_address"
      class="text-center"
    >
      {{ settings.venue_address }}
    </p>
    <p class="mt-1 text-center font-bold">
      {{ title }}
    </p>
    <p
      v-for="(m, i) in meta ?? []"
      :key="i"
    >
      {{ m }}
    </p>
    <div class="my-1 border-t border-dashed border-ink" />
    <template
      v-for="(r, i) in rows"
      :key="i"
    >
      <div
        v-if="r === '-'"
        class="my-1 border-t border-dashed border-ink"
      />
      <div
        v-else
        class="flex justify-between gap-2"
        :class="r[2] ? 'font-bold' : ''"
      >
        <span class="min-w-0">{{ r[0] }}</span><span class="num shrink-0">{{ r[1] }}</span>
      </div>
    </template>
    <div class="my-1 border-t border-dashed border-ink" />
    <p
      v-if="settings?.receipt_footer"
      class="text-center"
    >
      {{ settings.receipt_footer }}
    </p>
  </div>
</template>
