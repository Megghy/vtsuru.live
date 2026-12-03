import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { TrayIcon } from '@tauri-apps/api/tray'
import { getCurrentWindow, PhysicalSize } from '@tauri-apps/api/window'
import { attachConsole } from '@tauri-apps/plugin-log'
import { relaunch } from '@tauri-apps/plugin-process'
import { check as checkAppUpdate } from '@tauri-apps/plugin-updater'
import { toast } from '@vtsuru/ui'

import { autoActionStore } from '../auto-action/autoActionStore'
import { biliAccountStore } from '../stores/biliAccountStore'
import { startDesktopMusicObs } from '../stores/desktopMusicObs'
import { startDesktopMusicRequests } from '../stores/desktopMusicRequests'
import { infoStore } from '../stores/infoStore'
import { desktopMusicPlayer, reportMusicError } from '../stores/musicPlayerStore'
import { obsStore } from '../stores/obsStore'
import { opsStore } from '../stores/opsStore'
import { overlayWindowStore } from '../stores/overlayWindowStore'
import { pngtuberStore } from '../stores/pngtuberStore'
import { rpcServerStore } from '../stores/rpcServerStore'
import { settingsStore } from '../stores/settingsStore'
import { musicBridgeStore } from '../stores/speechAndMediaStore'
import { speechStore } from '../stores/speechStore'
import { streamClipStore, reportStreamClipError } from '../stores/streamClipStore'
import { transcriptionStore } from '../stores/transcriptionStore'
import { startVtsDeckShortcuts } from '../stores/vtsDeckShortcuts'
import { vtsStore } from '../stores/vtsStore'
import { webFetcherStore } from '../stores/webFetcherStore'
import { startDesktopBackupSchedule } from './desktopBackup'
import { ensureSystemNotificationPermission, dispatchDesktopNotification } from './notifications'
import { clientRuntimeStore, isTauriRuntime, safeInvoke } from './runtime'

let initialized = false
const cleanupCallbacks: Array<() => void> = []
let updateTimer: ReturnType<typeof setInterval> | null = null

export async function checkClientAppUpdate(silent = true): Promise<void> {
  if (!isTauriRuntime()) {
    if (!silent) toast.info('当前处于浏览器预览模式')
    return
  }
  try {
    const update = await checkAppUpdate()
    if (!update) {
      if (!silent) toast.success('当前桌面端已是最新版本')
      return
    }
    toast.info(`发现桌面端新版本 ${update.version}`, {
      description: '正在后台下载并准备重启更新...',
    })
    await update.downloadAndInstall()
    await Promise.race([webFetcherStore.getState().stop(), new Promise((r) => setTimeout(r, 1500))])
    await relaunch()
  } catch (err) {
    if (!silent) {
      toast.error(`检查更新失败: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
}

async function stopPngtuberForExit() {
  const { stop, leaveRoom } = pngtuberStore.getState()
  await stop()
  await leaveRoom().catch((error) => toast.error(String(error)))
}

export async function gracefulExitDesktopClient(): Promise<void> {
  await Promise.race([
    Promise.all([webFetcherStore.getState().stop(), stopPngtuberForExit()]),
    new Promise((r) => setTimeout(r, 1500)),
  ])
  await infoStore
    .getState()
    .flushStats()
    .catch(() => {})
  if (isTauriRuntime()) {
    await safeInvoke('quit_app')
  }
}

export async function initDesktopEcosystem(): Promise<() => void> {
  if (initialized) return () => {}
  initialized = true
  cleanupCallbacks.push(startDesktopMusicRequests(), startDesktopMusicObs())

  await clientRuntimeStore.getState().refresh()
  await settingsStore.getState().init()
  const settings = settingsStore.getState().settings

  await ensureSystemNotificationPermission()
  if (isTauriRuntime()) {
    void attachConsole().catch(() => {})
    await safeInvoke('set_heartbeat_auto_reload', { enabled: settings.watchdogAutoReload })
    await safeInvoke('set_close_window_action', { action: settings.closeWindowAction })

    try {
      const mainWin = getCurrentWindow()
      if (mainWin.label === 'main') {
        await mainWin.setMinSize(new PhysicalSize(860, 580)).catch(() => {})
        const rt = clientRuntimeStore.getState()
        if (rt.autostartLaunch && settings.bootAsMinimized && !import.meta.env.DEV) {
          const visible = await mainWin.isVisible().catch(() => false)
          if (visible) {
            await mainWin.hide().catch(() => {})
            void dispatchDesktopNotification({
              title: 'VTsuru 桌面客户端已最小化运行',
              body: '应用已随系统静默启动并驻留托盘',
              showToast: false,
            })
          }
        }
        const unClose = await mainWin.onCloseRequested(async (ev) => {
          ev.preventDefault()
          const action = settingsStore.getState().settings.closeWindowAction
          if (action === 'exit') {
            await gracefulExitDesktopClient()
          } else {
            await mainWin.hide().catch(() => {})
          }
        })
        cleanupCallbacks.push(unClose)
      }
    } catch {
      // ignore window hook error
    }

    const unlisteners: UnlistenFn[] = []
    unlisteners.push(
      await listen('window://close-exit-requested', () => {
        void gracefulExitDesktopClient()
      }),
      await listen('tray://check-update', () => {
        void checkClientAppUpdate(false)
      }),
      await listen('tray://toggle-danmaku-click-through', () => {
        void overlayWindowStore.getState().toggleInteractive('danmaku')
      }),
      await listen('tray://unlock-all-overlays', () => {
        void overlayWindowStore.getState().updateDanmakuSettings({ interactive: true })
        void overlayWindowStore.getState().updateGiftSettings({ interactive: true })
      }),
    )
    cleanupCallbacks.push(() => {
      for (const u of unlisteners) u()
    })

    // 仅检查原生 main-tray；旧版未自带时才忽略不报错
    await TrayIcon.getById('main-tray').catch(() => null)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (
      e.key === 'F12' ||
      ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'i')
    ) {
      if (isTauriRuntime()) {
        void safeInvoke('open_dev_tools')
      }
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown)
    cleanupCallbacks.push(() => window.removeEventListener('keydown', onKeyDown))
  }

  await Promise.all([
    biliAccountStore.getState().init(),
    obsStore.getState().init(),
    vtsStore.getState().init(),
    desktopMusicPlayer.getState().init().catch(reportMusicError),
    overlayWindowStore.getState().init(),
    speechStore.getState().init(),
    pngtuberStore.getState().init(),
    opsStore.getState().init(),
    streamClipStore.getState().init(),
    transcriptionStore.getState().init(),
    musicBridgeStore.getState().refreshNeteaseStatus(),
    musicBridgeStore.getState().initNowPlayingConfig(),
  ])

  cleanupCallbacks.push(() => {
    speechStore.getState().dispose()
    void pngtuberStore.getState().stop()
    void streamClipStore.getState().stop().catch(reportStreamClipError)
  })

  await autoActionStore.getState().init()
  cleanupCallbacks.push(autoActionStore.getState().dispose)
  cleanupCallbacks.push(startDesktopBackupSchedule())

  const stopInfoPoll = infoStore.getState().startPolling()
  cleanupCallbacks.push(stopInfoPoll)

  if (isTauriRuntime()) {
    cleanupCallbacks.push(startVtsDeckShortcuts())
    await rpcServerStore.getState().start()
    cleanupCallbacks.push(() => rpcServerStore.getState().stop())
  }

  cleanupCallbacks.push(() => {
    void webFetcherStore.getState().stop()
  })
  if (settings.autoStartFetcher && !settings.devDisableDanmakuClient) {
    void webFetcherStore.getState().start(settings.fetcherType)
  }

  if (isTauriRuntime() && !import.meta.env.DEV) {
    void checkClientAppUpdate(true)
    updateTimer = setInterval(() => {
      void checkClientAppUpdate(true)
    }, 6 * 3600_000)
    cleanupCallbacks.push(() => {
      if (updateTimer) {
        clearInterval(updateTimer)
        updateTimer = null
      }
    })
  }

  return () => {
    initialized = false
    while (cleanupCallbacks.length > 0) {
      cleanupCallbacks.pop()?.()
    }
  }
}
