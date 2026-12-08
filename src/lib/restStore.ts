// 휴식 타이머를 화면을 나갔다 와도(홈 이동·앱 재시작) 이어가도록 저장

export const REST_KEY = 'health-note.rest'

export interface SavedRest {
  workoutId: number
  endsAt: number
  totalMs: number
}

/** 저장해 둔 휴식이 이 운동의 것이고 아직 안 끝났으면 돌려준다 */
export function parseSavedRest(raw: string | null, workoutId: number, now: number): SavedRest | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<SavedRest>
    if (v.workoutId !== workoutId) return null
    if (typeof v.endsAt !== 'number' || typeof v.totalMs !== 'number') return null
    if (!(v.totalMs > 0) || v.endsAt <= now) return null
    // 시계가 바뀌었거나 손댄 값: 남은 시간이 전체보다 길면 버린다
    if (v.endsAt - now > v.totalMs) return null
    return { workoutId, endsAt: v.endsAt, totalMs: v.totalMs }
  } catch {
    return null
  }
}

export function loadRest(workoutId: number, now = Date.now()): SavedRest | null {
  try {
    return parseSavedRest(localStorage.getItem(REST_KEY), workoutId, now)
  } catch {
    return null
  }
}

export function saveRest(rest: SavedRest | null): void {
  try {
    if (rest) localStorage.setItem(REST_KEY, JSON.stringify(rest))
    else localStorage.removeItem(REST_KEY)
  } catch {
    // 저장소를 못 쓰면 이어가기만 안 될 뿐
  }
}
