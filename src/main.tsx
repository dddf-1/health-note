import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ensurePersistentStorage } from './lib/storage'

// 기록이 브라우저 공간 정리로 지워지지 않게 (설정 → 데이터 백업에서 상태 확인)
void ensurePersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
