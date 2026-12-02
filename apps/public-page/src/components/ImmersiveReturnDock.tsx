import { Button, SimpleTooltip } from '@vtsuru/ui'
import { ArrowLeft, Home, Moon, Sun } from 'lucide-react'

import { usePublicPage } from '../context/public-page-context'

export function ImmersiveReturnDock() {
  const { navigateTo, isDark, themeLocked, toggleDark, activeMenuKey } = usePublicPage()

  return (
    <div className="fixed right-4 bottom-4 z-40 flex items-center gap-1.5 rounded-full border border-border bg-popover/90 p-1.5 shadow-lg backdrop-blur-md">
      {activeMenuKey !== 'home' && (
        <SimpleTooltip content="返回主页">
          <Button
            variant="ghost"
            size="xs"
            onClick={() => navigateTo('')}
          >
            <Home className="size-3.5" />
            <span>主页</span>
          </Button>
        </SimpleTooltip>
      )}
      <SimpleTooltip content="返回上一页">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="返回上一页"
          onClick={() => window.history.back()}
        >
          <ArrowLeft className="size-3.5" />
        </Button>
      </SimpleTooltip>
      {!themeLocked && (
        <SimpleTooltip content={isDark ? '切换浅色模式' : '切换深色模式'}>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={isDark ? '切换浅色模式' : '切换深色模式'}
            onClick={toggleDark}
          >
            {isDark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
          </Button>
        </SimpleTooltip>
      )}
    </div>
  )
}
