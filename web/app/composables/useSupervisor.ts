import { ref } from 'vue'
import { ApiError } from '~/utils/api-error'

export interface Approval { staff_id: number, pin: string }

/**
 * Persetujuan supervisor: coba dulu tanpa PIN. Kalau server minta (403 "supervisor"), tampilkan dialog
 * pilih supervisor dan PIN, lalu ulangi. `prompt` dipasang ke komponen SupervisorPrompt.
 */
export function useSupervisor() {
  const prompt = ref<{ message: string, ok: (a: Approval) => void, cancel: () => void } | null>(null)

  function withSup<T>(fn: (approval?: Approval) => Promise<T>): Promise<T> {
    return fn(undefined).catch((e: unknown) => {
      if (!(e instanceof ApiError) || e.status !== 403 || !/supervisor/i.test(e.message)) {
        throw e
      }
      return new Promise<T>((resolve, reject) => {
        prompt.value = {
          message: e.message,
          ok: (approval) => {
            prompt.value = null
            fn(approval).then(resolve, reject)
          },
          cancel: () => {
            prompt.value = null
            reject(new Error('Dibatalkan.'))
          },
        }
      })
    })
  }

  return { prompt, withSup }
}
