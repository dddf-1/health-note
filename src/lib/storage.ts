// 기기 저장 공간 보호: 브라우저가 공간이 모자랄 때 기록(IndexedDB)을 지우지 않도록 요청

export type StorageProtection = 'protected' | 'not-protected' | 'unsupported'

/** 보호를 요청하고 결과를 알려준다 (이미 보호 중이면 다시 묻지 않음) */
export async function ensurePersistentStorage(
  storage: Pick<StorageManager, 'persist' | 'persisted'> | undefined = navigator.storage,
): Promise<StorageProtection> {
  if (!storage || typeof storage.persist !== 'function' || typeof storage.persisted !== 'function') {
    return 'unsupported'
  }
  try {
    if (await storage.persisted()) return 'protected'
    return (await storage.persist()) ? 'protected' : 'not-protected'
  } catch {
    return 'not-protected'
  }
}
