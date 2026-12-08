import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { getRecentWeeks } from '../db/history'

/** 성장 탭: 최근 8주 운동일 막대 + 주간 목표 선. 목표를 채운 주만 초록 */
export function RecentWeeksCard() {
  const data = useLiveQuery(() => getRecentWeeks(db))
  if (!data || data.weeks.every((w) => w.days === 0)) return null
  const { goal, weeks } = data
  const top = Math.max(goal, ...weeks.map((w) => w.days), 1)
  const met = weeks.filter((w) => w.days >= goal).length

  return (
    <section className="card">
      <p className="label">
        최근 8주 운동일 · 목표 {goal}회 달성 {met}주
      </p>
      <div
        className="weeks-chart"
        role="img"
        aria-label={`최근 8주 운동일: ${weeks.map((w) => `${w.days}일`).join(', ')}`}
      >
        <span className="weeks-goal" style={{ bottom: `calc(var(--weeks-date-h) + ${goal / top} * var(--weeks-track-h))` }} aria-hidden="true" />
        {weeks.map((w, i) => {
          const d = new Date(w.weekStart)
          return (
            <div key={w.weekStart} className="weeks-col" aria-hidden="true">
              <span className="weeks-num">{w.days > 0 ? w.days : ''}</span>
              <span className="weeks-track">
                <span
                  className={`weeks-bar ${w.days >= goal ? 'met' : ''} ${i === weeks.length - 1 ? 'now' : ''}`}
                  style={{ height: `${(w.days / top) * 100}%` }}
                />
              </span>
              <span className="weeks-date">{i === weeks.length - 1 ? '이번 주' : `${d.getMonth() + 1}/${d.getDate()}`}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}
