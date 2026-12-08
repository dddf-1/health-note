import { useState } from 'react'
import { REST_MAX, REST_MIN } from '../db/manage'
import { formatRest } from '../lib/format'

const STEP = 15

/** 종목별 휴식 시간 (예: 스쿼트는 3분, 컬은 1분) */
export function RestSheet(props: {
  exerciseName: string
  /** 이 종목에 정한 값 (없으면 undefined) */
  seconds: number | undefined
  /** 종목 값이 없을 때 쓰는 값 (루틴 또는 설정) */
  fallbackSeconds: number
  onSave: (seconds: number | undefined) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(props.seconds ?? props.fallbackSeconds)
  const step = (dir: 1 | -1) => setDraft((s) => Math.min(REST_MAX, Math.max(REST_MIN, s + dir * STEP)))

  return (
    <div className="sheet-backdrop" role="presentation" onClick={props.onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`${props.exerciseName} 휴식 시간`}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="sheet-title">{props.exerciseName} 휴식 시간</h2>
        <p className="sheet-message">
          이 종목 세트를 체크할 때만 써요.
          {props.seconds === undefined && ` 지금은 기본값 ${formatRest(props.fallbackSeconds)}을 따라요.`}
        </p>
        <div className="rest-stepper">
          <button
            type="button"
            className="step-btn"
            aria-label="휴식 줄이기"
            disabled={draft <= REST_MIN}
            onClick={() => step(-1)}
          >
            −
          </button>
          <strong className="rest-stepper-value" aria-live="polite">
            {formatRest(draft)}
          </strong>
          <button
            type="button"
            className="step-btn"
            aria-label="휴식 늘리기"
            disabled={draft >= REST_MAX}
            onClick={() => step(1)}
          >
            +
          </button>
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn btn-primary" onClick={() => props.onSave(draft)}>
            저장
          </button>
          {props.seconds !== undefined && (
            <button type="button" className="btn btn-plain" onClick={() => props.onSave(undefined)}>
              기본값 따르기 ({formatRest(props.fallbackSeconds)})
            </button>
          )}
          <button type="button" className="btn btn-plain" onClick={props.onClose}>
            취소
          </button>
        </div>
      </div>
    </div>
  )
}
