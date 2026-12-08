// 관리 기능 — 기능 정의서 F-01·F-09·F-13·F-16·F-17
import type { HealthNoteDB } from './db'
import { BODY_PART_LABELS, DEFAULT_SETTINGS } from './types'
import type { BodyPart, Exercise, RoutineItem, Settings, WeightUnit, WorkoutSet } from './types'
import { autofillValue } from '../domain/rules'
import {
  getPreviousSessionSets,
  getSettings,
  getWorkoutSets,
  ROUTINE_SETS_MAX,
  ROUTINE_SETS_MIN,
  validateRoutineInput,
  ValidationError,
} from './repo'
import type { RoutineInput } from './repo'

// ── F-17 설정 ─────────────────────────────────────────

export const REST_MIN = 15
export const REST_MAX = 600
export const GOAL_MIN = 1
export const GOAL_MAX = 7
export const WEIGHT_STEPS: Record<WeightUnit, number[]> = {
  kg: [1, 1.25, 2.5, 5],
  lb: [2.5, 5, 10],
}
export const DEFAULT_STEP: Record<WeightUnit, number> = { kg: 2.5, lb: 5 }

/** 설정 바꾸기. 단위를 바꾸면 증감 단위도 그 단위의 기본값으로 */
export async function updateSettings(
  db: HealthNoteDB,
  patch: Partial<Omit<Settings, 'id'>>,
): Promise<Settings> {
  return db.transaction('rw', db.settings, async () => {
    const current = await getSettings(db)
    const next: Settings = { ...DEFAULT_SETTINGS, ...current, ...patch, id: 'app' }
    if (patch.unit && patch.unit !== current.unit && patch.weightStep === undefined) {
      next.weightStep = DEFAULT_STEP[patch.unit]
    }
    if (!WEIGHT_STEPS[next.unit].includes(next.weightStep)) {
      throw new ValidationError('무게 증감 단위를 다시 골라 주세요')
    }
    if (!Number.isInteger(next.restSeconds) || next.restSeconds < REST_MIN || next.restSeconds > REST_MAX) {
      throw new ValidationError(`휴식 시간은 ${REST_MIN}초~${REST_MAX / 60}분 사이로 정해 주세요`)
    }
    if (!Number.isInteger(next.weeklyGoal) || next.weeklyGoal < GOAL_MIN || next.weeklyGoal > GOAL_MAX) {
      throw new ValidationError(`주간 목표는 ${GOAL_MIN}~${GOAL_MAX}일 사이로 정해 주세요`)
    }
    await db.settings.put(next)
    return next
  })
}

// ── F-16 종목 ─────────────────────────────────────────

export const EXERCISE_NAME_MAX = 20
export const EXERCISE_NOTE_MAX = 100

/** 종목 메모 저장 (최대 100자, 비우면 삭제) */
export async function updateExerciseNote(db: HealthNoteDB, exerciseId: number, note: string): Promise<void> {
  const trimmed = note.trim().replace(/\s+/g, ' ').slice(0, EXERCISE_NOTE_MAX)
  await db.exercises.update(exerciseId, { note: trimmed === '' ? undefined : trimmed })
}

/** 종목별 휴식 시간 (undefined 면 루틴·설정값을 따름) */
export async function updateExerciseRest(
  db: HealthNoteDB,
  exerciseId: number,
  seconds: number | undefined,
): Promise<void> {
  if (seconds !== undefined && (!Number.isSafeInteger(seconds) || seconds < REST_MIN || seconds > REST_MAX)) {
    throw new ValidationError(`휴식은 ${REST_MIN}~${REST_MAX}초 사이로 정해 주세요`)
  }
  await db.exercises.update(exerciseId, { restSeconds: seconds })
}

/** 종목 이름 다듬기·검사 (앞뒤 공백 제거, 공백 여러 개는 하나로) */
function cleanExerciseName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, ' ')
  if (name.length === 0) throw new ValidationError('종목 이름을 입력해 주세요')
  if (name.length > EXERCISE_NAME_MAX) {
    throw new ValidationError(`종목 이름은 ${EXERCISE_NAME_MAX}자까지예요`)
  }
  return name
}

/** 같은 이름(공백 무시)이 있으면 막는다 (exceptId 는 자기 자신) */
async function assertExerciseNameFree(db: HealthNoteDB, name: string, exceptId?: number): Promise<void> {
  const key = name.replace(/\s/g, '')
  const same = await db.exercises.filter((e) => e.id !== exceptId && e.name.replace(/\s/g, '') === key).count()
  if (same > 0) throw new ValidationError('같은 이름의 종목이 있어요')
}

/** 직접 종목 추가. 같은 이름(공백 무시)이 있으면 막는다 */
export async function createExercise(
  db: HealthNoteDB,
  input: { name: string; bodyPart: BodyPart },
): Promise<number> {
  const name = cleanExerciseName(input.name)
  return db.transaction('rw', db.exercises, async () => {
    await assertExerciseNameFree(db, name)
    return db.exercises.add({ name, bodyPart: input.bodyPart, isCustom: true } as Exercise)
  })
}

export interface CustomExercise extends Exercise {
  /** 이 종목으로 기록한 세트 수 */
  setCount: number
  /** 이 종목이 든 루틴 수 */
  routineCount: number
}

/** 설정 → 내 종목: 직접 추가한 종목과 쓰인 곳 */
export async function listCustomExercises(db: HealthNoteDB): Promise<CustomExercise[]> {
  const custom = (await db.exercises.toArray()).filter((e) => e.isCustom)
  const result = await Promise.all(
    custom.map(async (e) => ({
      ...e,
      setCount: await db.workoutSets.where('exerciseId').equals(e.id).count(),
      routineCount: new Set(
        (await db.routineItems.filter((i) => i.exerciseId === e.id).toArray()).map((i) => i.routineId),
      ).size,
    })),
  )
  return result.sort((a, b) => a.name.localeCompare(b.name, 'ko'))
}

/** 직접 추가한 종목 이름·부위 고치기. 지난 기록에도 새 이름으로 보인다 */
export async function updateCustomExercise(
  db: HealthNoteDB,
  exerciseId: number,
  input: { name: string; bodyPart: BodyPart },
): Promise<void> {
  const name = cleanExerciseName(input.name)
  await db.transaction('rw', db.exercises, async () => {
    const exercise = await db.exercises.get(exerciseId)
    if (!exercise?.isCustom) throw new ValidationError('직접 추가한 종목만 고칠 수 있어요')
    await assertExerciseNameFree(db, name, exerciseId)
    await db.exercises.update(exerciseId, { name, bodyPart: input.bodyPart })
  })
}

/** 직접 추가한 종목 지우기. 기록이나 루틴에 쓰였으면 막는다 (기록이 사라지지 않게) */
export async function deleteCustomExercise(db: HealthNoteDB, exerciseId: number): Promise<void> {
  await db.transaction('rw', [db.exercises, db.workoutSets, db.routineItems], async () => {
    const exercise = await db.exercises.get(exerciseId)
    if (!exercise?.isCustom) throw new ValidationError('직접 추가한 종목만 지울 수 있어요')
    const used =
      (await db.workoutSets.where('exerciseId').equals(exerciseId).count()) > 0 ||
      (await db.routineItems.filter((i) => i.exerciseId === exerciseId).count()) > 0
    if (used) throw new ValidationError('기록이나 루틴에 쓰인 종목은 지울 수 없어요')
    await db.exercises.delete(exerciseId)
  })
}

const PART_ORDER = Object.keys(BODY_PART_LABELS)

/** 종목 목록 (부위: 가슴 → 등 → … 순, 같은 부위는 이름 순) */
export async function listExercises(db: HealthNoteDB): Promise<Exercise[]> {
  const list = await db.exercises.toArray()
  return list.sort(
    (a, b) => PART_ORDER.indexOf(a.bodyPart) - PART_ORDER.indexOf(b.bodyPart) || a.name.localeCompare(b.name, 'ko'),
  )
}

// ── F-13 루틴 고치기 ──────────────────────────────────

export async function getRoutineItems(db: HealthNoteDB, routineId: number): Promise<RoutineItem[]> {
  return db.routineItems.where('routineId').equals(routineId).sortBy('order')
}

/** 루틴 이름·종목·세트 수 바꾸기 (과거 기록은 그대로) */
export async function updateRoutine(
  db: HealthNoteDB,
  routineId: number,
  input: RoutineInput,
): Promise<void> {
  const name = validateRoutineInput(input)
  await db.transaction('rw', [db.routines, db.routineItems], async () => {
    const routine = await db.routines.get(routineId)
    if (!routine) throw new ValidationError('루틴을 찾을 수 없어요')
    if ((await db.routines.filter((r) => r.name === name && r.id !== routineId).count()) > 0) {
      throw new ValidationError('같은 이름의 루틴이 있어요')
    }
    await db.routines.put({
      id: routineId,
      name,
      order: routine.order,
      ...(input.restSeconds !== undefined ? { restSeconds: input.restSeconds } : {}),
    })
    await db.routineItems.where('routineId').equals(routineId).delete()
    await db.routineItems.bulkAdd(
      input.items.map((item, order) => ({
        routineId,
        exerciseId: item.exerciseId,
        order,
        defaultSets: item.defaultSets,
      })) as RoutineItem[],
    )
  })
}

/** 추천 순서에서 위/아래로 한 칸 */
export async function moveRoutine(db: HealthNoteDB, routineId: number, direction: -1 | 1): Promise<void> {
  await db.transaction('rw', db.routines, async () => {
    const list = await db.routines.orderBy('order').toArray()
    const i = list.findIndex((r) => r.id === routineId)
    const j = i + direction
    if (i === -1 || j < 0 || j >= list.length) return
    await db.routines.update(list[i].id, { order: list[j].order })
    await db.routines.update(list[j].id, { order: list[i].order })
  })
}

// ── F-09 운동 중 종목 추가 ────────────────────────────

/** 진행 중 운동 맨 뒤에 종목 추가. 지난 기록이 있으면 자동 채움 */
export async function addExerciseToWorkout(
  db: HealthNoteDB,
  workoutId: number,
  exerciseId: number,
  setCount = 3,
): Promise<void> {
  if (!Number.isInteger(setCount) || setCount < ROUTINE_SETS_MIN || setCount > ROUTINE_SETS_MAX) {
    throw new ValidationError(`세트 수는 ${ROUTINE_SETS_MIN}~${ROUTINE_SETS_MAX} 사이로 정해 주세요`)
  }
  await db.transaction('rw', [db.workouts, db.workoutSets], async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout || workout.status !== 'active') throw new ValidationError('진행 중인 운동이 아니에요')
    const sets = await getWorkoutSets(db, workoutId)
    const exerciseOrder = sets.reduce((max, s) => Math.max(max, s.exerciseOrder), -1) + 1
    const previous = await getPreviousSessionSets(db, exerciseId, workoutId)
    const added: Omit<WorkoutSet, 'id'>[] = []
    for (let setNumber = 1; setNumber <= setCount; setNumber++) {
      const value = autofillValue(previous, setNumber)
      added.push({
        workoutId,
        exerciseId,
        exerciseOrder,
        setNumber,
        weightKg: value?.weightKg ?? null,
        reps: value?.reps ?? null,
        done: false,
      })
    }
    await db.workoutSets.bulkAdd(added as WorkoutSet[])
  })
}

/** 운동 중 종목 순서 바꾸기: 바로 위(-1)·아래(+1) 종목과 자리를 맞바꾼다. 끝이면 그대로 */
export async function moveExerciseInWorkout(
  db: HealthNoteDB,
  workoutId: number,
  exerciseOrder: number,
  direction: -1 | 1,
): Promise<void> {
  await db.transaction('rw', db.workoutSets, async () => {
    const sets = await getWorkoutSets(db, workoutId)
    const orders = [...new Set(sets.map((s) => s.exerciseOrder))].sort((a, b) => a - b)
    const i = orders.indexOf(exerciseOrder)
    const other = orders[i + direction]
    if (i < 0 || other === undefined) return
    for (const s of sets) {
      if (s.exerciseOrder === exerciseOrder) await db.workoutSets.update(s.id, { exerciseOrder: other })
      else if (s.exerciseOrder === other) await db.workoutSets.update(s.id, { exerciseOrder })
    }
  })
}

/** 운동 중 종목 빼기 (그 종목의 세트를 모두 지운다). 되돌리기용으로 지운 세트를 돌려준다 */
export async function removeExerciseFromWorkout(
  db: HealthNoteDB,
  workoutId: number,
  exerciseOrder: number,
): Promise<WorkoutSet[]> {
  return db.transaction('rw', db.workoutSets, async () => {
    const removed = (await getWorkoutSets(db, workoutId)).filter((s) => s.exerciseOrder === exerciseOrder)
    await db.workoutSets.bulkDelete(removed.map((s) => s.id))
    return removed
  })
}

/** 되돌리기: 뺀 종목의 세트를 그대로 다시 넣는다 */
export async function restoreExerciseSets(db: HealthNoteDB, removed: WorkoutSet[]): Promise<void> {
  await db.workoutSets.bulkPut(removed)
}
