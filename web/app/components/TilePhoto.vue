<script setup lang="ts">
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
const photo = ref('')
const err = ref('')
const reading = ref(false)
/** Ubin yang jadi joker di hand ini, dan berapa yang diubah. */
const joker = ref('')
const jokerN = ref(0)
const doubts = ref<Doubt[]>([])

/** Model pembaca ubin mulai diunduh saat halaman ini dibuka, supaya siap begitu fotonya jadi. */
const model = () => import('~/utils/tile-model')
onMounted(() => {
  if (!needLogin.value) {
    model().then(m => m.loadTiles()).catch(() => {})
  }
})

/** Dibaca di HP dulu. null berarti HP ini tidak bisa menjalankan modelnya. */
async function readHere(c: HTMLCanvasElement): Promise<LocalRead | null> {
  try {
    return toHand(await (await model()).readPhoto(c))
  }
  catch {
    return null
  }
}

/** Kalau bacaan di HP meragukan, foto dibaca ulang oleh layanan AI. Kalau layanannya gagal, bacaan HP tetap dipakai. */
async function readTiles(c: HTMLCanvasElement, jpeg: string): Promise<{ tiles: string[], doubts: Doubt[] }> {
  const here = await readHere(c)
  if (here?.sure) {
    return here
  }
  if (tilePhoto.value) {
    busy.label = 'Kurang jelas, dibaca ulang dengan AI, 10 sampai 20 detik…'
    try {
      return await post<{ tiles: string[], doubts: Doubt[] }>(props.staff ? '/pos/tile-photo' : '/play/tile-photo', { photo: jpeg })
    }
    catch (x) {
      if (!here?.tiles.length) {
        throw x
      }
    }
  }
  if (!here?.tiles.length) {
    throw new Error('Ubinnya tidak terbaca. Foto dari atas, lebih dekat, dan cukup terang, atau isi dengan diketuk.')
  }
  return here
}

async function read(e: Event): Promise<void> {
  const el = e.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = ''
  if (!file) {
    return
  }
  err.value = ''
  reading.value = true
  busy.label = 'Membaca ubin…'
  try {
    const c = await openPhoto(file, 2000)
    const jpeg = photoJpeg(c)
    const r = await readTiles(c, jpeg)
    photo.value = jpeg
    joker.value = ''
    jokerN.value = 0
    jokerAs.value = []
    tiles.value = sortTiles(r.tiles)
    doubts.value = r.doubts
    emit('read')
  }
  catch (x) {
    err.value = (x as Error).message
  }
  finally {
    reading.value = false
    busy.label = ''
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
    photo.value = ''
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
      @click="input?.click()"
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
      Foto dari atas, semua ubin terlihat dan tidak bertumpuk. Foto dibaca di HP ini<template v-if="tilePhoto">
        dan hanya dikirim ke layanan AI kalau kurang jelas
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
      <p class="text-sm font-semibold">
        Cocokkan dengan foto. Kalau ada yang salah, ketuk ubinnya di bawah untuk menghapus, lalu tekan Tambah ubin.
      </p>
      <img
        :src="photo"
        alt="Foto ubin yang dibaca"
        class="mx-auto max-h-72 rounded-xl"
      >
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
