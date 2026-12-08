import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createHoldRepeat,
  HOLD_DELAY_MS,
  HOLD_FAST_AFTER,
  HOLD_FAST_INTERVAL_MS,
  HOLD_INTERVAL_MS,
  HOLD_MOVE_CANCEL_PX,
} from './holdRepeat'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('+/− 길게 누르기', () => {
  it('짧게 누르면 한 칸', () => {
    const action = vi.fn()
    const h = createHoldRepeat()
    h.press(0, 0, action)
    vi.advanceTimersByTime(HOLD_DELAY_MS - 1)
    h.release()
    h.click(action)
    expect(action).toHaveBeenCalledTimes(1)
  })

  it('누르고 있으면 계속, 손을 떼면 멈추고 떼는 순간의 click 은 무시', () => {
    const action = vi.fn()
    const h = createHoldRepeat()
    h.press(0, 0, action)
    vi.advanceTimersByTime(HOLD_DELAY_MS) // 1
    vi.advanceTimersByTime(HOLD_INTERVAL_MS * 2) // 3
    expect(action).toHaveBeenCalledTimes(3)
    h.release()
    h.click(action)
    vi.advanceTimersByTime(1000)
    expect(action).toHaveBeenCalledTimes(3)
    // 다음 짧은 누름은 다시 한 칸
    h.press(0, 0, action)
    h.release()
    h.click(action)
    expect(action).toHaveBeenCalledTimes(4)
  })

  it('오래 누르면 더 빨라진다', () => {
    const action = vi.fn()
    const h = createHoldRepeat()
    h.press(0, 0, action)
    vi.advanceTimersByTime(HOLD_DELAY_MS + HOLD_INTERVAL_MS * (HOLD_FAST_AFTER - 1))
    expect(action).toHaveBeenCalledTimes(HOLD_FAST_AFTER)
    vi.advanceTimersByTime(HOLD_FAST_INTERVAL_MS * 5)
    expect(action).toHaveBeenCalledTimes(HOLD_FAST_AFTER + 5)
    h.release()
  })

  it('손가락이 움직이면 (밀어서 삭제) 반복하지 않는다', () => {
    const action = vi.fn()
    const h = createHoldRepeat()
    h.press(0, 0, action)
    h.move(HOLD_MOVE_CANCEL_PX + 1, 0)
    vi.advanceTimersByTime(2000)
    expect(action).not.toHaveBeenCalled()
  })
})
