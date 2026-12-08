// +/− 길게 누르기: 한 번 누르면 한 칸, 누르고 있으면 계속 (F-06)

/** 이만큼 누르고 있으면 반복 시작 */
export const HOLD_DELAY_MS = 400
/** 반복 간격 (처음) */
export const HOLD_INTERVAL_MS = 120
/** 이만큼 반복하면 더 빨리 */
export const HOLD_FAST_AFTER = 10
export const HOLD_FAST_INTERVAL_MS = 60
/** 손가락이 이만큼 움직이면 (밀어서 삭제 등) 반복을 멈춘다 */
export const HOLD_MOVE_CANCEL_PX = 10

export interface HoldRepeat {
  /** action: 이번 누름 동안 반복할 일 (누를 때의 최신 값) */
  press: (x: number, y: number, action: () => void) => void
  move: (x: number, y: number) => void
  release: () => void
  /** 버튼 click: 반복이 있었으면 무시 (손을 뗄 때 한 칸 더 가지 않게) */
  click: (action: () => void) => void
}

export function createHoldRepeat(): HoldRepeat {
  let delay: ReturnType<typeof setTimeout> | undefined
  let repeat: ReturnType<typeof setTimeout> | undefined
  let repeated = false
  let start: { x: number; y: number } | null = null

  const stop = () => {
    clearTimeout(delay)
    clearTimeout(repeat)
    delay = undefined
    repeat = undefined
    start = null
  }

  const tick = (action: () => void, count: number) => {
    action()
    repeat = setTimeout(() => tick(action, count + 1), count >= HOLD_FAST_AFTER ? HOLD_FAST_INTERVAL_MS : HOLD_INTERVAL_MS)
  }

  return {
    press: (x, y, action) => {
      stop()
      repeated = false
      start = { x, y }
      delay = setTimeout(() => {
        repeated = true
        tick(action, 1)
      }, HOLD_DELAY_MS)
    },
    move: (x, y) => {
      if (start && Math.hypot(x - start.x, y - start.y) > HOLD_MOVE_CANCEL_PX) stop()
    },
    release: stop,
    click: (action) => {
      if (repeated) {
        repeated = false
        return
      }
      action()
    },
  }
}
