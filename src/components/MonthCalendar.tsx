import { useState } from 'react'

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']

/** F-18 기록 탭 달력: 운동한 날에 그린 점, 누르면 그날 운동 상세 (월요일 시작) */
export function MonthCalendar(props: {
  workouts: ReadonlyArray<{ workoutId: number; startedAt: number }>
  onOpen: (workoutId: number) => void
}) {
  const [now] = useState(() => new Date())
  const [cursor, setCursor] = useState(() => ({ year: now.getFullYear(), month: now.getMonth() }))
  const { year, month } = cursor

  // 날짜 → 그날 첫 운동
  const byDay = new Map<number, number>()
  for (const w of [...props.workouts].sort((a, b) => a.startedAt - b.startedAt)) {
    const d = new Date(w.startedAt)
    if (d.getFullYear() === year && d.getMonth() === month && !byDay.has(d.getDate())) {
      byDay.set(d.getDate(), w.workoutId)
    }
  }

  const lead = (new Date(year, month, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: Array<number | null> = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth()
  const move = (dir: -1 | 1) =>
    setCursor(({ year: y, month: m }) => {
      const d = new Date(y, m + dir, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })

  return (
    <section className="card calendar">
      <div className="calendar-head">
        <button type="button" className="icon-btn" aria-label="이전 달" onClick={() => move(-1)}>
          ‹
        </button>
        <strong>
          {year}년 {month + 1}월 · {byDay.size}일
        </strong>
        <button type="button" className="icon-btn" aria-label="다음 달" disabled={isCurrentMonth} onClick={() => move(1)}>
          ›
        </button>
      </div>
      <div className="calendar-grid">
        {WEEKDAYS.map((w) => (
          <span key={w} className="calendar-weekday">
            {w}
          </span>
        ))}
        {cells.map((day, i) => {
          if (day === null) return <span key={`e${i}`} />
          const workoutId = byDay.get(day)
          const today = isCurrentMonth && day === now.getDate()
          const className = `calendar-day ${workoutId ? 'done' : ''} ${today ? 'today' : ''}`
          return workoutId ? (
            <button
              key={day}
              type="button"
              className={className}
              aria-label={`${month + 1}월 ${day}일 운동 보기`}
              onClick={() => props.onOpen(workoutId)}
            >
              {day}
            </button>
          ) : (
            <span key={day} className={className}>
              {day}
            </span>
          )
        })}
      </div>
    </section>
  )
}
