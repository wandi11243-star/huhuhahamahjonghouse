import { onBeforeUnmount, onMounted, reactive, ref, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'

export interface PageMeta { page: number, per_page: number, total: number, last_page: number }

/**
 * Daftar berhalaman dari server. Saringan dan nomor halaman tersimpan di alamat, jadi tetap sama saat dimuat ulang
 * atau tautannya dikirim. Mengganti saringan kembali ke halaman 1.
 */
export function useList<T, M extends object = object>(path: MaybeRefOrGetter<string>, defaults: Record<string, string> = {}) {
  const { paged } = useApi()
  const route = useRoute()
  const router = useRouter()
  const text = (v: unknown): string => (typeof v === 'string' ? v : '')
  const filters = reactive<Record<string, string>>(Object.fromEntries(Object.entries(defaults).map(([k, d]) => [k, text(route.query[k]) || d])))
  const page = ref(Math.max(1, Number(route.query.page) || 1))
  const rows = ref<T[] | null>(null) as Ref<T[] | null>
  const meta = ref<(PageMeta & M) | null>(null) as Ref<(PageMeta & M) | null>
  const error = ref('')
  const loading = ref(false)
  let turn = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  async function load(): Promise<void> {
    const mine = ++turn
    loading.value = true
    try {
      const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''))
      const res = await paged<T[], PageMeta & M>(toValue(path), { ...query, page: page.value })
      if (mine !== turn) return
      // Baris terakhir di halaman terakhir baru saja dihapus: mundur ke halaman yang masih ada.
      if (page.value > res.meta.last_page) {
        page.value = res.meta.last_page
        return
      }
      rows.value = res.data
      meta.value = res.meta
      error.value = ''
    }
    catch (e) {
      if (mine === turn) error.value = (e as Error).message
    }
    finally {
      if (mine === turn) loading.value = false
    }
  }

  function remember(): void {
    const query: Record<string, unknown> = { ...route.query }
    for (const [k, d] of Object.entries(defaults)) {
      if (filters[k] && filters[k] !== d) query[k] = filters[k]
      else query[k] = undefined
    }
    if (page.value > 1) query.page = String(page.value)
    else query.page = undefined
    void router.replace({ query: query as typeof route.query })
  }

  onMounted(load)
  onBeforeUnmount(() => {
    turn++
    clearTimeout(timer)
  })
  watch(page, () => {
    clearTimeout(timer)
    remember()
    void load()
  })
  // Alamat berganti (misalnya rentang tanggal laporan): mulai lagi dari halaman 1.
  watch(() => toValue(path), () => {
    if (page.value !== 1) page.value = 1
    else void load()
  })
  watch(filters, () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (page.value !== 1) {
        page.value = 1
        return
      }
      remember()
      void load()
    }, 250)
  })

  return { rows, meta, page, filters, error, loading, reload: load }
}
