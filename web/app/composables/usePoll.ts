import { onBeforeUnmount, onMounted, ref, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { useApi } from '~/composables/useApi'
import { track } from '~/utils/busy'

/**
 * Ambil data berkala (alamat boleh reaktif, data dimuat ulang saat alamat berganti). Berhenti saat tab tersembunyi supaya hemat kuota, dan berhenti saat komponen dilepas.
 */
export function usePoll<T>(path: MaybeRefOrGetter<string>, ms = 3000) {
  const { get } = useApi()
  const data = ref<T | null>(null) as Ref<T | null>
  const error = ref<Error | null>(null)
  const requests = new Map<string, Promise<void>>()
  let timer: ReturnType<typeof setInterval> | undefined
  let disposed = false
  /** Muatan pertama tiap alamat ditandai sebagai "Memuat data…"; penyegaran berkala tidak. */
  let firstDone = false

  async function load(): Promise<void> {
    const p = toValue(path)
    if (!p || disposed) {
      return
    }

    const pending = requests.get(p)
    if (pending) return pending

    const first = !firstDone
    firstDone = true
    const fetching = get<T>(p)
    const request = (first ? track('reads', fetching) : fetching).then((result) => {
      if (!disposed && toValue(path) === p) {
        data.value = result
        error.value = null
      }
    }).catch((e: Error) => {
      if (!disposed && toValue(path) === p) error.value = e
    }).finally(() => {
      requests.delete(p)
    })
    requests.set(p, request)
    return request
  }

  onMounted(() => {
    void load()
    watch(() => toValue(path), () => {
      firstDone = false
      data.value = null
      error.value = null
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
    disposed = true
    if (timer) {
      clearInterval(timer)
    }
  })

  async function reload() {
    const pending = requests.get(toValue(path))
    if (pending) await pending
    await load()
  }

  return { data, error, reload }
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
