import 'virtual:uno.css'
import '@vtsuru/ui/styles.css'
import { QueryClientProvider } from '@tanstack/react-query'
import { isTauri } from '@tauri-apps/api/core'
import { createAppQueryClient } from '@vtsuru/api'
import { createWebPlatformAdapter, PlatformProvider, type PlatformAdapter } from '@vtsuru/platform'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App'

function createDesktopPlatformAdapter(): PlatformAdapter {
  const base = createWebPlatformAdapter({ host: 'desktop' })
  return {
    ...base,
    runtime: isTauri() ? 'desktop' : 'web',
  }
}

const queryClient = createAppQueryClient()
const platform = createDesktopPlatformAdapter()

const container = document.getElementById('root')
if (!container) {
  throw new Error('Root mount element #root not found')
}

createRoot(container).render(
  <StrictMode>
    <PlatformProvider adapter={platform}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </PlatformProvider>
  </StrictMode>,
)
