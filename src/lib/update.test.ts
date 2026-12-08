import { describe, expect, it, vi } from 'vitest'
import { UPDATE_CHECK_GAP_MS, watchForUpdates } from './update'

function setup(hasController: boolean) {
  const listeners: Record<string, Array<() => void>> = {}
  const on = (type: string, fn: () => void) => {
    ;(listeners[type] ??= []).push(fn)
  }
  const update = vi.fn(async () => undefined)
  let time = 0
  const doc = { visibilityState: 'visible' as DocumentVisibilityState, addEventListener: on }
  const container = {
    controller: hasController ? ({} as ServiceWorker) : null,
    getRegistration: vi.fn(async () => ({ update }) as unknown as ServiceWorkerRegistration),
    addEventListener: on,
  }
  const onReady = vi.fn()
  watchForUpdates(onReady, {
    container: container as never,
    doc: doc as never,
    now: () => time,
  })
  const fire = (type: string) => listeners[type]?.forEach((fn) => fn())
  return { onReady, update, doc, fire, advance: (ms: number) => (time += ms) }
}

describe('새 버전 알림', () => {
  it('새 버전이 자리를 잡으면 한 번만 알린다', () => {
    const t = setup(true)
    t.fire('controllerchange')
    t.fire('controllerchange')
    expect(t.onReady).toHaveBeenCalledTimes(1)
  })

  it('처음 설치될 때는 알리지 않는다', () => {
    const t = setup(false)
    t.fire('controllerchange')
    expect(t.onReady).not.toHaveBeenCalled()
  })

  it('앱으로 돌아오면 확인하되, 너무 자주는 안 한다', async () => {
    const t = setup(true)
    t.fire('visibilitychange')
    await Promise.resolve()
    expect(t.update).not.toHaveBeenCalled()

    t.advance(UPDATE_CHECK_GAP_MS)
    t.fire('visibilitychange')
    await new Promise((r) => setTimeout(r, 0))
    expect(t.update).toHaveBeenCalledTimes(1)

    t.advance(1000)
    t.fire('visibilitychange')
    await new Promise((r) => setTimeout(r, 0))
    expect(t.update).toHaveBeenCalledTimes(1)
  })

  it('숨겨질 때는 확인하지 않는다', async () => {
    const t = setup(true)
    t.advance(UPDATE_CHECK_GAP_MS)
    t.doc.visibilityState = 'hidden'
    t.fire('visibilitychange')
    await new Promise((r) => setTimeout(r, 0))
    expect(t.update).not.toHaveBeenCalled()
  })

  it('서비스 워커를 지원하지 않으면 아무것도 안 한다', () => {
    const doc = { visibilityState: 'visible' as const, addEventListener: vi.fn() }
    expect(() => watchForUpdates(vi.fn(), { container: undefined, doc, now: Date.now })).not.toThrow()
    expect(doc.addEventListener).not.toHaveBeenCalled()
  })
})
