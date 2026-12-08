import { describe, expect, it } from 'vitest'
import { toApiError, API_FALLBACK_MESSAGE } from '~/utils/api-error'

describe('toApiError', () => {
  it('memakai pesan dari amplop error server', () => {
    const e = toApiError(422, { error: { code: 'validasi', message: 'PIN harus 6 angka.', details: { pin: ['x'] } } })
    expect(e.message).toBe('PIN harus 6 angka.')
    expect(e.status).toBe(422)
    expect(e.code).toBe('validasi')
  })

  it('jatuh ke pesan umum bila respons bukan amplop', () => {
    const e = toApiError(502, null)
    expect(e.message).toBe(API_FALLBACK_MESSAGE)
    expect(e.code).toBe('jaringan')
  })
})
