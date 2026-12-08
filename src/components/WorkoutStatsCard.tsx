import type { RoutineComparison } from '../db/history'
import type { WeightUnit } from '../db/types'
import { toDisplayWeight } from '../domain/rules'
import { formatMinutes, formatVolume } from '../lib/format'

/** 운동 시간·총 볼륨·세트 + 같은 루틴 지난번과 비교 (완료 요약·기록 상세) */
export function WorkoutStatsCard(props: {
  durationMs: number
  totalVolumeKg: number
  doneSetCount: number
  unit: WeightUnit
  previous?: RoutineComparison | null
  routineName?: string
}) {
  const { previous, unit } = props
  const volumeDiff = previous ? props.totalVolumeKg - previous.volumeKg : 0
  // 표시 단위로 반올림해서 0이면 같음
  const sameVolume = Math.round(toDisplayWeight(Math.abs(volumeDiff), unit)) === 0
  const d = previous ? new Date(previous.date) : null

  return (
    <section className="card summary-stats">
      <div>
        <span className="label">운동 시간</span>
        <strong>{formatMinutes(props.durationMs)}</strong>
        {previous && <span className="trend">지난번 {formatMinutes(previous.durationMs)}</span>}
      </div>
      <div>
        <span className="label">총 볼륨</span>
        <strong>{formatVolume(props.totalVolumeKg, unit)}</strong>
        {previous && (
          <span className={`trend ${!sameVolume && volumeDiff > 0 ? 'up' : ''}`}>
            {sameVolume
              ? '= 지난번과 같음'
              : `${volumeDiff > 0 ? '▲' : '▼'} ${formatVolume(Math.abs(volumeDiff), unit)}`}
          </span>
        )}
      </div>
      <div>
        <span className="label">세트</span>
        <strong>{props.doneSetCount}</strong>
      </div>
      {d && (
        <p className="summary-compare muted">
          기준: 지난번 {props.routineName ?? '같은 루틴'} · {d.getMonth() + 1}/{d.getDate()}
        </p>
      )}
    </section>
  )
}
