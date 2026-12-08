import { onBeforeUnmount, onMounted, ref, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { useApi } from '~/composables/useApi'

/**
 * Ambil data berkala (alamat boleh reaktif, data dimuat ulang saat alamat berganti). Berhenti saat tab tersembunyi supaya hemat kuota, dan berhenti saat komponen dilepas.
 */
export function usePoll<T>(path: MaybeRefOrGetter<string>, ms = 3000) {
  const { get } = useApi()
  const data = ref<T | null>(null) as Ref<T | null>
  const error = ref<Error | null>(null)
  let timer: ReturnType<typeof setInterval> | undefined

  async function load(): Promise<void> {
    const p = toValue(path)
    if (!p) {
      return
    }
    try {
      data.value = await get<T>(p)
      error.value = null
    }
    catch (e) {
      error.value = e as Error
    }
  }

  onMounted(() => {
    void load()
    watch(() => toValue(path), () => {
      data.value = null
      void load()
    })
    if (ms > 0) {
      timer = setInterval(() => {
        if (!document.hidden) {
          void load()
        }
      }, ms)
    }
  })
  onBeforeUnmount(() => {
    if (timer) {
      clearInterval(timer)
    }
  })

  return { data, error, reload: load }
}

/** Jam berdetak untuk hitung mundur dan lama main. */
export function useNow(ms = 1000) {
  const now = ref(Date.now())
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    timer = setInterval(() => {
      now.value = Date.now()
    }, ms)
  })
  onBeforeUnmount(() => {
    if (timer) {
      clearInterval(timer)
    }
  })

  return now
}
