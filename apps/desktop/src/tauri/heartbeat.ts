import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  clearInterval as clearWorkerInterval,
  setInterval as setWorkerInterval,
} from 'worker-timers'

import { isTauriRuntime, safeInvoke } from './runtime'

let heartbeatStarted = false
let heartbeatTimerId: number | null = null

function sendHeartbeat(): void {
  void safeInvoke('heartbeat')
}

export function startDesktopHeartbeat(): () => void {
  if (heartbeatStarted || !isTauriRuntime()) {
    return () => {}
  }

  let isMain = false
  try {
    isMain = getCurrentWindow().label === 'main'
  } catch {
    isMain = false
  }
  if (!isMain) {
    return () => {}
  }

  heartbeatStarted = true
  sendHeartbeat()

  heartbeatTimerId = setWorkerInterval(() => {
    sendHeartbeat()
  }, 2000)

  const onVisibilityOrFocus = () => {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      sendHeartbeat()
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pageshow', onVisibilityOrFocus)
    window.addEventListener('focus', onVisibilityOrFocus)
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityOrFocus)
  }

  return () => {
    heartbeatStarted = false
    if (heartbeatTimerId !== null) {
      clearWorkerInterval(heartbeatTimerId)
      heartbeatTimerId = null
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pageshow', onVisibilityOrFocus)
      window.removeEventListener('focus', onVisibilityOrFocus)
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityOrFocus)
    }
  }
}
