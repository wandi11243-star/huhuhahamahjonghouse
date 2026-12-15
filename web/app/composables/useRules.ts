import { computed, ref } from 'vue'
import { useApi } from '~/composables/useApi'
import { RULESETS, registerRules, type RuleDef } from '~/utils/mahjong'

interface RulesPayload { main: string, rules: RuleDef[], all: RuleDef[], off: string[] }

let loading: Promise<void> | null = null
/** Satu salinan untuk seluruh aplikasi (SPA, tanpa SSR). */
const payload = ref<RulesPayload | null>(null)

function load(get: ReturnType<typeof useApi>['get'], force = false): Promise<void> {
  if (force || !loading) {
    loading = get<RulesPayload>('/public/rules')
      .then((p) => {
        registerRules(p.all)
        payload.value = p
      })
      .catch(() => {
        loading = null
      })
  }
  return loading
}

/**
 * Aturan main dari server: bawaan dan buatan pemilik. Didaftarkan ke RULESETS supaya hitungan skor di layar
 * memakai angka yang sama dengan server. Dimuat sekali per kunjungan; reload() setelah pengaturan berubah.
 */
export function useRules() {
  const { get } = useApi()
  if (typeof window !== 'undefined') {
    void load(get)
  }
  return {
    /** Aturan yang menyala (bisa dipilih). */
    rules: computed<RuleDef[]>(() => payload.value?.rules ?? Object.values(RULESETS)),
    /** Semua aturan yang tidak diarsipkan, termasuk yang dimatikan. */
    all: computed<RuleDef[]>(() => payload.value?.all ?? Object.values(RULESETS)),
    main: computed(() => payload.value?.main ?? 'orama108'),
    off: computed(() => payload.value?.off ?? []),
    loaded: computed(() => payload.value !== null),
    reload: () => load(get, true),
  }
}
