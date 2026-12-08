/** Bentuk error dari server: {"error": {"code", "message", "details"}} */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

const FALLBACK = 'Tidak bisa terhubung ke server. Cek internet.'

/** Mengubah respons gagal menjadi ApiError berpesan Bahasa Indonesia. */
export function toApiError(status: number, body: unknown): ApiError {
  const err = (body as { error?: { code?: string, message?: string, details?: unknown } } | null)?.error
  return new ApiError(err?.message ?? FALLBACK, status, err?.code ?? 'jaringan', err?.details)
}

export { FALLBACK as API_FALLBACK_MESSAGE }
