// 체중 기록: 하루에 하나 (같은 날 다시 적으면 덮어씀). 무게는 항상 kg 로 저장
import type { HealthNoteDB } from './db'
import type { BodyWeight } from './types'
import { ValidationError } from './repo'

export const BODY_WEIGHT_MIN_KG = 20
export const BODY_WEIGHT_MAX_KG = 300
/** 성장 탭 그래프에 보여 줄 최근 기록 수 */
export const BODY_WEIGHT_RECENT = 12

const pad = (n: number) => String(n).padStart(2, '0')

/** 기기 시간 기준 YYYY-MM-DD */
export function localDateKey(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const isDateKey = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))

export const isBodyWeightKg = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= BODY_WEIGHT_MIN_KG && v <= BODY_WEIGHT_MAX_KG

/** 오늘 체중 저장 (0.01kg 단위로 반올림) */
export async function saveBodyWeight(db: HealthNoteDB, weightKg: number, now = Date.now()): Promise<void> {
  const kg = Math.round(weightKg * 100) / 100
  if (!isBodyWeightKg(kg)) {
    throw new ValidationError(`체중은 ${BODY_WEIGHT_MIN_KG}~${BODY_WEIGHT_MAX_KG}kg 사이로 적어 주세요`)
  }
  await db.bodyWeights.put({ date: localDateKey(now), weightKg: kg, recordedAt: now })
}

export async function deleteBodyWeight(db: HealthNoteDB, date: string): Promise<void> {
  await db.bodyWeights.delete(date)
}

export interface BodyWeightSummary {
  /** 오늘 적은 값 (없으면 undefined) */
  today?: BodyWeight
  latest?: BodyWeight
  /** 최신 기록 바로 전 기록 */
  previous?: BodyWeight
  /** 그래프용 최근 기록, 오래된 것부터 */
  recent: BodyWeight[]
}

export async function getBodyWeightSummary(db: HealthNoteDB, now = Date.now()): Promise<BodyWeightSummary> {
  // 기본 키(날짜) 순서 = 시간 순서
  const recent = (await db.bodyWeights.reverse().limit(BODY_WEIGHT_RECENT).toArray()).reverse()
  const latest = recent[recent.length - 1]
  const today = latest?.date === localDateKey(now) ? latest : undefined
  return { today, latest, previous: recent[recent.length - 2], recent }
}
