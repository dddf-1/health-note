export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed'

/** 휴대폰이면 공유 창(카톡 등), 아니면 클립보드에 복사 */
export async function shareText(text: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
      // 공유가 막힌 환경이면 복사로
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}
