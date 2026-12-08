import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { getExerciseProgress } from '../db/history'
import type { WeightUnit } from '../db/types'
import { formatSetList } from '../lib/format'

const SHOWN = 5

/** 운동 중 ⋯ 메뉴: 이 종목의 최근 기록 (최근 것부터 5번) */
export function HistorySheet(props: {
  exerciseId: number
  exerciseName: string
  unit: WeightUnit
  onClose: () => void
}) {
  const points = useLiveQuery(() => getExerciseProgress(db, props.exerciseId), [props.exerciseId])
  const recent = points ? points.slice(-SHOWN).reverse() : undefined

  return (
    <div className="sheet-backdrop" role="presentation" onClick={props.onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`${props.exerciseName} 지난 기록`}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="sheet-title">{props.exerciseName} 지난 기록</h2>
        {recent && recent.length === 0 && <p className="sheet-message">아직 끝낸 기록이 없어요.</p>}
        {recent && recent.length > 0 && (
          <ul className="history-list">
            {recent.map((p) => {
              const d = new Date(p.date)
              return (
                <li key={p.workoutId} className="history-row">
                  <span className="history-date">
                    {d.getMonth() + 1}/{d.getDate()}
                  </span>
                  <span className="history-sets">{formatSetList(p.sets, props.unit) || '기록 없음'}</span>
                </li>
              )
            })}
          </ul>
        )}
        <div className="sheet-actions">
          <button type="button" className="btn btn-plain" onClick={props.onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  )
}
