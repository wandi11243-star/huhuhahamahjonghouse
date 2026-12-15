<script setup lang="ts">
import { downloadPng, qrCardUrl, qrFileName, tableUrl } from '~/utils/qr-card'

/** Kartu QR berbingkai untuk satu meja, dengan tombol unduh. */
const props = defineProps<{ table: string, code: string, compact?: boolean }>()
const { logo, name } = useVenue()
const src = ref('')

watch([() => props.table, () => props.code, logo, name], async () => {
  src.value = await qrCardUrl({ table: props.table, url: tableUrl(props.code), venue: name.value, logo: logo.value })
}, { immediate: true })

defineExpose({ src })
</script>

<template>
  <div class="text-center break-inside-avoid">
    <img
      v-if="src"
      :src="src"
      :alt="`Kartu QR ${table}`"
      width="1080"
      height="1500"
      class="mx-auto h-auto w-full rounded-2xl"
      :class="compact ? '' : 'max-w-sm'"
    >
    <div
      v-else
      class="mx-auto aspect-[1080/1500] w-full animate-pulse rounded-2xl bg-felt/20"
      :class="compact ? '' : 'max-w-sm'"
    />
    <button
      type="button"
      class="btn btn-sm btn-line mt-2 print:hidden"
      :disabled="!src"
      @click="downloadPng(src, qrFileName(table))"
    >
      <UIcon
        name="i-lucide-download"
        class="size-4"
      /> Unduh QR {{ compact ? '' : table }}
    </button>
  </div>
</template>
