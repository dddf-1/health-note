import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type HealthNoteDB } from './db'
import { finishWorkout, getWorkoutSets, setDone, startWorkout, updateSetValues, updateWorkoutMemo } from './repo'
import { getWorkoutShareText } from './share'

let db: HealthNoteDB

beforeEach(async () => {
  db = createDb(`test-${crypto.randomUUID()}`)
  await db.open()
})
afterEach(async () => {
  await db.delete()
})

// 2026-11-24 (화) 19:05
const START = new Date(2026, 10, 24, 19, 5).getTime()

async function workout(weights: number[], reps: number) {
  const id = await startWorkout(db, 1, { now: START })
  const sets = await getWorkoutSets(db, id)
  let t = START
  for (const [i, s] of sets.entries()) {
    if (i >= weights.length) break
    await updateSetValues(db, s.id, { weightKg: weights[i], reps })
    await setDone(db, s.id, true, (t += 60_000))
  }
  await finishWorkout(db, id, { now: START + 45 * 60_000 })
  return id
}

describe('운동 공유 글', () => {
  it('루틴·날짜, 시간·세트·볼륨, 종목별 세트를 한 줄씩', async () => {
    const id = await workout([60, 60, 60], 10)
    const text = await getWorkoutShareText(db, id)
    const lines = text.split('\n')
    expect(lines[0]).toBe('🏋️ 가슴·삼두 · 11월 24일 (화)')
    expect(lines[1]).toBe('45분 · 3세트 · 1,800kg')
    expect(lines[2]).toBe('')
    expect(lines[3]).toMatch(/^\S.* 60kg × 10, 10, 10$/)
    expect(text).not.toContain('📝')
  })

  it('무게가 다르면 세트마다, 메모는 맨 끝 (저장 전 메모를 넘기면 그걸로)', async () => {
    const id = await workout([60, 62.5], 8)
    await updateWorkoutMemo(db, id, '저장된 메모')
    const text = await getWorkoutShareText(db, id)
    expect(text).toContain(' 60×8, 62.5×8\n')
    // 같은 운동 안에서 앞 세트보다 무거우면 최고 기록 (요약 화면과 같은 기준)
    expect(text).toMatch(/\n\n🏆 .* 62\.5kg × 8 최고 기록\n\n📝 저장된 메모$/)
    expect(await getWorkoutShareText(db, id, { memo: '  새 메모 ' })).toMatch(/\n\n📝 새 메모$/)
  })
})
