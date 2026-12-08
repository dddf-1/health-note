import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { deleteBodyWeight, getBodyWeightSummary, saveBodyWeight } from '../db/bodyWeight'
import type { BodyWeight, WeightUnit } from '../db/types'
import { fromDisplayWeight, toDisplayWeight } from '../domain/rules'

/** 표시 단위로 소수 한 자리 */
const round1 = (kg: number, unit: WeightUnit) => Math.round(toDisplayWeight(kg, unit) * 10) / 10
const show = (kg: number, unit: WeightUnit) => String(round1(kg, unit))

const shortDate = (key: string) => {
  const [, m, d] = key.split('-').map(Number)
  return `${m}/${d}`
}

/** 성장 탭: 체중 기록 (하루 하나) + 최근 추이 */
export function BodyWeightCard(props: { unit: WeightUnit }) {
  const summary = useLiveQuery(() => getBodyWeightSummary(db))
  const [editing, setEditing] = useState(false)
  if (!summary) return null
  const { today, latest, previous, recent } = summary
  const { unit } = props
  // 화면에 보이는 (반올림한) 값끼리 비교해야 숫자가 맞아 보인다
  const diff = latest && previous ? round1(latest.weightKg, unit) - round1(previous.weightKg, unit) : 0
  const diffText = Math.round(Math.abs(diff) * 10) / 10

  return (
    <section className="card">
      <p className="label">체중</p>
      {latest ? (
        <div className="progress-head">
          <strong className="progress-value">
            {show(latest.weightKg, unit)}
            {unit}
          </strong>
          <span className="muted">
            {today ? '오늘' : shortDate(latest.date)}
            {previous && ` · 지난번보다 ${diffText === 0 ? '같음' : `${diff > 0 ? '▲' : '▼'} ${diffText}`}`}
          </span>
        </div>
      ) : (
        <p className="muted">아침마다 재서 적어 두면 변화를 볼 수 있어요.</p>
      )}
      {recent.length > 1 && <Sparkline points={recent} unit={unit} />}
      <button type="button" className="btn btn-small" onClick={() => setEditing(true)}>
        {today ? '오늘 체중 고치기' : '오늘 체중 적기'}
      </button>
      {editing && (
        <BodyWeightSheet
          unit={unit}
          initial={today ?? latest}
          canDelete={today !== undefined}
          onClose={() => setEditing(false)}
        />
      )}
    </section>
  )
}

/** 최근 기록 꺾은선 (날짜 간격은 무시하고 기록 순서대로) */
function Sparkline(props: { points: BodyWeight[]; unit: WeightUnit }) {
  const values = props.points.map((p) => toDisplayWeight(p.weightKg, props.unit))
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const W = 300
  const H = 56
  const PAD = 4
  const xy = values.map((v, i) => [
    PAD + (i / (values.length - 1)) * (W - PAD * 2),
    PAD + (1 - (v - min) / span) * (H - PAD * 2),
  ])
  const first = props.points[0]
  const last = props.points[props.points.length - 1]

  return (
    <div className="weight-spark">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`최근 체중 ${props.points.map((p) => show(p.weightKg, props.unit)).join(', ')}${props.unit}`}
      >
        <polyline points={xy.map(([x, y]) => `${x},${y}`).join(' ')} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="weight-spark-dates" aria-hidden="true">
        <span>{shortDate(first.date)}</span>
        <span>{shortDate(last.date)}</span>
      </div>
    </div>
  )
}

function BodyWeightSheet(props: {
  unit: WeightUnit
  initial?: BodyWeight
  canDelete: boolean
  onClose: () => void
}) {
  const [draft, setDraft] = useState(props.initial ? show(props.initial.weightKg, props.unit) : '')
  const [error, setError] = useState('')

  const save = async () => {
    const value = Number(draft.replace(',', '.'))
    if (draft.trim() === '' || !Number.isFinite(value)) {
      setError('숫자로 적어 주세요')
      return
    }
    try {
      await saveBodyWeight(db, fromDisplayWeight(value, props.unit))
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
        aria-label="오늘 체중"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <h2 className="sheet-title">오늘 체중</h2>
        <p className="sheet-message">하루에 하나만 남아요. 다시 적으면 오늘 값이 바뀌어요.</p>
        <div className="weight-input">
          <input
            className="select"
            type="text"
            inputMode="decimal"
            value={draft}
            placeholder={props.unit === 'kg' ? '예: 72.5' : '예: 160'}
            aria-label={`체중 (${props.unit})`}
            aria-invalid={error !== ''}
            autoFocus
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              setDraft(e.target.value)
              setError('')
            }}
          />
          <span className="muted">{props.unit}</span>
        </div>
        {error && (
          <p className="error weight-error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet-actions">
          <button type="submit" className="btn btn-primary">
            저장
          </button>
          {props.canDelete && props.initial && (
            <button
              type="button"
              className="btn btn-plain"
              onClick={() => void deleteBodyWeight(db, props.initial!.date).then(props.onClose)}
            >
              오늘 기록 지우기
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
