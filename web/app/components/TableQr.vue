<script setup lang="ts">
import { downloadPng, qrCardUrl, qrFileName, tableUrl } from '~/utils/qr-card'

/** Kartu QR berbingkai untuk satu meja, dengan tombol unduh. */
const props = defineProps<{ table: string, code: string, compact?: boolean }>()
const { logo, name } = useVenue()
const src = ref('')
const copied = ref(false)
const link = computed(() => tableUrl(props.code))

/** Salin alamat meja, supaya bisa dikirim lewat WA tanpa mengetik. */
async function copyLink(): Promise<void> {
  try {
    await navigator.clipboard.writeText(link.value)
  }
  catch {
    window.prompt('Salin link meja ini:', link.value)
    return
  }
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 2000)
}

watch([() => props.table, () => props.code, logo, name], async () => {
  src.value = await qrCardUrl({ table: props.table, url: link.value, venue: name.value, logo: logo.value })
}, { immediate: true })

defineExpose({ src })
</script>

<template>
  <div class="text-center break-inside-avoid">
    <img
      v-if="src"
      :src="src"
      :alt="`Kartu QR ${table}`"
      width="1500"
      height="1000"
      class="mx-auto h-auto w-full rounded-2xl"
      :class="compact ? '' : 'max-w-xl'"
    >
    <div
      v-else
      class="mx-auto aspect-[3/2] w-full animate-pulse rounded-2xl bg-felt/20"
      :class="compact ? '' : 'max-w-xl'"
    />
    <div class="mt-2 flex flex-wrap justify-center gap-2 print:hidden">
      <button
        type="button"
        class="btn btn-sm btn-line"
        @click="copyLink"
      >
        <UIcon
          :name="copied ? 'i-lucide-check' : 'i-lucide-link'"
          class="size-4"
        /> {{ copied ? 'Link tersalin' : 'Salin link meja' }}
      </button>
      <button
        type="button"
        class="btn btn-sm btn-line"
        :disabled="!src"
        @click="downloadPng(src, qrFileName(table))"
      >
        <UIcon
          name="i-lucide-download"
          class="size-4"
        /> Unduh QR {{ compact ? '' : table }}
      </button>
    </div>
  </div>
</template>
