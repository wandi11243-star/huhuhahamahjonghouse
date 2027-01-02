import { ApiError, toApiError, API_FALLBACK_MESSAGE } from '~/utils/api-error'
import { justOpened, track } from '~/utils/busy'

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: Record<string, unknown>
  query?: Record<string, string | number | boolean | undefined>
}

let csrfReady = false

function xsrfToken(): string {
  const m = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)
  return m?.[1] ? decodeURIComponent(m[1]) : ''
}

/**
 * Klien API: same-origin, cookie session (Sanctum SPA), CSRF otomatis,
 * amplop {data, meta} dibongkar, error dilempar sebagai ApiError.
 */
export function useApi() {
  /** Simpan, hapus, dan sejenisnya ikut dihitung supaya layar "Memproses…" muncul bila lama. */
  function call<T = unknown>(path: string, opts: Options = {}): Promise<T> {
    const method = opts.method ?? (opts.body ? 'POST' : 'GET')
    if (method !== 'GET') return track('writes', send<T>(path, method, opts))
    return justOpened() ? track('reads', send<T>(path, method, opts)) : send<T>(path, method, opts)
  }

  /** Seperti get, tetapi ikut membawa meta (halaman, jumlah baris). Untuk daftar berhalaman. */
  const paged = <T, M>(path: string, query?: Options['query']): Promise<{ data: T, meta: M }> => {
    const request = sendFull<{ data: T, meta: M }>(path, 'GET', { query })
    return justOpened() ? track('reads', request) : request
  }

  const send = async <T>(path: string, method: NonNullable<Options['method']>, opts: Options): Promise<T> => (await sendFull<{ data: T }>(path, method, opts)).data

  async function sendFull<T>(path: string, method: NonNullable<Options['method']>, opts: Options): Promise<T> {
    if (method !== 'GET' && !csrfReady) {
      await fetch('/sanctum/csrf-cookie', { credentials: 'same-origin' })
      csrfReady = true
    }
    const url = new URL('/api/v1' + path, window.location.origin)
    for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v))

    let res: Response
    try {
      res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
          ...(method !== 'GET' ? { 'X-XSRF-TOKEN': xsrfToken() } : {}),
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      })
    }
    catch {
      throw new ApiError(API_FALLBACK_MESSAGE, 0, 'jaringan')
    }

    let json: unknown = null
    try {
      json = await res.json()
    }
    catch {
      // respons kosong
    }
    if (!res.ok) {
      if (res.status === 419) {
        csrfReady = false
      }
      throw toApiError(res.status, json)
    }
    // Jawaban sukses tanpa isi tidak punya amplop.
    return (json ?? {}) as T
  }

  return { call, paged, get: <T>(p: string, query?: Options['query']) => call<T>(p, { query }), post: <T>(p: string, body: Options['body'] = {}) => call<T>(p, { method: 'POST', body }) }
}
