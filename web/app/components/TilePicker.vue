<script setup lang="ts">
import { DRAGONS, FLOWERS, SUITS, WINDS, arrangeTiles, sortTiles, tileLabel } from '~/utils/mahjong'

const tiles = defineModel<string[]>({ required: true })
/** Ubin pilihan untuk tiap joker, urut joker pertama dan seterusnya. Kosong berarti dibaca otomatis. */
const jokerAs = defineModel<string[]>('jokerAs', { default: () => [] })
/**
 * Jarak dari atas layar tempat ubin pilihan berhenti saat digulir. Ubin pilihan dan tab tetap terlihat
 * sementara daftar ubin di bawahnya digulir. Dengan joker panelnya terlalu tinggi untuk HP, jadi ikut tergulir. pad = jarak pinggir wadahnya, supaya latarnya menutup penuh.
 */
const props = withDefaults(defineProps<{ stickyTop?: string, pad?: string, staff?: boolean }>(), { stickyTop: '0px', pad: '1.25rem' })

const TABS: [string, string, readonly string[]][] = [
  ['angka', 'Angka', SUITS.flatMap(s => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => s + n))],
  ['honor', 'Angin & naga', [...WINDS, ...DRAGONS]],
  ['bunga', 'Bunga', FLOWERS],
  ['joker', 'Joker', ['jk']],
]
const SUIT_NAME: Record<string, string> = { m: 'Karakter 萬', p: 'Bulat 筒', s: 'Bambu 條' }
const tab = ref('angka')
/** Setelah foto terbaca, pilihan ubin dilipat supaya poinnya langsung terlihat. */
const folded = ref(false)
function clear(): void {
  tiles.value = []
  folded.value = false
}
const choosing = ref(0)
const palette = ref<HTMLDialogElement>()
function choose(index: number): void {
  choosing.value = index
  palette.value?.showModal()
}

const counts = computed(() => tiles.value.reduce<Record<string, number>>((a, t) => ({ ...a, [t]: (a[t] ?? 0) + 1 }), {}))
const body = computed(() => tiles.value.filter(t => !(FLOWERS as readonly string[]).includes(t)))
const max = (t: string): number => ((FLOWERS as readonly string[]).includes(t) ? 1 : 4)
const list = computed(() => TABS.find(x => x[0] === tab.value)?.[2] ?? [])
const jokerCount = computed(() => tiles.value.filter(t => t === 'jk').length)
// Joker dihapus: pilihannya ikut dibuang supaya tidak tertinggal ke tangan berikutnya.
watch(jokerCount, (n) => {
  palette.value?.close()
  if (jokerAs.value.length > n) {
    jokerAs.value = jokerAs.value.slice(0, n)
  }
})
function setJoker(i: number, t: string): void {
  const next = Array.from({ length: jokerCount.value }, (_, k) => jokerAs.value[k] ?? '')
  next[i] = t
  jokerAs.value = next
  palette.value?.close()
}
/**
 * Tangan yang sudah lengkap ditampilkan menurut susunan aslinya: pasangan, deret, trio, kuartet.
 * Kalau belum terbaca sebagai tangan menang, ubin dikelompokkan 3-3-3-3-2 supaya mudah dicocokkan.
 * Bunga selalu dipisah di belakang.
 */
const groups = computed(() => {
  const items = tiles.value.map((t, i) => ({ t, i }))
  const main = items.filter(x => !(FLOWERS as readonly string[]).includes(x.t))
  const flowers = items.filter(x => (FLOWERS as readonly string[]).includes(x.t))
  const out: { t: string, i: number }[][] = []
  const arranged = arrangeTiles(tiles.value, jokerAs.value)
  if (arranged) {
    out.push(...arranged.map(g => g.map(i => ({ t: tiles.value[i] ?? '', i }))))
    if (flowers.length) {
      out.push(flowers)
    }
    return out
  }
  const pairAt = main.length >= 14 ? main.length - 2 : Number.POSITIVE_INFINITY
  let k = 0
  while (k < main.length) {
    const size = k >= pairAt ? 2 : Math.min(3, pairAt - k)
    out.push(main.slice(k, k + size))
    k += size
  }
  if (flowers.length) {
    out.push(flowers)
  }
  return out
})
const empty = computed(() => Math.max(0, 14 - body.value.length))

function add(t: string): void {
  if ((counts.value[t] ?? 0) < max(t) && body.value.length < 18) {
    tiles.value = sortTiles([...tiles.value, t])
  }
}
function remove(i: number): void {
  if (tiles.value[i] === 'jk') {
    const jokerIndex = tiles.value.slice(0, i).filter(t => t === 'jk').length
    jokerAs.value = jokerAs.value.filter((_, index) => index !== jokerIndex)
  }
  tiles.value = tiles.value.filter((_, j) => j !== i)
}
</script>

<template>
  <div>
    <TilePhoto
      v-model="tiles"
      v-model:joker-as="jokerAs"
      :staff="staff"
      @read="folded = true"
    />
    <div
      class="z-10 bg-white pt-2 pb-3 shadow-[0_8px_10px_-8px_rgb(0_0_0/.25)]"
      :class="jokerCount ? 'relative' : 'sticky'"
      :style="{ top: jokerCount ? undefined : props.stickyTop, marginInline: `calc(${props.pad} * -1)`, paddingInline: props.pad }"
    >
      <div class="mb-2 flex items-center justify-between gap-2">
        <p class="flex flex-wrap items-center gap-2 font-bold">
          <span><span class="num">{{ body.length }}</span> dari 14 ubin<template v-if="body.length > 14">
            , {{ body.length - 14 }} kuartet
          </template></span>
          <span
            v-if="body.length < 14"
            class="rounded-full bg-[var(--tema-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--tema-ink)]"
          >kurang {{ 14 - body.length }}</span>
        </p>
        <button
          v-if="tiles.length"
          class="btn btn-xs btn-line"
          @click="clear"
        >
          Kosongkan
        </button>
      </div>
      <div class="flex max-h-[34vh] flex-wrap items-end gap-x-3 gap-y-2 overflow-y-auto py-1">
        <div
          v-for="(g, gi) in groups"
          :key="gi"
          class="flex gap-0.5"
        >
          <MTile
            v-for="x in g"
            :key="x.i"
            :t="x.t"
            :size="50"
            :label="`Hapus ${tileLabel(x.t)}`"
            @click="remove(x.i)"
          />
        </div>
        <span
          v-for="i in empty"
          :key="`slot${i}`"
          class="h-[50px] w-[37px] rounded-md border-2 border-dashed border-[var(--tema-line)]"
          aria-hidden="true"
        />
      </div>
      <div
        v-if="jokerCount"
        class="mt-2 rounded-xl bg-[var(--tema-soft)] p-2.5"
      >
        <p class="mb-1.5 text-sm font-bold text-[var(--tema-ink)]">
          Joker jadi ubin apa?
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="n in jokerCount"
            :key="n"
            type="button"
            class="flex min-h-12 items-center gap-2 rounded-xl border-2 bg-white px-2 py-1 text-sm font-semibold"
            aria-haspopup="dialog"
            @click="choose(n - 1)"
          >
            Joker {{ n }}
            <MTile
              v-if="jokerAs[n - 1]"
              :t="jokerAs[n - 1]!"
              :size="40"
            />
            <span v-else>Otomatis</span>
            <UIcon name="i-lucide-chevron-down" />
          </button>
        </div>
        <dialog
          ref="palette"
          class="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl bg-white p-4 text-ink backdrop:bg-black/50"
          :aria-label="`Pilih ubin untuk Joker ${choosing + 1}`"
          @keydown.esc.stop
        >
          <div class="mb-3 flex items-center justify-between gap-2">
            <b>Pilih ubin untuk Joker {{ choosing + 1 }}</b>
            <button
              type="button"
              class="btn btn-sm btn-line"
              @click="palette?.close()"
            >
              Tutup
            </button>
          </div>
          <button
            type="button"
            class="btn btn-line mb-2 w-full"
            @click="setJoker(choosing, '')"
          >
            Otomatis (poin terbesar)
          </button>
          <TilePalette @pick="setJoker(choosing, $event)" />
        </dialog>
      </div>
      <p class="mt-1 text-xs text-ink/60">
        {{ folded ? 'Ketuk ubin untuk menghapus.' : 'Ketuk ubin di bawah untuk menambah. Ketuk ubin di atas untuk menghapus.' }}
      </p>
      <button
        v-if="folded"
        type="button"
        class="btn btn-line mt-2 w-full"
        @click="folded = false"
      >
        <UIcon
          name="i-lucide-plus"
          class="size-4"
        /> Tambah ubin
      </button>
      <div
        v-else
        class="no-bar mt-2 flex gap-1 overflow-x-auto rounded-full bg-[var(--tema-soft)] p-1"
        role="tablist"
      >
        <button
          v-for="[k, l] in TABS"
          :key="k"
          role="tab"
          :aria-selected="tab === k"
          class="min-h-10 flex-auto whitespace-nowrap rounded-full px-2.5 text-sm font-bold"
          :class="tab === k ? 'bg-[var(--tema)] text-white shadow' : 'text-[var(--tema-ink)]'"
          @click="tab = k"
        >
          {{ l }}
        </button>
      </div>
    </div>
    <template v-if="!folded && tab === 'angka'">
      <div
        v-for="s in SUITS"
        :key="s"
        class="mt-4"
      >
        <p class="mb-2 text-xs font-bold tracking-wider text-ink/60 uppercase">
          {{ SUIT_NAME[s] }}
        </p>
        <div class="grid grid-cols-5 justify-items-center gap-x-2 gap-y-3">
          <MTile
            v-for="n in 9"
            :key="n"
            :t="s + n"
            :size="72"
            :badge="counts[s + n]"
            :dim="(counts[s + n] ?? 0) >= 4"
            @click="add(s + n)"
          />
        </div>
      </div>
    </template>
    <div
      v-else-if="!folded"
      class="mt-4 grid grid-cols-4 justify-items-center gap-x-2 gap-y-3"
    >
      <MTile
        v-for="t in list"
        :key="t"
        :t="t"
        :size="72"
        :badge="counts[t]"
        :dim="(counts[t] ?? 0) >= max(t)"
        @click="add(t)"
      />
    </div>
  </div>
</template>
