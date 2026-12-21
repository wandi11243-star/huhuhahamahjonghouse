import { ref } from 'vue'

/** Warna tema halaman pemain. Warnanya ada di main.css (.tema-hijau, .tema-merah, .tema-oranye). */
export const TEMA = [
  { key: 'hijau', label: 'Hijau', color: '#0f6e36' },
  { key: 'merah', label: 'Merah', color: '#9f2a2c' },
  { key: 'oranye', label: 'Oranye', color: '#b8581c' },
] as const
export type TemaKey = typeof TEMA[number]['key']

const KEY = 'huhu-tema'
const tema = ref<TemaKey>('hijau')
let loaded = false

/**
 * Pilihan warna tema tiap pemain, disimpan di HP. Hanya halaman pemain yang memakainya (kelas .theme-light);
 * kasir dan TV tetap hijau (lihat app.vue).
 */
export function useTema() {
  if (typeof window !== 'undefined' && !loaded) {
    loaded = true
    const saved = localStorage.getItem(KEY)
    if (TEMA.some(t => t.key === saved)) {
      tema.value = saved as TemaKey
    }
  }
  return {
    tema,
    set: (v: TemaKey): void => {
      tema.value = v
      localStorage.setItem(KEY, v)
    },
    /** Pasang kelas tema ke halaman, atau lepas bila on false (kasir dan TV). */
    apply: (on: boolean): void => {
      const html = document.documentElement
      for (const t of TEMA) {
        html.classList.toggle(`tema-${t.key}`, on && t.key === tema.value)
      }
      const bar = on ? TEMA.find(t => t.key === tema.value)?.color : TEMA[0].color
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar ?? '#0F6E36')
    },
  }
}
