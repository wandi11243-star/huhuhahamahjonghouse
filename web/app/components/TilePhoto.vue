<script setup lang="ts">
import { useEventListener, useObjectUrl } from '@vueuse/core'
import { busy } from '~/utils/busy'
import { sortTiles, tileLabel } from '~/utils/mahjong'
import { openPhoto, photoJpeg } from '~/utils/photo'
import { flipHints, jokerChoices, makeJoker, settle, swapOne, undoJoker } from '~/utils/tile-photo'
import type { Doubt } from '~/utils/tile-photo'
import { tileCrop, toHand } from '~/utils/tile-reader'
import type { LocalRead, LocatedGuess } from '~/utils/tile-reader'

/** Isi ubin dari foto. Hasilnya masuk ke daftar ubin biasa, jadi tetap bisa diperbaiki dengan diketuk. */
const tiles = defineModel<string[]>({ required: true })
const jokerAs = defineModel<string[]>('jokerAs', { default: () => [] })
const props = defineProps<{ staff?: boolean }>()
const emit = defineEmits<{ read: [] }>()

const { tilePhoto } = useVenue()
const { member, memberLoaded } = useSession()
const { post } = useApi()
const route = useRoute()
const needLogin = computed(() => !props.staff && memberLoaded.value && !member.value)

const input = ref<HTMLInputElement>()
const file = shallowRef<File>()
const photo = useObjectUrl(file)
let source: HTMLCanvasElement | undefined
const elapsed = ref<number>()
const err = ref('')
const reading = ref(false)
/** Ubin yang jadi joker di hand ini, dan berapa yang diubah. */
const joker = ref('')
const jokerN = ref(0)
const doubts = ref<Doubt[]>([])
const detected = shallowRef<LocatedGuess[]>([])
const choosingCrop = ref(false)
const cropElapsed = ref<number>()
const suggestion = ref<{ index: number, from: string, to: string | null }>()

/** Model pembaca ubin mulai diunduh saat halaman ini dibuka, supaya siap begitu fotonya jadi. */
const model = () => import('~/utils/tile-model')
function warm(): void {
  if (!needLogin.value && document.visibilityState === 'visible') {
    model().then(m => m.loadTiles()).catch(() => {})
  }
}
onMounted(warm)
watch(needLogin, (needed) => {
  if (!needed) {
    warm()
  }
})
// Kembali dari kamera: modelnya mungkin sudah dimatikan HP, jadi disiapkan lagi sambil fotonya dibuka.
useEventListener(document, 'visibilitychange', warm)

function takePhoto(): void {
  warm()
  input.value?.click()
}

/** Dibaca di HP dulu. null berarti HP ini tidak bisa menjalankan modelnya. */
async function readHere(c: HTMLCanvasElement): Promise<LocatedGuess[]> {
  try {
    return await (await model()).readPhoto(c)
  }
  catch {
    return []
  }
}

const SLOW = 'Dibaca dengan AI, 10 sampai 20 detik…'
const endpoint = computed(() => props.staff ? '/pos/tile-photo' : '/play/tile-photo')
const readByAi = (jpeg: string) => post<{ tiles: string[], doubts: Doubt[] }>(endpoint.value, { photo: jpeg })
/** Bacaan di HP banyak yang ragu. Hasilnya tetap ditampilkan, dan pemain boleh minta dibaca ulang AI. */
const unclear = ref(false)

/** Hasil di HP selalu langsung dipakai. Layanan AI baru dipakai sendiri kalau HP ini tidak menemukan ubin sama sekali. */
async function readTiles(c: HTMLCanvasElement): Promise<{ result: LocalRead, guesses: LocatedGuess[] }> {
  const guesses = await readHere(c)
  const result = toHand(guesses)
  if (result.tiles.length) {
    // Keep only the detections that were accepted into the player's hand.
    const remaining = [...result.tiles]
    const accepted = [...guesses].sort((a, b) => b.p - a.p).filter(({ tile }) => {
      const index = tile ? remaining.indexOf(tile) : -1
      if (index === -1) {
        return false
      }
      remaining.splice(index, 1)
      return true
    })
    return { result, guesses: accepted }
  }
  if (!tilePhoto.value) {
    throw new Error('Ubinnya tidak terbaca. Foto dari atas, lebih dekat, dan cukup terang, atau isi dengan diketuk.')
  }
  busy.label = SLOW
  return { result: { ...await readByAi(photoJpeg(c)), sure: true }, guesses: [] }
}

function show(r: LocalRead, guesses: LocatedGuess[] = []): void {
  detected.value = guesses
  choosingCrop.value = false
  suggestion.value = undefined
  cropElapsed.value = undefined
  joker.value = ''
  jokerN.value = 0
  jokerAs.value = []
  tiles.value = sortTiles(r.tiles)
  unclear.value = !r.sure
  // Terlalu banyak pertanyaan malah merepotkan: lebih cepat mencocokkan dengan fotonya.
  doubts.value = r.doubts.length > 3 ? [] : r.doubts
  emit('read')
}

async function work(label: string, job: () => Promise<void>, timer = elapsed): Promise<void> {
  const start = performance.now()
  err.value = ''
  reading.value = true
  busy.label = label
  try {
    await job()
    timer.value = (performance.now() - start) / 1000
  }
  catch (x) {
    err.value = (x as Error).message
  }
  finally {
    reading.value = false
    busy.label = ''
  }
}

async function read(e: Event): Promise<void> {
  const el = e.target as HTMLInputElement
  const selected = el.files?.[0]
  el.value = ''
  if (selected) {
    await work('Membaca ubin…', async () => {
      const c = await openPhoto(selected, 2000)
      const { result, guesses } = await readTiles(c)
      file.value = selected
      source = c
      show(result, guesses)
    })
  }
}
function readAgain(): void {
  const c = source
  if (c && !reading.value) {
    void work(SLOW, async () => show({ ...await readByAi(photoJpeg(c)), sure: true }))
  }
}

const originalTiles = computed(() => joker.value ? undoJoker(tiles.value, joker.value, jokerN.value) : tiles.value)
const crops = computed(() => {
  const c = source
  if (!c || !choosingCrop.value) {
    return []
  }
  return detected.value.flatMap(({ tile, spot }, index) => tile
    ? [{ index, tile, photo: tileCrop(c, spot) }]
    : [])
})

function recheckCrop(crop: (typeof crops.value)[number]): void {
  const scanned = detected.value
  if (reading.value) {
    return
  }
  suggestion.value = undefined
  cropElapsed.value = undefined
  void work('Memeriksa satu ubin dengan AI…', async () => {
    const { tile } = await post<{ tile: string | null }>(endpoint.value, { mode: 'tile', photo: crop.photo })
    if (detected.value === scanned) {
      suggestion.value = { index: crop.index, from: crop.tile, to: tile }
    }
  }, cropElapsed)
}

function applySuggestion(): void {
  const change = suggestion.value
  const current = change && detected.value[change.index]
  if (!change?.to || !current || !originalTiles.value.includes(change.from)) {
    return
  }
  const doubt = doubts.value.find(d => d.has === change.from)
  const indicator = joker.value
  const updated = swapOne(originalTiles.value, change.from, change.to)
  if (indicator && (indicator === change.from || indicator === change.to)) {
    pickJoker('')
    tiles.value = updated
    if (updated.includes(indicator)) {
      pickJoker(indicator)
    }
  }
  else {
    tiles.value = indicator ? makeJoker(updated, indicator) : updated
  }
  detected.value = detected.value.map((guess, i) => i === change.index ? { ...guess, tile: change.to } : guess)
  suggestion.value = undefined
  if (doubt) {
    doubts.value = doubts.value.filter(d => d !== doubt)
  }
}

const choices = computed(() => jokerChoices(joker.value ? undoJoker(tiles.value, joker.value, jokerN.value) : tiles.value))
function pickJoker(type: string): void {
  const base = joker.value ? undoJoker(tiles.value, joker.value, jokerN.value) : tiles.value
  joker.value = type
  jokerN.value = type ? base.filter(t => t === type).length : 0
  jokerAs.value = []
  tiles.value = type ? makeJoker(base, type) : base
}
/** Pilihan joker dilepas dulu supaya ubin yang diganti adalah ubin aslinya, lalu dipasang lagi. */
function answer(d: Doubt, useMaybe: boolean): void {
  const j = joker.value
  pickJoker('')
  tiles.value = settle(tiles.value, d, useMaybe)
  doubts.value = doubts.value.filter(x => x !== d)
  if (j && tiles.value.includes(j)) {
    pickJoker(j)
  }
}
const hints = computed(() => (photo.value && !doubts.value.length ? flipHints(tiles.value) : []))

// Daftar dikosongkan: foto dan pilihan jokernya ikut dibuang.
watch(() => tiles.value.length, (n) => {
  if (!n) {
    file.value = undefined
    source = undefined
    detected.value = []
    choosingCrop.value = false
    suggestion.value = undefined
    cropElapsed.value = undefined
    elapsed.value = undefined
    unclear.value = false
    doubts.value = []
    joker.value = ''
    jokerN.value = 0
  }
})
</script>

<template>
  <div class="mb-3">
    <NuxtLink
      v-if="needLogin"
      :to="{ path: '/masuk', query: { next: route.fullPath } }"
      class="btn btn-line w-full"
    >
      <UIcon
        name="i-lucide-camera"
        class="size-5"
      /> Masuk untuk memfoto ubin
    </NuxtLink>
    <button
      v-else
      type="button"
      class="btn btn-main w-full"
      :disabled="reading"
      @click="takePhoto"
    >
      <UIcon
        name="i-lucide-camera"
        class="size-5"
      /> {{ photo ? 'Foto ulang' : 'Foto ubin' }}
    </button>
    <input
      ref="input"
      type="file"
      accept="image/*"
      capture="environment"
      class="hidden"
      aria-label="Foto ubin yang menang"
      @change="read"
    >
    <p
      v-if="!photo"
      class="mt-1 text-xs text-ink/70"
    >
      Susun ubin menghadap ke atas dalam satu atau dua baris, lalu foto dari atas di tempat terang. Foto dibaca di HP ini<template v-if="tilePhoto">
        dan hanya dikirim ke layanan AI kalau tidak terbaca atau Anda minta
      </template>. Foto tidak kami simpan.
    </p>
    <p
      v-if="err && !choosingCrop"
      role="alert"
      class="mt-2 rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
    >
      {{ err }}
    </p>
    <div
      v-if="photo"
      class="mt-3 space-y-3 rounded-2xl bg-pos p-3"
    >
      <div class="flex items-start justify-between gap-2">
        <p class="text-sm font-semibold">
          Cocokkan dengan foto. Kalau ada yang salah, ketuk ubinnya di bawah untuk menghapus, lalu tekan Tambah ubin.
        </p>
        <span
          v-if="elapsed !== undefined"
          class="shrink-0 text-xs tabular-nums text-ink/70"
          aria-label="Waktu baca foto"
        >{{ elapsed.toLocaleString('id-ID', { maximumFractionDigits: 1 }) }} dtk</span>
      </div>
      <img
        :src="photo"
        alt="Foto ubin yang dibaca"
        class="mx-auto max-h-72 rounded-xl"
      >
      <div
        v-if="unclear"
        class="rounded-xl border-2 border-gold bg-white p-3 text-sm"
      >
        <p class="font-bold">
          Beberapa ubin kurang jelas. Periksa satu per satu, atau foto ulang lebih dekat dan terang.
        </p>
      </div>
      <button
        v-if="tilePhoto && detected.length"
        type="button"
        class="btn btn-line w-full"
        :disabled="reading"
        :aria-expanded="choosingCrop"
        @click="choosingCrop = !choosingCrop"
      >
        {{ choosingCrop ? 'Tutup pilihan ubin' : 'Baca ulang satu ubin dengan AI' }}
      </button>
      <div
        v-if="tilePhoto && choosingCrop"
        class="space-y-2"
      >
        <p class="text-sm">
          Pilih ubin yang keliru. Hanya potongan ubin pilihanmu yang dikirim ke AI.
        </p>
        <p
          v-if="err"
          role="alert"
          class="rounded-xl bg-red-dot px-3 py-2 text-sm font-semibold text-white"
        >
          {{ err }}
        </p>
        <div class="grid grid-cols-4 gap-2 sm:grid-cols-6">
          <button
            v-for="crop in crops"
            :key="crop.index"
            type="button"
            class="min-h-11 min-w-0 rounded-xl border border-line bg-white p-1 text-xs"
            :disabled="reading || !originalTiles.includes(crop.tile)"
            :aria-label="`Periksa ${tileLabel(crop.tile)}`"
            @click="recheckCrop(crop)"
          >
            <img
              :src="crop.photo"
              alt=""
              class="mx-auto h-12 rounded"
            >
            {{ tileLabel(crop.tile) }}
          </button>
        </div>
        <div
          v-if="suggestion"
          class="rounded-xl border border-line bg-white p-3 text-sm"
        >
          <p role="status">
            {{ suggestion.to ? `AI membaca ${tileLabel(suggestion.to)}.` : 'AI belum yakin membaca ubin ini.' }}
            <span v-if="cropElapsed !== undefined">
              {{ cropElapsed.toLocaleString('id-ID', { maximumFractionDigits: 1 }) }} dtk
            </span>
          </p>
          <button
            v-if="suggestion.to && suggestion.to !== suggestion.from && originalTiles.includes(suggestion.from)"
            type="button"
            class="btn btn-main mt-2 w-full"
            @click="applySuggestion"
          >
            Ganti {{ tileLabel(suggestion.from) }} dengan {{ tileLabel(suggestion.to) }}
          </button>
        </div>
      </div>
      <button
        v-if="tilePhoto && unclear"
        type="button"
        class="btn btn-line w-full"
        :disabled="reading"
        @click="readAgain"
      >
        Baca ulang seluruh foto (10 sampai 20 detik)
      </button>
      <div
        v-for="(d, i) in doubts"
        :key="i"
        role="group"
        :aria-label="`Ubin yang diragukan ${i + 1}`"
        class="rounded-xl border-2 border-gold bg-white p-3"
      >
        <p class="mb-2 text-sm font-bold">
          {{ d.has && d.maybe ? 'Satu ubin kurang jelas. Yang benar yang mana?' : `Ada ${tileLabel(d.has ?? d.maybe ?? '')} yang kurang jelas. ${d.has ? 'Tetap dihitung?' : 'Ikut dihitung?'}` }}
        </p>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="m in [false, true]"
            :key="String(m)"
            type="button"
            class="flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 border-line px-2 py-1 text-sm font-semibold"
            @click="answer(d, m)"
          >
            <template v-if="d.has && d.maybe">
              <MTile
                :t="(m ? d.maybe : d.has)"
                :size="44"
              /> {{ tileLabel(m ? d.maybe : d.has) }}
            </template>
            <template v-else>
              {{ m === !d.has ? 'Ya' : 'Tidak' }}
            </template>
          </button>
        </div>
      </div>
      <button
        v-for="h in hints"
        :key="h.from"
        type="button"
        class="btn btn-line w-full"
        @click="tiles = swapOne(tiles, h.from, h.to)"
      >
        Mungkin satu {{ tileLabel(h.from) }} itu {{ tileLabel(h.to) }}? Ganti
      </button>
      <fieldset>
        <legend class="mb-1.5 text-sm font-bold">
          Ubin mana yang jadi joker?
        </legend>
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            class="min-h-11 rounded-xl border-2 bg-white px-3 text-sm font-semibold"
            :class="joker ? 'border-line' : 'border-felt'"
            :aria-pressed="!joker"
            @click="pickJoker('')"
          >
            Tidak ada
          </button>
          <span
            v-for="t in choices"
            :key="t"
            class="rounded-xl border-2 p-0.5"
            :class="joker === t ? 'border-felt bg-felt/15' : 'border-transparent'"
          >
            <MTile
              :t="t"
              :size="44"
              :label="`Joker: ${tileLabel(t)}`"
              :aria-pressed="joker === t"
              @click="pickJoker(t)"
            />
          </span>
        </div>
      </fieldset>
    </div>
  </div>
</template>
