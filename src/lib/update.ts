// 새 버전 알림: 홈 화면 앱은 다시 열지 않고 이어서 쓰면 옛 화면이 계속 돌아간다.
// 앱으로 돌아올 때마다 새 버전을 확인하고, 새 서비스 워커가 자리를 잡으면 알린다.

/** 한 번 확인한 뒤 이 시간 안에는 다시 확인하지 않는다 */
export const UPDATE_CHECK_GAP_MS = 10 * 60 * 1000

interface Deps {
  container: Pick<ServiceWorkerContainer, 'controller' | 'getRegistration' | 'addEventListener'> | undefined
  doc: Pick<Document, 'visibilityState' | 'addEventListener'>
  now: () => number
}

/**
 * 새 버전이 자리를 잡으면 onReady 를 한 번 부른다.
 * 처음 설치될 때(이전 컨트롤러가 없을 때)는 알리지 않는다.
 */
export function watchForUpdates(
  onReady: () => void,
  deps: Deps = { container: navigator.serviceWorker, doc: document, now: Date.now },
): void {
  const { container, doc, now } = deps
  if (!container) return
  const hadController = container.controller !== null
  let notified = false
  container.addEventListener('controllerchange', () => {
    if (!hadController || notified) return
    notified = true
    onReady()
  })

  let lastCheck = now()
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState !== 'visible' || now() - lastCheck < UPDATE_CHECK_GAP_MS) return
    lastCheck = now()
    void container
      .getRegistration()
      .then((reg) => reg?.update())
      .catch(() => {
        // 오프라인이면 다음에
      })
  })
}
