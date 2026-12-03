import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { isTauri } from '@tauri-apps/api/core'
import { openUrl } from '@tauri-apps/plugin-opener'
import { createAppQueryClient } from '@vtsuru/api'
import { createWebPlatformAdapter, PlatformProvider, type PlatformAdapter } from '@vtsuru/platform'
import { useEffect } from 'react'

import { desktopRouter } from './router'
import { createDesktopLiveBridge } from './stores/rpcServerStore'
import { startDesktopHeartbeat } from './tauri/heartbeat'
import { createDesktopStorage } from './tauri/storage'

function createDesktopPlatformAdapter(): PlatformAdapter {
  const base = createWebPlatformAdapter({ host: 'desktop' })
  return {
    ...base,
    runtime: isTauri() ? 'desktop' : 'web',
    storage: createDesktopStorage(),
    liveBridge: createDesktopLiveBridge(),
    async openExternal(url) {
      if (isTauri()) {
        try {
          await openUrl(url)
          return
        } catch {
          // fallback to browser tab
        }
      }
      await base.openExternal(url)
    },
  }
}

const queryClient = createAppQueryClient()
const platform = createDesktopPlatformAdapter()

export function DesktopApp() {
  useEffect(() => {
    startDesktopHeartbeat()
  }, [])

  return (
    <PlatformProvider adapter={platform}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={desktopRouter} />
      </QueryClientProvider>
    </PlatformProvider>
  )
}
