import { ref } from 'vue'

const KEY = 'huhu-pelajaran'
const read = ref<string[]>([])
let loaded = false

/** Pelajaran yang sudah dibaca, disimpan di HP ini saja (tidak perlu login). */
export function useLessons() {
  if (typeof window !== 'undefined' && !loaded) {
    loaded = true
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
      read.value = Array.isArray(saved) ? saved.filter((s): s is string => typeof s === 'string') : []
    }
    catch {
      read.value = []
    }
  }
  return {
    read,
    done: (slug: string): boolean => read.value.includes(slug),
    mark: (slug: string, on: boolean): void => {
      read.value = on ? [...new Set([...read.value, slug])] : read.value.filter(s => s !== slug)
      localStorage.setItem(KEY, JSON.stringify(read.value))
    },
  }
}
