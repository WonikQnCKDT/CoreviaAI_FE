import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/styles/index.css'
import App from '@/app/App.tsx'
import { installDemoTransport } from '@/shared/api/client'

/**
 * 데모 모드는 백엔드 대신 데모 API(API 명세 형식 응답)를 먼저 설치한 뒤 화면을 그린다.
 * 모드 판단은 authContext의 AUTH_MODE와 같다("api"가 아니면 데모). 빌드 값을 여기서 직접 비교해야
 * api 모드 빌드에서 이 분기와 데모 API 코드가 번들에서 빠진다(다른 모듈의 상수를 거치면 빠지지 않는다).
 */
const start = async () => {
  if (import.meta.env.VITE_AUTH_MODE !== 'api') {
    const { createBrowserDemoApi } = await import('@/mocks/demoApi')
    installDemoTransport(createBrowserDemoApi())
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void start()
