import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { listPersonalRecords } from '../db/history'
import type { WeightUnit } from '../db/types'
import { startOfWeek } from '../domain/rules'
import { formatWeight } from '../lib/format'

const PREVIEW = 3

/** 성장 탭: 종목별 최고 기록 (최근에 세운 것부터). 누르면 그 종목 그래프로 */
export function PersonalRecordsCard(props: { unit: WeightUnit; onPick: (exerciseId: number) => void }) {
  const records = useLiveQuery(() => listPersonalRecords(db))
  const [showAll, setShowAll] = useState(false)
  const [weekStart] = useState(() => startOfWeek(Date.now()))
  if (!records || records.length === 0) return null
  const w = (kg: number) => `${formatWeight(kg, props.unit)}${props.unit}`
  const shown = showAll ? records : records.slice(0, PREVIEW)

  return (
    <section className="card">
      <p className="label">최고 기록 · 최근에 세운 순</p>
      <ul className="pr-list">
        {shown.map((r) => {
          const d = new Date(r.date)
          return (
            <li key={r.exerciseId}>
              <button type="button" onClick={() => props.onPick(r.exerciseId)}>
                <span className="pr-name">
                  {r.name}
                  {r.date >= weekStart && <span className="pr-new">이번 주</span>}
                </span>
                <span className="pr-set">
                  {w(r.weightKg)} × {r.reps}
                </span>
                <span className="pr-meta muted">
                  {d.getMonth() + 1}/{d.getDate()} · 1RM {w(r.e1rmKg)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {records.length > PREVIEW && (
        <button type="button" className="btn pr-more" onClick={() => setShowAll((v) => !v)}>
          {showAll ? '접기' : `전체 ${records.length}개 보기`}
        </button>
      )}
    </section>
  )
}
