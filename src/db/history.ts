// 기록·성장 조회 — 기능 정의서 F-03·F-04·F-14·F-15
import type { HealthNoteDB } from './db'
import { BODY_PART_LABELS } from './types'
import type { BodyPart, Workout, WorkoutSet } from './types'
import { bestE1RM, compareTrend, estimate1RM, goalStreak, recentWeeks, startOfWeek, topSetWeight, totalVolume, weeklyWorkoutDays } from '../domain/rules'
import type { Trend } from '../domain/rules'
import { getSettings } from './repo'

export interface WorkoutListItem {
  workoutId: number
  routineName: string
  startedAt: number
  durationMs: number
  totalVolumeKg: number
  setCount: number
  exerciseNames: string[]
  /** exerciseNames 와 같은 순서 */
  exerciseIds: number[]
  memo?: string
}

/** 완료한 운동을 최근 것부터 */
async function doneWorkoutsDesc(db: HealthNoteDB): Promise<Workout[]> {
  const list = await db.workouts.where('status').equals('done').toArray()
  return list.sort((a, b) => (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt))
}

/** F-14 기록 목록 */
export async function listWorkoutHistory(db: HealthNoteDB): Promise<WorkoutListItem[]> {
  const [workouts, routines, exercises] = await Promise.all([
    doneWorkoutsDesc(db),
    db.routines.toArray(),
    db.exercises.toArray(),
  ])
  const routineNames = new Map(routines.map((r) => [r.id, r.name]))
  const exerciseNames = new Map(exercises.map((e) => [e.id, e.name]))
  const sets = await db.workoutSets
    .where('workoutId')
    .anyOf(workouts.map((w) => w.id))
    .toArray()
  const byWorkout = new Map<number, WorkoutSet[]>()
  for (const s of sets) {
    const list = byWorkout.get(s.workoutId) ?? []
    list.push(s)
    byWorkout.set(s.workoutId, list)
  }

  return workouts.map((w) => {
    const ws = (byWorkout.get(w.id) ?? []).filter((s) => s.done)
    const order = [...new Map(ws.sort((a, b) => a.exerciseOrder - b.exerciseOrder).map((s) => [s.exerciseId, s])).keys()]
    return {
      workoutId: w.id,
      routineName: (w.routineId !== undefined && routineNames.get(w.routineId)) || '자유 운동',
      startedAt: w.startedAt,
      durationMs: (w.finishedAt ?? w.startedAt) - w.startedAt,
      totalVolumeKg: totalVolume(ws),
      setCount: ws.length,
      exerciseNames: order.map((id) => exerciseNames.get(id) ?? '알 수 없는 종목'),
      exerciseIds: order,
      ...(w.memo ? { memo: w.memo } : {}),
    }
  })
}

export interface ProgressPoint {
  workoutId: number
  date: number
  topWeightKg: number | null
  e1rmKg: number | null
  volumeKg: number
  sets: Array<{ weightKg: number | null; reps: number | null }>
}

/** F-15 종목 하나의 운동별 기록 (오래된 것부터) */
export async function getExerciseProgress(
  db: HealthNoteDB,
  exerciseId: number,
): Promise<ProgressPoint[]> {
  const sets = await db.workoutSets
    .where('exerciseId')
    .equals(exerciseId)
    .filter((s) => s.done)
    .toArray()
  const ids = [...new Set(sets.map((s) => s.workoutId))]
  const workouts = (await db.workouts.bulkGet(ids)).filter(
    (w): w is Workout => w !== undefined && w.status === 'done',
  )
  return workouts
    .map((w) => {
      const ws = sets.filter((s) => s.workoutId === w.id).sort((a, b) => a.setNumber - b.setNumber)
      return {
        workoutId: w.id,
        date: w.finishedAt ?? w.startedAt,
        topWeightKg: topSetWeight(ws),
        e1rmKg: bestE1RM(ws),
        volumeKg: totalVolume(ws),
        sets: ws.map((s) => ({ weightKg: s.weightKg, reps: s.reps })),
      }
    })
    .sort((a, b) => a.date - b.date)
}

export interface ExerciseWithHistory {
  exerciseId: number
  name: string
  sessionCount: number
  lastDate: number
}

/** 성장 화면의 종목 목록: 완료 기록이 있는 종목, 최근에 한 순서 */
export async function listExercisesWithHistory(db: HealthNoteDB): Promise<ExerciseWithHistory[]> {
  const [workouts, exercises] = await Promise.all([doneWorkoutsDesc(db), db.exercises.toArray()])
  const finished = new Map(workouts.map((w) => [w.id, w.finishedAt ?? w.startedAt]))
  const sets = await db.workoutSets
    .where('workoutId')
    .anyOf([...finished.keys()])
    .filter((s) => s.done)
    .toArray()
  const stats = new Map<number, { sessions: Set<number>; lastDate: number }>()
  for (const s of sets) {
    const st = stats.get(s.exerciseId) ?? { sessions: new Set<number>(), lastDate: 0 }
    st.sessions.add(s.workoutId)
    st.lastDate = Math.max(st.lastDate, finished.get(s.workoutId) ?? 0)
    stats.set(s.exerciseId, st)
  }
  const names = new Map(exercises.map((e) => [e.id, e.name]))
  return [...stats.entries()]
    .map(([exerciseId, st]) => ({
      exerciseId,
      name: names.get(exerciseId) ?? '알 수 없는 종목',
      sessionCount: st.sessions.size,
      lastDate: st.lastDate,
    }))
    .sort((a, b) => b.lastDate - a.lastDate)
}

export interface ExerciseTrend {
  exerciseId: number
  name: string
  trend: Trend
  latestTopKg: number
  diffKg: number
}

export interface HomeStats {
  weeklyDays: number
  weeklyGoal: number
  /** 지난주까지 목표를 연속으로 채운 주 수 (이번 주 제외) */
  streakWeeks: number
  last?: {
    workoutId: number
    routineName: string
    date: number
    /** 지난 운동의 종목별 최고 무게를 그 전 기록과 비교 (비교할 기록이 있는 종목만) */
    trends: ExerciseTrend[]
  }
}

/** F-03·F-04 홈: 이번 주 운동일과 지난 운동 vs 그 전 */
export async function getHomeStats(db: HealthNoteDB, now = Date.now()): Promise<HomeStats> {
  const [workouts, settings] = await Promise.all([doneWorkoutsDesc(db), getSettings(db)])
  const doneAts = workouts.map((w) => w.finishedAt ?? w.startedAt)
  const stats: HomeStats = {
    weeklyDays: weeklyWorkoutDays(doneAts, now),
    weeklyGoal: settings.weeklyGoal,
    streakWeeks: goalStreak(doneAts, settings.weeklyGoal, now).previousWeeks,
  }
  const last = workouts[0]
  if (!last) return stats

  const [routine, lastSets] = await Promise.all([
    last.routineId !== undefined ? db.routines.get(last.routineId) : undefined,
    db.workoutSets.where('workoutId').equals(last.id).filter((s) => s.done).toArray(),
  ])
  const exerciseIds = [...new Set(lastSets.sort((a, b) => a.exerciseOrder - b.exerciseOrder).map((s) => s.exerciseId))]
  const trends: ExerciseTrend[] = []
  for (const exerciseId of exerciseIds) {
    const points = await getExerciseProgress(db, exerciseId)
    const idx = points.findIndex((p) => p.workoutId === last.id)
    const latestTop = points[idx]?.topWeightKg ?? null
    const previousTop = idx > 0 ? points[idx - 1].topWeightKg : null
    const trend = compareTrend(latestTop, previousTop)
    if (trend === null || latestTop === null || previousTop === null) continue
    const exercise = await db.exercises.get(exerciseId)
    trends.push({
      exerciseId,
      name: exercise?.name ?? '알 수 없는 종목',
      trend,
      latestTopKg: latestTop,
      diffKg: Math.round((latestTop - previousTop) * 100) / 100,
    })
  }
  stats.last = {
    workoutId: last.id,
    routineName: routine?.name ?? '자유 운동',
    date: last.finishedAt ?? last.startedAt,
    trends,
  }
  return stats
}

export interface BodyPartWeek {
  bodyPart: BodyPart
  thisWeek: number
  lastWeek: number
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/** 성장 탭: 부위별 완료 세트 수, 이번 주(월~일)와 지난주. 두 주 모두 0인 부위는 뺀다 */
export async function getWeeklyBodyPartSets(db: HealthNoteDB, now = Date.now()): Promise<BodyPartWeek[]> {
  const thisStart = startOfWeek(now)
  const lastStart = thisStart - WEEK_MS
  const workouts = (await db.workouts.where('status').equals('done').toArray()).filter((w) => {
    const t = w.finishedAt ?? w.startedAt
    return t >= lastStart && t < thisStart + WEEK_MS
  })
  const isThisWeek = new Map(workouts.map((w) => [w.id, (w.finishedAt ?? w.startedAt) >= thisStart]))
  const [sets, exercises] = await Promise.all([
    db.workoutSets.where('workoutId').anyOf([...isThisWeek.keys()]).filter((s) => s.done).toArray(),
    db.exercises.toArray(),
  ])
  const partOf = new Map(exercises.map((e) => [e.id, e.bodyPart]))
  const counts = new Map<BodyPart, BodyPartWeek>()
  for (const s of sets) {
    const bodyPart = partOf.get(s.exerciseId) ?? 'other'
    const c = counts.get(bodyPart) ?? { bodyPart, thisWeek: 0, lastWeek: 0 }
    if (isThisWeek.get(s.workoutId)) c.thisWeek++
    else c.lastWeek++
    counts.set(bodyPart, c)
  }
  const order = Object.keys(BODY_PART_LABELS)
  return [...counts.values()].sort((a, b) => order.indexOf(a.bodyPart) - order.indexOf(b.bodyPart))
}

export interface PersonalRecord {
  exerciseId: number
  name: string
  weightKg: number
  reps: number
  e1rmKg: number
  date: number
}

/** 성장 탭: 종목별 최고 기록 (추정 1RM 이 가장 큰 세트, 같으면 먼저 한 것). 최근에 세운 기록부터 */
export async function listPersonalRecords(db: HealthNoteDB): Promise<PersonalRecord[]> {
  const [workouts, exercises] = await Promise.all([doneWorkoutsDesc(db), db.exercises.toArray()])
  const dateOf = new Map(workouts.map((w) => [w.id, w.finishedAt ?? w.startedAt]))
  const sets = await db.workoutSets
    .where('workoutId')
    .anyOf([...dateOf.keys()])
    .filter((s) => s.done)
    .toArray()
  const names = new Map(exercises.map((e) => [e.id, e.name]))
  const best = new Map<number, PersonalRecord>()
  for (const s of sets) {
    const e1rmKg = estimate1RM(s.weightKg, s.reps)
    if (e1rmKg === null || s.weightKg === null || s.reps === null) continue
    const date = dateOf.get(s.workoutId) ?? 0
    const cur = best.get(s.exerciseId)
    if (cur && (cur.e1rmKg > e1rmKg || (cur.e1rmKg === e1rmKg && cur.date <= date))) continue
    best.set(s.exerciseId, {
      exerciseId: s.exerciseId,
      name: names.get(s.exerciseId) ?? '알 수 없는 종목',
      weightKg: s.weightKg,
      reps: s.reps,
      e1rmKg: Math.round(e1rmKg * 10) / 10,
      date,
    })
  }
  return [...best.values()].sort((a, b) => b.date - a.date)
}

/** 성장 탭: 최근 8주 운동일과 주간 목표 */
export async function getRecentWeeks(
  db: HealthNoteDB,
  now = Date.now(),
): Promise<{ goal: number; weeks: Array<{ weekStart: number; days: number }> }> {
  const [workouts, settings] = await Promise.all([doneWorkoutsDesc(db), getSettings(db)])
  return { goal: settings.weeklyGoal, weeks: recentWeeks(workouts.map((w) => w.finishedAt ?? w.startedAt), now) }
}

export interface RoutineComparison {
  /** 같은 루틴을 지난번에 끝낸 시각 */
  date: number
  volumeKg: number
  durationMs: number
}

/** 완료 요약: 같은 루틴을 바로 전에 했을 때 (루틴 없이 한 운동이거나 처음이면 null) */
export async function getPreviousRoutineWorkout(
  db: HealthNoteDB,
  workoutId: number,
): Promise<RoutineComparison | null> {
  const workout = await db.workouts.get(workoutId)
  if (!workout || workout.routineId === undefined) return null
  const before = (
    await db.workouts.where('routineId').equals(workout.routineId).toArray()
  ).filter((w) => w.id !== workoutId && w.status === 'done' && w.startedAt < workout.startedAt)
  if (before.length === 0) return null
  const prev = before.reduce((a, b) => (b.startedAt > a.startedAt ? b : a))
  const sets = await db.workoutSets.where('workoutId').equals(prev.id).filter((s) => s.done).toArray()
  return {
    date: prev.finishedAt ?? prev.startedAt,
    volumeKg: totalVolume(sets),
    durationMs: (prev.finishedAt ?? prev.startedAt) - prev.startedAt,
  }
}

export interface HistoryExerciseOption {
  exerciseId: number
  name: string
  count: number
}

/** 기록 탭 종목 거르기: 기록에 나온 종목, 많이 한 순 (같으면 이름순) */
export function historyExerciseOptions(list: ReadonlyArray<WorkoutListItem>): HistoryExerciseOption[] {
  const byId = new Map<number, HistoryExerciseOption>()
  for (const w of list) {
    w.exerciseIds.forEach((id, i) => {
      const o = byId.get(id) ?? { exerciseId: id, name: w.exerciseNames[i], count: 0 }
      o.count++
      byId.set(id, o)
    })
  }
  return [...byId.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'))
}
