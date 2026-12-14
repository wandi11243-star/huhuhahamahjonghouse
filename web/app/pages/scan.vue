<script setup lang="ts">
import { tableCode } from '~/utils/scan'

/** Memindai QR meja. Gambar kamera dibaca di HP, tidak dikirim ke mana pun. */
definePageMeta({ layout: 'player' })

const { get } = useApi()
const { member } = useSession()
const video = ref<HTMLVideoElement | null>(null)
const live = ref(false)
const help = ref('')
const wrong = ref('')
const activeTable = ref<string | null>(null)
let stream: MediaStream | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let gone = false
let decode: typeof import('jsqr').default | null = null
const canvas = import.meta.client ? document.createElement('canvas') : null

async function read(source: CanvasImageSource, w: number, h: number, max: number): Promise<string | null> {
  const ctx = canvas?.getContext('2d', { willReadFrequently: true })
  if (!canvas || !ctx || !w || !h) {
    return null
  }
  decode ??= (await import('jsqr')).default
  const scale = Math.min(1, max / Math.max(w, h))
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return decode(img.data, img.width, img.height)?.data || null
}

async function open(text: string): Promise<boolean> {
  const code = tableCode(text)
  if (!code) {
    wrong.value = 'Itu bukan QR meja. Cari QR yang ada di meja.'
    return false
  }
  stop()
  await navigateTo(`/m/${code}`)
  return true
}

async function tick(): Promise<void> {
  const v = video.value
  if (gone || !stream || !v) {
    return
  }
  try {
    const text = await read(v, v.videoWidth, v.videoHeight, 720)
    if (gone || (text && await open(text))) {
      return
    }
  }
  catch {
    wrong.value = 'Pembaca QR gagal dimuat. Periksa internet lalu coba lagi.'
  }
  timer = setTimeout(() => void tick(), 200)
}

function stop(): void {
  clearTimeout(timer)
  stream?.getTracks().forEach(t => t.stop())
  stream = null
  live.value = false
}

async function start(): Promise<void> {
  help.value = ''
  wrong.value = ''
  // Browser hanya memberi akses kamera langsung di alamat https.
  if (!navigator.mediaDevices?.getUserMedia) {
    help.value = 'Kamera langsung tidak tersedia di browser ini. Pakai tombol Foto QR di bawah.'
    return
  }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
    if (gone) {
      s.getTracks().forEach(t => t.stop())
      return
    }
    stream = s
    video.value!.srcObject = s
    await video.value!.play()
    live.value = true
    void tick()
  }
  catch (e) {
    stop()
    help.value = (e as Error).name === 'NotAllowedError'
      ? 'Izin kamera ditolak. Izinkan kamera untuk situs ini di pengaturan browser, atau pakai tombol Foto QR.'
      : 'Kamera tidak bisa dibuka. Pakai tombol Foto QR di bawah.'
  }
}

async function photo(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) {
    return
  }
  wrong.value = ''
  try {
    const img = await createImageBitmap(file)
    // Foto besar dicoba dalam dua ukuran: kecil untuk foto dekat, besar untuk QR yang jauh.
    const text = await read(img, img.width, img.height, 900) ?? await read(img, img.width, img.height, 1800)
    img.close()
    if (text) {
      await open(text)
    }
    else {
      wrong.value = 'QR tidak terbaca. Foto lebih dekat dan jangan buram.'
    }
  }
  catch {
    wrong.value = 'Foto tidak bisa dibaca. Coba foto lagi.'
  }
}

onMounted(() => {
  void start()
})
watch(member, async (m) => {
  if (m) {
    activeTable.value = await get<{ active_table: string | null }>('/member/card').then(c => c.active_table).catch(() => null)
  }
}, { immediate: true })
onBeforeUnmount(() => {
  gone = true
  stop()
})
</script>

<template>
  <div class="pt-5">
    <h1 class="font-display text-4xl font-extrabold">
      Scan QR meja
    </h1>
    <p class="mt-1 text-sm text-tile/80">
      Arahkan kamera ke QR yang ada di meja. Meja terbuka sendiri.
    </p>
    <NuxtLink
      v-if="activeTable"
      :to="`/m/${activeTable}`"
      class="tile mt-4 flex items-center gap-3 p-4 text-lg font-bold"
    >
      <UIcon name="i-lucide-grid-2x2" /> Kembali ke meja
    </NuxtLink>

    <div class="relative mx-auto mt-4 aspect-square w-full max-w-md overflow-hidden rounded-3xl bg-felt-deep">
      <video
        ref="video"
        class="size-full object-cover"
        :class="live ? '' : 'invisible'"
        playsinline
        muted
        aria-label="Gambar kamera"
      />
      <div
        v-if="live"
        class="pointer-events-none absolute inset-[16%] rounded-3xl border-4 border-gold"
        aria-hidden="true"
      />
      <div
        v-else
        class="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center"
      >
        <UIcon
          name="i-lucide-qr-code"
          class="size-16 text-gold"
        />
        <p
          role="status"
          class="text-sm"
        >
          {{ help || 'Membuka kamera. Tekan Izinkan bila diminta.' }}
        </p>
        <button
          v-if="help"
          type="button"
          class="btn btn-soft"
          @click="start"
        >
          Coba kamera lagi
        </button>
      </div>
    </div>

    <p
      v-if="wrong"
      role="alert"
      class="mx-auto mt-3 max-w-md rounded-xl bg-red-dot px-4 py-3 text-sm font-semibold text-white"
    >
      {{ wrong }}
    </p>
    <label class="btn btn-gold mx-auto mt-4 flex min-h-12 w-full max-w-md focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-tile">
      <UIcon
        name="i-lucide-camera"
        class="size-5"
      /> Foto QR
      <input
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="Foto QR"
        class="sr-only"
        @change="photo"
      >
    </label>
  </div>
</template>
