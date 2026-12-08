import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { getWeeklyBodyPartSets } from '../db/history'
import { BODY_PART_LABELS } from '../db/types'

/** 성장 탭: 이번 주 부위별 세트 수 (막대) + 지난주 위치(눈금)와 숫자 */
export function BodyPartWeekCard() {
  const weeks = useLiveQuery(() => getWeeklyBodyPartSets(db))
  if (!weeks || weeks.length === 0) return null
  const max = Math.max(...weeks.flatMap((w) => [w.thisWeek, w.lastWeek]), 1)

  return (
    <section className="card">
      <p className="label">이번 주 부위별 세트 (막대) · 지난주 (눈금)</p>
      <ul className="part-bars">
        {weeks.map((w) => (
          <li key={w.bodyPart}>
            <span className="part-name">{BODY_PART_LABELS[w.bodyPart]}</span>
            <span className="part-track" aria-hidden="true">
              <span className="part-fill" style={{ width: `${(w.thisWeek / max) * 100}%` }} />
              {w.lastWeek > 0 && <span className="part-tick" style={{ left: `${(w.lastWeek / max) * 100}%` }} />}
            </span>
            <span className="part-num">
              <b>{w.thisWeek}</b>
              <span className="muted"> / {w.lastWeek}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
