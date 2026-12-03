import { RouterProvider } from '@tanstack/react-router'
import { useLayoutEffect } from 'react'

import { bindStudioTheme } from './auth/theme'
import { studioRouter } from './router'

export function App() {
  useLayoutEffect(bindStudioTheme, [])

  return <RouterProvider router={studioRouter} />
}
