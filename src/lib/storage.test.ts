import { describe, expect, it, vi } from 'vitest'
import { ensurePersistentStorage } from './storage'

describe('저장 공간 보호', () => {
  it('이미 보호 중이면 다시 요청하지 않는다', async () => {
    const persist = vi.fn(async () => true)
    expect(await ensurePersistentStorage({ persisted: async () => true, persist })).toBe('protected')
    expect(persist).not.toHaveBeenCalled()
  })

  it('요청해서 허락받으면 보호, 거절되거나 오류면 보호 안 됨', async () => {
    expect(await ensurePersistentStorage({ persisted: async () => false, persist: async () => true })).toBe('protected')
    expect(await ensurePersistentStorage({ persisted: async () => false, persist: async () => false })).toBe(
      'not-protected',
    )
    expect(
      await ensurePersistentStorage({
        persisted: async () => false,
        persist: async () => {
          throw new Error('x')
        },
      }),
    ).toBe('not-protected')
  })

  it('지원하지 않는 브라우저', async () => {
    expect(await ensurePersistentStorage(undefined)).toBe('unsupported')
  })
})
