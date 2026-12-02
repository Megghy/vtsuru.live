import 'virtual:uno.css'
import '@vtsuru/ui/styles.css'
import { QueryClientProvider } from '@tanstack/react-query'
import { createAppQueryClient } from '@vtsuru/api'
import { createWebPlatformAdapter, PlatformProvider } from '@vtsuru/platform'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App'

const queryClient = createAppQueryClient()
const platform = createWebPlatformAdapter({ host: 'public-page' })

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
