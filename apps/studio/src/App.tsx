import { RouterProvider } from '@tanstack/react-router'
import { useEffect } from 'react'

import { AccountProvider } from './auth/useAccount'
import { studioRouter } from './router'

export function App() {
  useEffect(() => {
    // 路由跳转时自动保留管理员 ?as= 代管参数
    return studioRouter.subscribe('onBeforeNavigate', ({ fromLocation, toLocation }) => {
      if (!fromLocation || !toLocation) return
      const fromAs = new URLSearchParams(fromLocation.searchStr).get('as')
      const toParams = new URLSearchParams(toLocation.searchStr)
      if (fromAs && !toParams.get('as')) {
        toParams.set('as', fromAs)
        const nextUrl = `${toLocation.pathname}?${toParams.toString()}${toLocation.hash}`
        window.history.replaceState(window.history.state, '', nextUrl)
      }
    })
  }, [])

  return (
    <AccountProvider>
      <RouterProvider router={studioRouter} />
    </AccountProvider>
  )
}
