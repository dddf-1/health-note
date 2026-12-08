import { describe, expect, it } from 'vitest'
import { parseSavedRest } from './restStore'

const NOW = 1_000_000
const raw = (v: object) => JSON.stringify(v)

describe('휴식 타이머 이어가기', () => {
  it('같은 운동의 안 끝난 휴식은 이어간다', () => {
    expect(parseSavedRest(raw({ workoutId: 3, endsAt: NOW + 30_000, totalMs: 90_000 }), 3, NOW)).toEqual({
      workoutId: 3,
      endsAt: NOW + 30_000,
      totalMs: 90_000,
    })
  })

  it('다른 운동·이미 끝난 휴식·이상한 값은 버린다', () => {
    expect(parseSavedRest(raw({ workoutId: 2, endsAt: NOW + 30_000, totalMs: 90_000 }), 3, NOW)).toBeNull()
    expect(parseSavedRest(raw({ workoutId: 3, endsAt: NOW - 1, totalMs: 90_000 }), 3, NOW)).toBeNull()
    expect(parseSavedRest(raw({ workoutId: 3, endsAt: NOW + 600_000, totalMs: 90_000 }), 3, NOW)).toBeNull()
    expect(parseSavedRest(raw({ workoutId: 3, endsAt: 'x', totalMs: 90_000 }), 3, NOW)).toBeNull()
    expect(parseSavedRest('{망가짐', 3, NOW)).toBeNull()
    expect(parseSavedRest(null, 3, NOW)).toBeNull()
  })
})
