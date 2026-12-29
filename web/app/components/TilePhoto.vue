<script setup lang="ts">
import { useEventListener, useObjectUrl } from '@vueuse/core'
import { busy } from '~/utils/busy'
import { sortTiles, tileLabel } from '~/utils/mahjong'
import { openPhoto, photoJpeg } from '~/utils/photo'
import { flipHints, jokerChoices, makeJoker, settle, swapOne, undoJoker } from '~/utils/tile-photo'
import type { Doubt } from '~/utils/tile-photo'
import { toHand } from '~/utils/tile-reader'
import type { LocalRead } from '~/utils/tile-reader'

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
async function readHere(c: HTMLCanvasElement): Promise<LocalRead | null> {
  try {
    return toHand(await (await model()).readPhoto(c))
  }
  catch {
    return null
  }
}

const SLOW = 'Dibaca dengan AI, 10 sampai 20 detik…'
const readByAi = (jpeg: string) => post<{ tiles: string[], doubts: Doubt[] }>(props.staff ? '/pos/tile-photo' : '/play/tile-photo', { photo: jpeg })
/** Bacaan di HP banyak yang ragu. Hasilnya tetap ditampilkan, dan pemain boleh minta dibaca ulang AI. */
const unclear = ref(false)

/** Hasil di HP selalu langsung dipakai. Layanan AI baru dipakai sendiri kalau HP ini tidak menemukan ubin sama sekali. */
async function readTiles(c: HTMLCanvasElement): Promise<LocalRead> {
  const here = await readHere(c)
  if (here?.tiles.length) {
    return here
  }
  if (!tilePhoto.value) {
    throw new Error('Ubinnya tidak terbaca. Foto dari atas, lebih dekat, dan cukup terang, atau isi dengan diketuk.')
  }
  busy.label = SLOW
  return { ...await readByAi(photoJpeg(c)), sure: true }
}

function show(r: LocalRead): void {
  joker.value = ''
  jokerN.value = 0
  jokerAs.value = []
  tiles.value = sortTiles(r.tiles)
  unclear.value = !r.sure
  // Terlalu banyak pertanyaan malah merepotkan: lebih cepat mencocokkan dengan fotonya.
  doubts.value = r.doubts.length > 3 ? [] : r.doubts
  emit('read')
}

async function work(label: string, job: () => Promise<void>): Promise<void> {
  const start = performance.now()
  err.value = ''
  reading.value = true
  busy.label = label
  try {
    await job()
    elapsed.value = (performance.now() - start) / 1000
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
      const result = await readTiles(c)
      file.value = selected
      source = c
      show(result)
    })
  }
}
function readAgain(): void {
  const c = source
  if (c && !reading.value) {
    void work(SLOW, async () => show({ ...await readByAi(photoJpeg(c)), sure: true }))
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
      v-if="err"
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
        <button
          v-if="tilePhoto"
          type="button"
          class="btn btn-line mt-2 w-full"
          :disabled="reading"
          @click="readAgain"
        >
          Baca ulang dengan AI (10 sampai 20 detik)
        </button>
      </div>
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
