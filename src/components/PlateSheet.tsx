import { useState } from 'react'
import type { WeightUnit } from '../db/types'
import { BAR_OPTIONS, PLATES, platesPerSide, toDisplayWeight } from '../domain/rules'
import { formatWeight } from '../lib/format'

const BAR_KEY = 'health-note.plate-bar'

function savedBar(unit: WeightUnit): number {
  const saved = Number(localStorage.getItem(`${BAR_KEY}.${unit}`))
  return BAR_OPTIONS[unit].includes(saved) ? saved : BAR_OPTIONS[unit][0]
}

/** 운동 화면: 이 무게를 바벨에 끼우려면 한쪽에 어떤 원판이 필요한지 */
export function PlateSheet(props: { exerciseName: string; weightKg: number; unit: WeightUnit; onClose: () => void }) {
  const { unit } = props
  const [bar, setBar] = useState(() => savedBar(unit))
  const total = toDisplayWeight(props.weightKg, unit)
  const load = platesPerSide(total, bar, unit)
  const maxPlate = PLATES[unit][0]
  const n = (v: number) => formatWeight(v, 'kg') // 표시 단위 숫자 그대로 (단위 변환 없이)

  const pickBar = (b: number) => {
    setBar(b)
    localStorage.setItem(`${BAR_KEY}.${unit}`, String(b))
  }

  return (
    <div className="sheet-backdrop" role="presentation" onClick={props.onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="원판 계산"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="sheet-title">
          {props.exerciseName} {n(total)}
          {unit}
        </h2>
        <div className="chips" role="group" aria-label="바 무게">
          {BAR_OPTIONS[unit].map((b) => (
            <button
              key={b}
              type="button"
              className={`chip ${b === bar ? 'selected' : ''}`}
              aria-pressed={b === bar}
              onClick={() => pickBar(b)}
            >
              바 {b}
              {unit}
            </button>
          ))}
        </div>

        {load === null ? (
          <p className="sheet-message">
            바({bar}
            {unit})보다 가벼워요.
          </p>
        ) : (
          <>
            <p className="label">한쪽에 끼울 원판</p>
            {load.perSide.length === 0 ? (
              <p className="sheet-message">원판 없이 바만 들면 돼요.</p>
            ) : (
              <div className="plates" aria-label={`한쪽: ${load.perSide.map(n).join(', ')}`}>
                <span className="plate-bar" aria-hidden="true" />
                {load.perSide.map((p, i) => (
                  <span
                    key={i}
                    className="plate"
                    style={{ height: `${40 + (p / maxPlate) * 60}%` }}
                    aria-hidden="true"
                  >
                    {n(p)}
                  </span>
                ))}
              </div>
            )}
            {load.remainder > 0 && (
              <p className="plate-warn">
                원판으로 {n(load.remainder)}
                {unit}는 못 맞춰요 (가까운 무게: {n(total - load.remainder)}
                {unit})
              </p>
            )}
          </>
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
