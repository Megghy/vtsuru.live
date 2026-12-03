import '@vtsuru/ui/styles.css'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'

const LazyDesktopApp = lazy(() => import('./DesktopApp').then((m) => ({ default: m.DesktopApp })))

const container = document.getElementById('root')
if (!container) {
  throw new Error('Root mount element #root not found')
}

createRoot(container).render(
  <StrictMode>
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LazyDesktopApp />
    </Suspense>
  </StrictMode>,
)
