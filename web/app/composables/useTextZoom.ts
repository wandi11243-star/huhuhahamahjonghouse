import { computed, ref } from 'vue'

/** Ukuran tulisan yang bisa dipilih pemain, dalam persen dari ukuran normal. */
export const ZOOM_STEPS = [90, 100, 115, 130, 150] as const
const KEY = 'huhu-zoom'
const level = ref(100)
let loaded = false

/**
 * Perbesar dan perkecil tampilan halaman pemain. Semua ukuran memakai rem, jadi cukup mengubah ukuran huruf dasar.
 * Pilihan disimpan di HP. Halaman kasir dan TV tidak ikut (lihat app.vue).
 */
export function useTextZoom() {
  if (typeof window !== 'undefined' && !loaded) {
    loaded = true
    const saved = Number(localStorage.getItem(KEY))
    if ((ZOOM_STEPS as readonly number[]).includes(saved)) {
      level.value = saved
    }
  }
  const index = computed(() => ZOOM_STEPS.indexOf(level.value as typeof ZOOM_STEPS[number]))
  const set = (v: number): void => {
    level.value = v
    localStorage.setItem(KEY, String(v))
  }
  return {
    level,
    canUp: computed(() => index.value < ZOOM_STEPS.length - 1),
    canDown: computed(() => index.value > 0),
    up: () => set(ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, index.value + 1)]!),
    down: () => set(ZOOM_STEPS[Math.max(0, index.value - 1)]!),
    /** Pasang ukuran pilihan ke halaman, atau kembalikan ke normal bila on false. */
    apply: (on: boolean): void => {
      document.documentElement.style.fontSize = on && level.value !== 100 ? `${level.value}%` : ''
    },
  }
}
