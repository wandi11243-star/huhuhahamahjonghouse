<script setup lang="ts">
import { downloadQrCard, qrCardUrl, tableUrl } from '~/utils/qr-card'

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

const card = computed(() => ({ table: props.table, url: link.value, venue: name.value, logo: logo.value }))
const downloading = ref(false)
const err = ref('')
async function download(): Promise<void> {
  downloading.value = true
  err.value = ''
  try {
    await downloadQrCard(card.value)
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    downloading.value = false
  }
}

watch(card, async () => {
  src.value = await qrCardUrl(card.value)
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
        :disabled="!src || downloading"
        @click="download"
      >
        <UIcon
          :name="downloading ? 'i-lucide-loader-circle' : 'i-lucide-download'"
          class="size-4"
          :class="{ 'animate-spin': downloading }"
        /> {{ downloading ? 'Mengunduh…' : `Unduh QR HD ${compact ? '' : table}` }}
      </button>
    </div>
    <p
      v-if="err"
      role="alert"
      class="mt-2 text-sm text-cinnabar print:hidden"
    >
      {{ err }}
    </p>
  </div>
</template>
