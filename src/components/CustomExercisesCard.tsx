import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { deleteCustomExercise, EXERCISE_NAME_MAX, listCustomExercises, updateCustomExercise } from '../db/manage'
import type { CustomExercise } from '../db/manage'
import { BODY_PART_LABELS } from '../db/types'
import type { BodyPart } from '../db/types'

const PARTS = Object.keys(BODY_PART_LABELS) as BodyPart[]

function usageText(e: CustomExercise): string {
  const parts = [BODY_PART_LABELS[e.bodyPart]]
  if (e.setCount > 0) parts.push(`기록 ${e.setCount}세트`)
  if (e.routineCount > 0) parts.push(`루틴 ${e.routineCount}개`)
  if (e.setCount === 0 && e.routineCount === 0) parts.push('안 쓰임')
  return parts.join(' · ')
}

/** 설정 → 내 종목: 직접 추가한 종목 이름·부위 고치기, 안 쓰는 종목 지우기 */
export function CustomExercisesCard() {
  const list = useLiveQuery(() => listCustomExercises(db))
  const [editing, setEditing] = useState<CustomExercise | null>(null)
  if (!list) return null

  return (
    <section className="card">
      <p className="label">내 종목 (직접 추가한 종목)</p>
      {list.length === 0 && <p className="muted">종목 고르기에서 새 이름을 적으면 여기에 생겨요.</p>}
      {list.map((e) => (
        <button key={e.id} type="button" className="routine-link custom-exercise" onClick={() => setEditing(e)}>
          <span>
            {e.name}
            <span className="muted custom-exercise-usage">{usageText(e)}</span>
          </span>
          <span className="muted">고치기 ›</span>
        </button>
      ))}
      {editing && <EditSheet key={editing.id} exercise={editing} onClose={() => setEditing(null)} />}
    </section>
  )
}

function EditSheet(props: { exercise: CustomExercise; onClose: () => void }) {
  const { exercise } = props
  const [name, setName] = useState(exercise.name)
  const [part, setPart] = useState<BodyPart>(exercise.bodyPart)
  const [error, setError] = useState('')
  const canDelete = exercise.setCount === 0 && exercise.routineCount === 0

  const run = async (action: () => Promise<void>) => {
    try {
      await action()
      props.onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요')
    }
  }

  return (
    <div className="sheet-backdrop" role="presentation" onClick={props.onClose}>
      <form
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`${exercise.name} 고치기`}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          void run(() => updateCustomExercise(db, exercise.id, { name, bodyPart: part }))
        }}
      >
        <h2 className="sheet-title">종목 고치기</h2>
        <p className="sheet-message">
          {canDelete ? '아직 쓰이지 않아 지울 수도 있어요.' : '지난 기록에도 바꾼 이름으로 보여요.'}
        </p>
        <input
          className="select"
          value={name}
          maxLength={EXERCISE_NAME_MAX}
          aria-label="종목 이름"
          onChange={(e) => {
            setName(e.target.value)
            setError('')
          }}
        />
        <div className="chips custom-exercise-parts" role="group" aria-label="부위">
          {PARTS.map((p) => (
            <button
              key={p}
              type="button"
              className={`chip ${part === p ? 'selected' : ''}`}
              aria-pressed={part === p}
              onClick={() => setPart(p)}
            >
              {BODY_PART_LABELS[p]}
            </button>
          ))}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet-actions">
          <button type="submit" className="btn btn-primary">
            저장
          </button>
          {canDelete && (
            <button
              type="button"
              className="btn btn-danger-text"
              onClick={() => void run(() => deleteCustomExercise(db, exercise.id))}
            >
              이 종목 지우기
            </button>
          )}
          <button type="button" className="btn btn-plain" onClick={props.onClose}>
            취소
          </button>
        </div>
      </form>
    </div>
  )
}
