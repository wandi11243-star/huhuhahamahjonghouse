import { reactive } from 'vue'

/**
 * Hitungan kerja yang sedang berjalan, dibaca oleh AppBusy.
 * reads = muatan data pertama sebuah layar (bukan penyegaran berkala), writes = simpan, hapus, bayar, dan sejenisnya.
 */
export const busy = reactive({ reads: 0, writes: 0, openedAt: 0 })

/** Bacaan dalam 2 detik setelah pindah layar dianggap muatan pertama layar itu. */
export const justOpened = (): boolean => Date.now() - busy.openedAt < 2000

export async function track<T>(kind: 'reads' | 'writes', work: Promise<T>): Promise<T> {
  busy[kind]++
  try {
    return await work
  }
  finally {
    busy[kind] = Math.max(0, busy[kind] - 1)
  }
}
