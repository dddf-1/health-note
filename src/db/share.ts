// 운동 기록을 메신저 등에 붙여 넣을 글로
import type { HealthNoteDB } from './db'
import { getSettings, getWorkoutSets, getWorkoutSummary, ValidationError } from './repo'
import type { WorkoutSet } from './types'
import { formatMinutes, formatSetList, formatVolume, formatWeight } from '../lib/format'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/**
 * 공유용 글. 메모는 아직 저장 전인 글(완료 요약 화면)을 넘길 수 있다.
 *
 * 🏋️ 가슴·삼두 · 12월 8일 (화)
 * 48분 · 16세트 · 5,215kg
 *
 * 벤치프레스 65kg × 8, 8, 8, 8
 * ...
 */
export async function getWorkoutShareText(
  db: HealthNoteDB,
  workoutId: number,
  options: { memo?: string } = {},
): Promise<string> {
  const workout = await db.workouts.get(workoutId)
  if (!workout) throw new ValidationError('운동을 찾을 수 없어요')
  const [sets, settings, exercises, summary, routine] = await Promise.all([
    getWorkoutSets(db, workoutId),
    getSettings(db),
    db.exercises.toArray(),
    getWorkoutSummary(db, workoutId),
    workout.routineId !== undefined ? db.routines.get(workout.routineId) : undefined,
  ])
  const { unit } = settings
  const names = new Map(exercises.map((e) => [e.id, e.name]))
  const d = new Date(workout.startedAt)

  const groups = new Map<number, WorkoutSet[]>()
  for (const s of sets.filter((x) => x.done)) groups.set(s.exerciseOrder, [...(groups.get(s.exerciseOrder) ?? []), s])

  const lines = [
    `🏋️ ${routine?.name ?? '자유 운동'} · ${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`,
    `${formatMinutes(summary.durationMs)} · ${summary.doneSetCount}세트 · ${formatVolume(summary.totalVolumeKg, unit)}`,
    '',
    ...[...groups.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, g]) => `${names.get(g[0].exerciseId) ?? '알 수 없는 종목'} ${formatSetList(g, unit)}`),
  ]
  if (summary.records.length > 0) {
    lines.push(
      '',
      ...summary.records.map(
        (r) => `🏆 ${names.get(r.exerciseId) ?? ''} ${formatWeight(r.weightKg, unit)}${unit} × ${r.reps} 최고 기록`,
      ),
    )
  }
  const memo = (options.memo ?? workout.memo ?? '').trim()
  if (memo) lines.push('', `📝 ${memo}`)
  return lines.join('\n')
}
