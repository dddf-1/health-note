import { useState } from 'react'
import { EXERCISE_NOTE_MAX } from '../db/manage'

/** 종목 메모 고치기 (예: 의자 4칸, 그립 넓게) */
export function NoteSheet(props: {
  exerciseName: string
  note: string
  onSave: (note: string) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(props.note)

  return (
    <div className="sheet-backdrop" role="presentation" onClick={props.onClose}>
      <form
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`${props.exerciseName} 메모`}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          props.onSave(draft)
        }}
      >
        <h2 className="sheet-title">{props.exerciseName} 메모</h2>
        <p className="sheet-message">이 종목을 할 때마다 보여요. 기구 세팅이나 자세 팁을 적어 두세요.</p>
        <input
          className="select note-input"
          value={draft}
          maxLength={EXERCISE_NOTE_MAX}
          placeholder="예: 의자 4칸, 그립 넓게"
          aria-label="메모"
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className="sheet-actions">
          <button type="submit" className="btn btn-primary">
            저장
          </button>
          {props.note && (
            <button type="button" className="btn btn-plain" onClick={() => props.onSave('')}>
              메모 지우기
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
