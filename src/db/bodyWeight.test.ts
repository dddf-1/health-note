import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type HealthNoteDB } from './db'
import {
  BODY_WEIGHT_RECENT,
  deleteBodyWeight,
  getBodyWeightSummary,
  localDateKey,
  saveBodyWeight,
} from './bodyWeight'

let db: HealthNoteDB

beforeEach(async () => {
  db = createDb(`test-${crypto.randomUUID()}`)
  await db.open()
})
afterEach(async () => {
  await db.delete()
})

const day = (d: number, h = 8) => new Date(2026, 11, d, h).getTime()

describe('체중 기록', () => {
  it('하루에 하나, 같은 날 다시 적으면 덮어쓴다', async () => {
    await saveBodyWeight(db, 72.4, day(1, 7))
    await saveBodyWeight(db, 72.13333, day(1, 22))
    expect(await db.bodyWeights.toArray()).toEqual([{ date: '2026-12-01', weightKg: 72.13, recordedAt: day(1, 22) }])
  })

  it('말이 안 되는 값은 거절', async () => {
    await expect(saveBodyWeight(db, 5)).rejects.toThrow('20~300kg')
    await expect(saveBodyWeight(db, 400)).rejects.toThrow('20~300kg')
    await expect(saveBodyWeight(db, Number.NaN)).rejects.toThrow('20~300kg')
    expect(await db.bodyWeights.count()).toBe(0)
  })

  it('요약: 오늘 값, 최신·직전, 최근 기록은 오래된 것부터', async () => {
    expect(await getBodyWeightSummary(db, day(5))).toEqual({ recent: [] })
    await saveBodyWeight(db, 73, day(1))
    await saveBodyWeight(db, 72.5, day(3))
    const s = await getBodyWeightSummary(db, day(5))
    expect(s.today).toBeUndefined()
    expect(s.latest?.weightKg).toBe(72.5)
    expect(s.previous?.weightKg).toBe(73)
    expect(s.recent.map((b) => b.date)).toEqual(['2026-12-01', '2026-12-03'])
    expect((await getBodyWeightSummary(db, day(3, 23))).today?.weightKg).toBe(72.5)
  })

  it('최근 기록은 정해진 수만큼, 지우기', async () => {
    for (let d = 1; d <= BODY_WEIGHT_RECENT + 3; d++) await saveBodyWeight(db, 70 + d / 10, day(d))
    const s = await getBodyWeightSummary(db, day(20))
    expect(s.recent).toHaveLength(BODY_WEIGHT_RECENT)
    expect(s.recent[0].date).toBe(localDateKey(day(4)))
    await deleteBodyWeight(db, localDateKey(day(BODY_WEIGHT_RECENT + 3)))
    expect((await getBodyWeightSummary(db, day(20))).latest?.date).toBe(localDateKey(day(BODY_WEIGHT_RECENT + 2)))
  })
})

describe('DB 업그레이드 (v1 → v2)', () => {
  it('기존 기록은 그대로, 체중 표가 생긴다', async () => {
    const name = `test-${crypto.randomUUID()}`
    const old = new Dexie(name)
    old.version(1).stores({
      exercises: '++id, name, bodyPart',
      routines: '++id, order',
      routineItems: '++id, routineId',
      workouts: '++id, status, startedAt, finishedAt, routineId',
      workoutSets: '++id, workoutId, exerciseId',
      settings: 'id',
    })
    await old.table('workouts').add({ startedAt: 1, finishedAt: 2, status: 'done' })
    old.close()

    const upgraded = createDb(name)
    await upgraded.open()
    expect(await upgraded.workouts.count()).toBe(1)
    await saveBodyWeight(upgraded, 70)
    expect(await upgraded.bodyWeights.count()).toBe(1)
    await upgraded.delete()
  })
})
