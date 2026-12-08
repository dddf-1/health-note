import { useEffect, useRef, useState } from 'react'
import { shareText } from '../lib/share'

const LABELS = {
  idle: '기록 공유하기',
  copied: '복사했어요 ✓ 붙여 넣기만 하면 돼요',
  failed: '공유하지 못했어요',
} as const

/** 운동 기록을 공유 창(휴대폰) 또는 클립보드로 */
export function ShareButton(props: { getText: () => Promise<string> }) {
  const [state, setState] = useState<keyof typeof LABELS>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const onClick = async () => {
    const result = await shareText(await props.getText())
    if (result !== 'copied' && result !== 'failed') return
    setState(result)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), 2500)
  }

  return (
    <button type="button" className="btn btn-large share-btn" aria-live="polite" onClick={() => void onClick()}>
      {LABELS[state]}
    </button>
  )
}
