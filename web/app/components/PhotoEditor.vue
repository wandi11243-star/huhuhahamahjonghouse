<script setup lang="ts">
import { clampCrop, coverScale, cropRect, isPhoto } from '~/utils/photo'
import type { Crop } from '~/utils/photo'

/** Ganti foto profil: pilih foto, geser dan perbesar di kotak, lalu simpan. Atau pakai gambar ubin. */
const props = defineProps<{ avatar: string }>()
const emit = defineEmits<{ close: [], saved: [] }>()

const BOX = 272
const OUT = 480
const TILES = [['chun', 'Naga merah'], ['hatsu', 'Naga hijau'], ['haku', 'Naga putih'], ['east', 'Timur'], ['south', 'Selatan'], ['west', 'Barat'], ['north', 'Utara']] as const

const { post } = useApi()
const { loadMember } = useSession()
const err = ref('')
const busy = ref(false)
const src = ref('')
const size = reactive({ w: 0, h: 0 })
const crop = ref<Crop>({ zoom: 1, x: 0, y: 0 })
let image: HTMLImageElement | null = null

const shown = computed(() => {
  const s = coverScale(size.w, size.h, BOX) * crop.value.zoom
  return {
    width: `${size.w * s}px`, height: `${size.h * s}px`,
    transform: `translate(-50%, -50%) translate(${crop.value.x}px, ${crop.value.y}px)`,
  }
})
const move = (c: Partial<Crop>): void => {
  crop.value = clampCrop({ ...crop.value, ...c }, size.w, size.h, BOX)
}
const zoom = computed({ get: () => crop.value.zoom, set: v => move({ zoom: Number(v) }) })

function clear(): void {
  if (src.value) {
    URL.revokeObjectURL(src.value)
  }
  src.value = ''
  image = null
}
onBeforeUnmount(clear)

function choose(e: Event): void {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) {
    return
  }
  err.value = ''
  clear()
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.onload = () => {
    if (Math.min(img.naturalWidth, img.naturalHeight) < 64) {
      err.value = 'Fotonya terlalu kecil. Pilih foto lain.'
      URL.revokeObjectURL(url)
      return
    }
    image = img
    size.w = img.naturalWidth
    size.h = img.naturalHeight
    crop.value = { zoom: 1, x: 0, y: 0 }
    src.value = url
  }
  img.onerror = () => {
    URL.revokeObjectURL(url)
    err.value = 'Foto ini tidak bisa dibuka. Pilih foto JPG atau PNG.'
  }
  img.src = url
}

let drag: { id: number, x: number, y: number } | null = null
function down(e: PointerEvent): void {
  const box = e.currentTarget as HTMLElement
  box.setPointerCapture(e.pointerId)
  drag = { id: e.pointerId, x: e.clientX - crop.value.x, y: e.clientY - crop.value.y }
}
function drags(e: PointerEvent): void {
  if (drag?.id === e.pointerId) {
    move({ x: e.clientX - drag.x, y: e.clientY - drag.y })
  }
}
function key(e: KeyboardEvent): void {
  const { x, y } = crop.value
  const step: Record<string, Partial<Crop>> = { ArrowLeft: { x: x - 10 }, ArrowRight: { x: x + 10 }, ArrowUp: { y: y - 10 }, ArrowDown: { y: y + 10 } }
  const to = step[e.key]
  if (to) {
    e.preventDefault()
    move(to)
  }
}

async function send(path: string, body: Record<string, unknown>): Promise<void> {
  busy.value = true
  err.value = ''
  try {
    await post(path, body)
    await loadMember()
    emit('saved')
    emit('close')
  }
  catch (e) {
    err.value = (e as Error).message
  }
  finally {
    busy.value = false
  }
}
async function save(): Promise<void> {
  const canvas = document.createElement('canvas')
  canvas.width = OUT
  canvas.height = OUT
  const ctx = canvas.getContext('2d')
  if (!image || !ctx) {
    err.value = 'Foto ini tidak bisa diproses di HP ini.'
    return
  }
  const r = cropRect(crop.value, size.w, size.h, BOX)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, OUT, OUT)
  ctx.drawImage(image, r.x, r.y, r.side, r.side, 0, 0, OUT, OUT)
  await send('/member/photo', { photo: canvas.toDataURL('image/jpeg', 0.88) })
}
</script>

<template>
  <KitModal
    title="Foto profil"
    @close="emit('close')"
  >
    <p
      v-if="err"
      role="alert"
      class="mb-3 rounded-xl bg-red-dot/10 p-3 text-sm font-semibold text-red-dot"
    >
      {{ err }}
    </p>

    <template v-if="src">
      <div
        class="relative mx-auto cursor-grab touch-none overflow-hidden rounded-3xl bg-pos active:cursor-grabbing"
        :style="{ width: `${BOX}px`, height: `${BOX}px` }"
        role="application"
        aria-label="Geser foto dengan jari atau tombol panah"
        tabindex="0"
        @pointerdown="down"
        @pointermove="drags"
        @pointerup="drag = null"
        @pointercancel="drag = null"
        @keydown="key"
      >
        <img
          :src="src"
          alt="Foto yang dipilih"
          draggable="false"
          class="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none"
          :style="shown"
        >
      </div>
      <p class="mt-3 text-center text-sm text-ink/70">
        Geser foto sampai wajahmu pas di kotak.
      </p>
      <label class="mt-3 flex items-center gap-3 text-sm font-semibold">
        Perbesar
        <input
          v-model.number="zoom"
          type="range"
          min="1"
          max="4"
          step="0.05"
          class="min-h-11 flex-1 accent-[var(--tema)]"
        >
      </label>
      <div class="mt-3 flex gap-2">
        <button
          type="button"
          class="btn btn-soft flex-1"
          :disabled="busy"
          @click="clear"
        >
          Batal
        </button>
        <button
          type="button"
          class="btn btn-main flex-1"
          :disabled="busy"
          @click="save"
        >
          {{ busy ? 'Menyimpan…' : 'Pakai foto ini' }}
        </button>
      </div>
    </template>

    <template v-else>
      <div class="flex items-center gap-4">
        <TileAvatar
          :id="props.avatar"
          :size="88"
        />
        <p class="text-sm text-ink/75">
          Fotomu tampil di profil, ranking, meja, dan papan TV. Pakai foto yang pantas; kasir bisa menghapusnya.
        </p>
      </div>
      <div class="mt-4 grid grid-cols-2 gap-2">
        <label class="btn btn-main cursor-pointer">
          <UIcon
            name="i-lucide-image"
            class="size-5"
          /> Galeri
          <input
            type="file"
            accept="image/*"
            class="sr-only"
            aria-label="Pilih foto dari galeri"
            @change="choose"
          >
        </label>
        <label class="btn btn-soft cursor-pointer">
          <UIcon
            name="i-lucide-camera"
            class="size-5"
          /> Kamera
          <input
            type="file"
            accept="image/*"
            capture="user"
            class="sr-only"
            aria-label="Ambil foto dengan kamera"
            @change="choose"
          >
        </label>
      </div>
      <h3 class="mt-6 font-bold">
        {{ isPhoto(props.avatar) ? 'Hapus foto dan pakai ubin' : 'Atau pakai gambar ubin' }}
      </h3>
      <div class="mt-3 flex flex-wrap gap-3">
        <button
          v-for="[k, l] in TILES"
          :key="k"
          type="button"
          class="rounded-xl border-2 p-2"
          :class="k === props.avatar ? 'border-[var(--tema)] bg-[var(--tema-soft)]' : 'border-line'"
          :aria-label="`Pakai ubin ${l}`"
          :aria-pressed="k === props.avatar"
          :disabled="busy"
          @click="send('/member/avatar', { avatar: k })"
        >
          <TileAvatar
            :id="k"
            :size="44"
          />
        </button>
      </div>
    </template>
  </KitModal>
</template>
