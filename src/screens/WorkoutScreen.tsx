import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { ExercisePicker } from '../components/ExercisePicker'
import { SetRow } from '../components/SetRow'
import { HistorySheet } from '../components/HistorySheet'
import { NoteSheet } from '../components/NoteSheet'
import { PlateSheet } from '../components/PlateSheet'
import { RestSheet } from '../components/RestSheet'
import { RestTimerBar } from '../components/RestTimerBar'
import { Sheet, Toast } from '../components/Sheet'
import { db } from '../db/db'
import {
  addExerciseToWorkout,
  moveExerciseInWorkout,
  removeExerciseFromWorkout,
  updateExerciseRest,
  restoreExerciseSets,
  updateExerciseNote,
} from '../db/manage'
import {
  addSet,
  deleteSet,
  discardWorkout,
  finishWorkout,
  getPreviousSessionSets,
  getSettings,
  getWorkoutSets,
  isSetPR,
  restoreSet,
  setDone,
  stepSetValue,
  updateSetValues,
} from '../db/repo'
import type { WorkoutSummary } from '../db/repo'
import type { WorkoutSet } from '../db/types'
import { DEFAULT_SETTINGS } from '../db/types'
import { useElapsed, useRestTimer, useWakeLock } from '../hooks/timers'
import { restSecondsFor, suggestNextWeight } from '../domain/rules'
import { formatClock, formatPreviousSummary, formatRest, formatWeight } from '../lib/format'
import { unlockAudio } from '../lib/sound'

const TOAST_MS = 3000

type Dialog = 'exit' | 'finish-unchecked' | 'finish-empty' | 'add-exercise' | null

/** 운동 화면에 필요한 데이터를 한 번에 (DB 가 바뀌면 자동 갱신) */
function useWorkoutView(workoutId: number) {
  return useLiveQuery(async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout) return null
    const [sets, settings, routine, exercises] = await Promise.all([
      getWorkoutSets(db, workoutId),
      getSettings(db),
      workout.routineId !== undefined ? db.routines.get(workout.routineId) : undefined,
      db.exercises.toArray(),
    ])
    const exerciseIds = [...new Set(sets.map((s) => s.exerciseId))]
    const previous = new Map(
      await Promise.all(
        exerciseIds.map(
          async (id) => [id, await getPreviousSessionSets(db, id, workoutId)] as const,
        ),
      ),
    )
    const prIds = new Set<number>()
    for (const s of sets) if (s.done && (await isSetPR(db, s))) prIds.add(s.id)
    return {
      workout,
      sets,
      settings,
      routine,
      exerciseNames: new Map(exercises.map((e) => [e.id, e.name])),
      exerciseNotes: new Map(exercises.map((e) => [e.id, e.note ?? ''])),
      exerciseRests: new Map(exercises.map((e) => [e.id, e.restSeconds])),
      previous,
      prIds,
    }
  }, [workoutId])
}

/** 같은 종목끼리 묶기 (종목 순서대로) */
function groupByExercise(sets: WorkoutSet[]): WorkoutSet[][] {
  const groups = new Map<number, WorkoutSet[]>()
  for (const s of sets) {
    const g = groups.get(s.exerciseOrder) ?? []
    g.push(s)
    groups.set(s.exerciseOrder, g)
  }
  return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([, g]) => g)
}

export function WorkoutScreen(props: {
  workoutId: number
  onExit: () => void
  onFinished: (summary: WorkoutSummary) => void
}) {
  const view = useWorkoutView(props.workoutId)
  const elapsed = useElapsed(view?.workout.startedAt)
  const rest = useRestTimer(props.workoutId)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [noteFor, setNoteFor] = useState<number | null>(null)
  const [historyFor, setHistoryFor] = useState<number | null>(null)
  const [restFor, setRestFor] = useState<number | null>(null)
  /** ⋯ 메뉴를 연 종목 (exerciseOrder) */
  const [menuFor, setMenuFor] = useState<number | null>(null)
  const [plate, setPlate] = useState<{ exerciseId: number; weightKg: number } | null>(null)
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useWakeLock(true)

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    },
    [],
  )

  const showToast = (message: string, undo?: () => void) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ message, undo })
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS)
  }

  // 다른 곳에서 운동이 지워졌으면 (예: 홈에서 새로 시작) 홈으로
  const { onExit } = props
  useEffect(() => {
    if (view === null) onExit()
  }, [view, onExit])

  if (!view) return <main className="app">불러오는 중…</main>

  const { workout, sets, settings, routine, exerciseNames, exerciseNotes, exerciseRests, previous, prIds } = view
  const unit = settings.unit ?? DEFAULT_SETTINGS.unit
  /** 종목에 따로 정한 휴식이 없을 때 쓰는 값 */
  const defaultRest = restSecondsFor(undefined, routine?.restSeconds, settings.restSeconds)
  const uncheckedCount = sets.filter((s) => !s.done).length

  const toggle = async (set: WorkoutSet) => {
    if (set.done) {
      await setDone(db, set.id, false)
      return
    }
    unlockAudio() // 버튼을 누른 순간에 소리를 켜 둬야 0초 알림음이 난다
    const { isPR } = await setDone(db, set.id, true)
    rest.start(restSecondsFor(exerciseRests.get(set.exerciseId), routine?.restSeconds, settings.restSeconds))
    if (isPR) showToast('🏆 최고 기록 갱신!')
  }

  const remove = async (set: WorkoutSet) => {
    const deleted = await deleteSet(db, set.id)
    if (!deleted) return
    showToast(`${exerciseNames.get(set.exerciseId) ?? ''} ${deleted.setNumber}세트를 지웠어요`, () => {
      void restoreSet(db, deleted)
      setToast(null)
    })
  }

  /** 추천 무게를 체크 안 한 세트에 넣는다 (되돌리기 가능) */
  const applyWeight = async (open: WorkoutSet[], weightKg: number) => {
    const before = open.map((s) => ({ id: s.id, weightKg: s.weightKg }))
    for (const s of open) await updateSetValues(db, s.id, { weightKg })
    showToast(`${formatWeight(weightKg, unit)}${unit}로 바꿨어요`, () => {
      for (const b of before) void updateSetValues(db, b.id, { weightKg: b.weightKg })
      setToast(null)
    })
  }

  const finish = async () => {
    setDialog(null)
    const result = await finishWorkout(db, workout.id)
    if (result.status === 'empty') {
      setDialog('finish-empty')
      return
    }
    props.onFinished(result.summary)
  }

  const onFinishClick = () => {
    if (sets.every((s) => !s.done)) setDialog('finish-empty')
    else if (uncheckedCount > 0) setDialog('finish-unchecked')
    else void finish()
  }

  return (
    <main className="app workout">
      <header className="workout-header">
        <button type="button" className="icon-btn" aria-label="나가기" onClick={() => setDialog('exit')}>
          ✕
        </button>
        <div className="workout-title">
          <strong>{routine?.name ?? '자유 운동'}</strong>
          <span className="elapsed">⏱ {formatClock(elapsed)}</span>
        </div>
        <button type="button" className="btn btn-primary btn-small" onClick={onFinishClick}>
          완료
        </button>
      </header>

      {groupByExercise(sets).map((group) => {
        const exerciseId = group[0].exerciseId
        const prev = previous.get(exerciseId) ?? []
        return (
          <section key={group[0].exerciseOrder} className="card exercise-card">
            <div className="exercise-head">
              <h2 className="exercise-name">{exerciseNames.get(exerciseId) ?? '알 수 없는 종목'}</h2>
              {(() => {
                // 다음에 할 세트(없으면 마지막 세트)의 무게로 원판 계산
                const target = group.find((s) => !s.done && s.weightKg) ?? [...group].reverse().find((s) => s.weightKg)
                if (!target?.weightKg) return null
                const weightKg = target.weightKg
                return (
                  <button
                    type="button"
                    className="btn btn-small plate-btn"
                    onClick={() => setPlate({ exerciseId, weightKg })}
                  >
                    원판
                  </button>
                )
              })()}
              <button
                type="button"
                className="icon-btn more-btn"
                aria-label={`${exerciseNames.get(exerciseId) ?? ''} 더 보기`}
                onClick={() => setMenuFor(group[0].exerciseOrder)}
              >
                ⋯
              </button>
            </div>
            {exerciseNotes.get(exerciseId) && (
              <button type="button" className="exercise-note" onClick={() => setNoteFor(exerciseId)}>
                📌 {exerciseNotes.get(exerciseId)}
              </button>
            )}
            <p className="exercise-prev">{formatPreviousSummary(prev, unit)}</p>
            {(() => {
              const tip = suggestNextWeight(prev, settings.weightStep, unit)
              if (!tip) return null
              const w = (kg: number) => `${formatWeight(kg, unit)}${unit}`
              if (tip.kind === 'keep') {
                return (
                  <p className="next-tip">
                    지난번 {w(tip.weightKg)}에서 {tip.targetReps}회를 다 못 채웠어요 · 같은 무게로
                  </p>
                )
              }
              const open = group.filter((s) => !s.done)
              const applied = open.length === 0 || open.every((s) => s.weightKg === tip.weightKg)
              return (
                <div className="next-tip up">
                  {applied ? (
                    <span>
                      ✓ <b>{w(tip.weightKg)}</b> 도전 중 (지난번 {w(tip.fromKg)} 다 채움)
                    </span>
                  ) : (
                    <span>
                      💡 지난번 {w(tip.fromKg)} × {tip.targetReps}회 다 채웠어요 → <b>{w(tip.weightKg)}</b> 도전?
                    </span>
                  )}
                  {!applied && (
                    <button type="button" className="btn btn-small btn-primary" onClick={() => void applyWeight(open, tip.weightKg)}>
                      적용
                    </button>
                  )}
                </div>
              )
            })()}
            <div className="set-head" aria-hidden="true">
              <span>세트</span>
              <span>지난</span>
              <span>{unit}</span>
              <span>회</span>
              <span>✓</span>
            </div>
            {group.map((s) => (
              <SetRow
                key={s.id}
                set={s}
                previous={prev.find((p) => p.setNumber === s.setNumber)}
                unit={unit}
                isPR={prIds.has(s.id)}
                onChange={(patch) => void updateSetValues(db, s.id, patch)}
                onStep={(field, direction) => void stepSetValue(db, s.id, field, direction, settings)}
                onToggle={() => void toggle(s)}
                onDelete={() => void remove(s)}
              />
            ))}
            <button
              type="button"
              className="btn btn-plain add-set"
              onClick={() => void addSet(db, workout.id, exerciseId)}
            >
              + 세트 추가
            </button>
          </section>
        )
      })}

      <button type="button" className="btn btn-plain add-exercise" onClick={() => setDialog('add-exercise')}>
        + 종목 추가
      </button>

      <p className="hint-small">세트를 왼쪽으로 밀면 지울 수 있어요.</p>

      <div className="bottom-dock">
        {toast && (
          <Toast message={toast.message} actionLabel={toast.undo ? '되돌리기' : undefined} onAction={toast.undo} />
        )}
        <RestTimerBar timer={rest} />
      </div>

      {menuFor !== null &&
        (() => {
          const orders = groupByExercise(sets).map((g) => g[0].exerciseOrder)
          const i = orders.indexOf(menuFor)
          const group = sets.filter((s) => s.exerciseOrder === menuFor)
          if (i < 0 || group.length === 0) return null
          const exerciseId = group[0].exerciseId
          const name = exerciseNames.get(exerciseId) ?? '알 수 없는 종목'
          const close = () => setMenuFor(null)
          const doneCount = group.filter((s) => s.done).length
          return (
            <Sheet
              title={name}
              message={doneCount > 0 ? `체크한 세트 ${doneCount}개가 있어요. 빼도 바로 되돌릴 수 있어요.` : undefined}
              actions={[
                {
                  label: '지난 기록 보기',
                  onClick: () => {
                    close()
                    setHistoryFor(exerciseId)
                  },
                },
                {
                  label: `휴식 시간 · ${formatRest(exerciseRests.get(exerciseId) ?? defaultRest)}${exerciseRests.get(exerciseId) === undefined ? ' (기본)' : ''}`,
                  onClick: () => {
                    close()
                    setRestFor(exerciseId)
                  },
                },
                {
                  label: exerciseNotes.get(exerciseId) ? '메모 고치기' : '메모 쓰기',
                  onClick: () => {
                    close()
                    setNoteFor(exerciseId)
                  },
                },
                ...(i > 0
                  ? [{ label: '↑ 위로 옮기기', onClick: () => void moveExerciseInWorkout(db, workout.id, menuFor, -1).then(close) }]
                  : []),
                ...(i < orders.length - 1
                  ? [{ label: '↓ 아래로 옮기기', onClick: () => void moveExerciseInWorkout(db, workout.id, menuFor, 1).then(close) }]
                  : []),
                {
                  label: '이 종목 빼기',
                  tone: 'danger' as const,
                  onClick: () => {
                    close()
                    void removeExerciseFromWorkout(db, workout.id, menuFor).then((removed) =>
                      showToast(`종목을 뺐어요 · ${name}`, () => {
                        void restoreExerciseSets(db, removed)
                        setToast(null)
                      }),
                    )
                  },
                },
                { label: '닫기', onClick: close },
              ]}
            />
          )
        })()}
      {restFor !== null && (
        <RestSheet
          exerciseName={exerciseNames.get(restFor) ?? ''}
          seconds={exerciseRests.get(restFor)}
          fallbackSeconds={defaultRest}
          onClose={() => setRestFor(null)}
          onSave={(seconds) => {
            setRestFor(null)
            void updateExerciseRest(db, restFor, seconds)
          }}
        />
      )}
      {historyFor !== null && (
        <HistorySheet
          exerciseId={historyFor}
          exerciseName={exerciseNames.get(historyFor) ?? ''}
          unit={unit}
          onClose={() => setHistoryFor(null)}
        />
      )}
      {noteFor !== null && (
        <NoteSheet
          exerciseName={exerciseNames.get(noteFor) ?? ''}
          note={exerciseNotes.get(noteFor) ?? ''}
          onClose={() => setNoteFor(null)}
          onSave={(note) => {
            setNoteFor(null)
            void updateExerciseNote(db, noteFor, note)
          }}
        />
      )}
      {plate && (
        <PlateSheet
          exerciseName={exerciseNames.get(plate.exerciseId) ?? ''}
          weightKg={plate.weightKg}
          unit={unit}
          onClose={() => setPlate(null)}
        />
      )}
      {dialog === 'add-exercise' && (
        <ExercisePicker
          title="종목 추가"
          selectedIds={new Set(sets.map((s) => s.exerciseId))}
          onClose={() => setDialog(null)}
          onPick={(exerciseId) => {
            setDialog(null)
            void addExerciseToWorkout(db, workout.id, exerciseId).then(() =>
              setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 50),
            )
          }}
        />
      )}
      {dialog === 'exit' && (
        <Sheet
          title="운동을 잠깐 나갈까요?"
          message="지금까지 기록은 저장돼 있어요. 홈에서 이어할 수 있어요."
          actions={[
            { label: '저장하고 나가기', tone: 'primary', onClick: props.onExit },
            { label: '계속하기', onClick: () => setDialog(null) },
          ]}
        />
      )}
      {dialog === 'finish-unchecked' && (
        <Sheet
          title="운동을 완료할까요?"
          message={`체크하지 않은 세트 ${uncheckedCount}개는 저장되지 않아요.`}
          actions={[
            { label: '완료하기', tone: 'primary', onClick: () => void finish() },
            { label: '계속하기', onClick: () => setDialog(null) },
          ]}
        />
      )}
      {dialog === 'finish-empty' && (
        <Sheet
          title="기록할 세트가 없어요"
          message="체크한 세트가 없어서 저장할 기록이 없어요. 이 운동을 지울까요?"
          actions={[
            {
              label: '운동 지우기',
              tone: 'danger',
              onClick: () => {
                void discardWorkout(db, workout.id).then(props.onExit)
              },
            },
            { label: '계속하기', onClick: () => setDialog(null) },
          ]}
        />
      )}
    </main>
  )
}
