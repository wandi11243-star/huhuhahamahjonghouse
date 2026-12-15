import { describe, expect, it } from 'vitest'
import { busy, justOpened, track } from '~/utils/busy'

describe('busy', () => {
  it('counts work while it runs, also when it fails', async () => {
    let done!: () => void
    const work = track('writes', new Promise<void>((r) => {
      done = r
    }))
    expect(busy.writes).toBe(1)
    done()
    await work
    expect(busy.writes).toBe(0)
    await expect(track('reads', Promise.reject(new Error('x')))).rejects.toThrow('x')
    expect(busy.reads).toBe(0)
  })

  it('treats reads right after opening a screen as its first load', () => {
    busy.openedAt = Date.now()
    expect(justOpened()).toBe(true)
    busy.openedAt = Date.now() - 5000
    expect(justOpened()).toBe(false)
  })
})
