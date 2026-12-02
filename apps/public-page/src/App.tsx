import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { createAppQueryClient } from '@vtsuru/api'
import { createWebPlatformAdapter, PlatformProvider } from '@vtsuru/platform'
import { ConfirmHost, Toaster, TooltipProvider } from '@vtsuru/ui'

import { createPublicPageRouter } from './router'

const queryClient = createAppQueryClient()
const platform = createWebPlatformAdapter({ host: 'public-page' })
const router = createPublicPageRouter()

export function App() {
  return (
    <PlatformProvider adapter={platform}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <RouterProvider router={router} />
          <Toaster
            richColors
            position="top-center"
          />
          <ConfirmHost />
        </TooltipProvider>
      </QueryClientProvider>
    </PlatformProvider>
  )
}
