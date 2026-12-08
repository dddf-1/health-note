import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { MonthCalendar } from '../components/MonthCalendar'
import { db } from '../db/db'
import { historyExerciseOptions, listWorkoutHistory } from '../db/history'
import { getSettings } from '../db/repo'
import { DEFAULT_SETTINGS } from '../db/types'
import { formatMinutes, formatVolume } from '../lib/format'

const dateOf = (t: number) =>
  new Date(t).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short' })

/** 상세에 다녀와도 고른 종목 유지 (앱을 닫으면 초기화) */
const FILTER_KEY = 'health-note.history-exercise'
const loadFilter = () => {
  const n = Number(sessionStorage.getItem(FILTER_KEY))
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

const monthOf = (t: number) =>
  new Date(t).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long' })

/** 3-1 기록 목록 (월별로 묶음) */
export function HistoryScreen(props: { onOpen: (workoutId: number) => void }) {
  const list = useLiveQuery(() => listWorkoutHistory(db))
  const unit = useLiveQuery(() => getSettings(db))?.unit ?? DEFAULT_SETTINGS.unit
  /** 이 종목을 한 운동만 보기 (null 이면 전부) */
  const [exerciseId, setExerciseId] = useState<number | null>(loadFilter)
  const pick = (id: number | null) => {
    setExerciseId(id)
    if (id === null) sessionStorage.removeItem(FILTER_KEY)
    else sessionStorage.setItem(FILTER_KEY, String(id))
  }

  if (!list) return <p className="muted">불러오는 중…</p>
  if (list.length === 0) {
    return (
      <section className="card empty-card">
        <p className="routine">아직 기록이 없어요</p>
        <p className="muted">운동을 완료하면 여기에 쌓여요.</p>
      </section>
    )
  }

  const options = historyExerciseOptions(list)
  const picked = options.find((o) => o.exerciseId === exerciseId)
  const shown = picked ? list.filter((w) => w.exerciseIds.includes(picked.exerciseId)) : list

  const months = new Map<string, typeof list>()
  for (const w of shown) {
    const key = monthOf(w.startedAt)
    months.set(key, [...(months.get(key) ?? []), w])
  }

  return (
    <>
      <select
        className="select history-filter"
        aria-label="종목으로 거르기"
        value={picked?.exerciseId ?? ''}
        onChange={(e) => pick(e.target.value === '' ? null : Number(e.target.value))}
      >
        <option value="">모든 종목</option>
        {options.map((o) => (
          <option key={o.exerciseId} value={o.exerciseId}>
            {o.name} ({o.count}회)
          </option>
        ))}
      </select>
      <MonthCalendar workouts={shown} onOpen={props.onOpen} />
      {[...months.entries()].map(([month, items]) => (
        <section key={month} className="history-month">
          <h2 className="label">
            {month} · {items.length}회
          </h2>
          {items.map((w) => (
            <button key={w.workoutId} type="button" className="card history-item" onClick={() => props.onOpen(w.workoutId)}>
              <span className="history-top">
                <strong>{w.routineName}</strong>
                <span className="muted">{dateOf(w.startedAt)}</span>
              </span>
              <span className="muted history-exercises">{w.exerciseNames.join(' · ')}</span>
              <span className="history-stats">
                {formatMinutes(w.durationMs)} · {w.setCount}세트 · {formatVolume(w.totalVolumeKg, unit)}
              </span>
            </button>
          ))}
        </section>
      ))}
    </>
  )
}
