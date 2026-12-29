import { toast } from 'vue-sonner'

import {
  GetSelfAccount,
  Login,
  UpdateAccountLoop,
  applyAccountSession,
  enterDemoMode,
  isDemoAccount,
  isDevAutoLoginSuppressed,
  isLoadingAccount,
  leaveDemoToRegister,
  useAccount,
} from '@/api/account'
import { cookie, demoSessionToken } from '@/api/auth'
import { registerDemoReadOnlyHandler } from '@/api/query'
import { getApiVtsuruVersion } from '@/api/generated/vtsuru/vtsuru'
import router from '@/app/router'
import { isAutomaticAPIFailover, isTauri, markAPIFailover, setSelectedAPIKey } from '@/shared/config'
import { getTauriWindowLabel, listenTauri } from '@/shared/platform'
import { identifyAnalyticsUser, initAnalytics } from '@/shared/services/analytics'
import { FRONTEND_OVERLAY_RELOAD_EVENT, markFrontendUpdatePending } from '@/shared/services/frontendUpdate'
import { persistedGetItemRaw, persistedSetItemRaw, whenPersistedReady } from '@/shared/storage/persist'
import { isObsRoutePath } from '@/shared/utils/network'
import { getUserErrorMessage } from '@/shared/utils/userError'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { useNotificationStore } from '@/domains/notifications/useNotificationStore'

let currentVersion: string
let isHaveNewVersion = false

function isObsOverlay() {
  const path = window.location.pathname
  return isObsRoutePath(path) && !path.endsWith('-manage')
}

export function InitVTsuru() {
  showAPIFailoverNotification()
  void initSecondaryTauriReloadSync()
  void loadVersionAndStart()
}

const BOOT_VERSION_TIMEOUT_MS = 8000

async function loadVersionAndStart() {
  try {
    const version = await getApiVtsuruVersion({ timeoutMs: BOOT_VERSION_TIMEOUT_MS })
    if (version.code == 200) {
      currentVersion = version.data
      const savedVersion = await persistedGetItemRaw('Version')
      await persistedSetItemRaw('Version', currentVersion)

      if (!isTauri() && currentVersion && savedVersion && savedVersion !== currentVersion) {
        setTimeout(() => {
          location.reload()
        }, 1000)
        if (!isObsOverlay()) {
          toast.info('发现新的版本更新，将自动刷新页面', {
            duration: 5000,
            description: currentVersion,
          })
        }
      } else {
        InitVersionCheck()
      }
    }
    await InitOther()
  } catch (err) {
    if (markAPIFailover()) {
      console.log('默认API调用失败, 切换至故障转移节点')
      showAPIFailoverNotification()
      await loadVersionAndStart()
      return
    }
    console.warn('[vtsuru] 主备 API 均不可达，已结束启动加载态', err)
    isLoadingAccount.value = false
    if (!isObsOverlay()) {
      toast.error('无法连接服务器，请检查网络后刷新重试')
    }
  }
}

function showAPIFailoverNotification() {
  if (!isAutomaticAPIFailover.value || isObsOverlay()) return

  let switching = false
  toast.warning('当前正在使用备用线路', {
    description: '主线路恢复后可切回',
    duration: 10000,
    action: {
      label: '切回主线路',
      onClick: async () => {
        if (switching) return
        switching = true
        toast.info('正在切回主线路...')
        try {
          await setSelectedAPIKey('main')
          location.reload()
        } catch (error) {
          console.warn('[vtsuru] 切回主 API 失败', error)
          switching = false
          toast.error('切回失败，请在管理后台总览页「API 节点设置」中手动切换')
        }
      },
    },
  })
}

function canInitHyperDX(): boolean {
  if (import.meta.env.DEV || import.meta.env.MODE === 'development') return false
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  )
    return false
  if (typeof window !== 'undefined' && isObsRoutePath(window.location.pathname)) return false
  // 夸克/UC 的 Observer 实现不完整, HyperDX 点击插桩会炸 takeRecords
  if (/Quark|UCBrowser/i.test(navigator.userAgent)) return false
  if (typeof MutationObserver === 'undefined' || typeof MutationObserver.prototype.takeRecords !== 'function') {
    return false
  }
  return true
}

async function initHyperDX() {
  if (!canInitHyperDX()) return
  try {
    const mod = await import('@hyperdx/browser')
    const HyperDX = (mod as any).default ?? mod
    HyperDX.init({
      apiKey: '7d1eb66c-24b8-445e-a406-dc2329fa9423',
      service: 'vtsuru.live',
      tracePropagationTargets: [/^https:\/\/(api|failover-api)\.vtsuru\.suki\.club\//i],
      advancedNetworkCapture: false,
      ignoreUrls: [/localhost/i, /^https:\/\/files\.vtsuru\.suki\.club\//i],
    })
    ;(window as any).__HyperDX__ = HyperDX
  } catch (err) {
    console.warn('[hyperdx] 初始化失败', err)
  }
}

// 本地调试自动登录: 在 .env.local 配 VITE_DEV_LOGIN_TOKEN 或 VITE_DEV_LOGIN_NAME + VITE_DEV_LOGIN_PASSWORD
// 免去 Playwright 等无头环境手动登录。手动登出后本次标签页不再自动登录。
// 生产构建下 import.meta.env.DEV 为 false, 整段被摇树删除
async function devAutoLogin() {
  await whenPersistedReady(cookie)
  const wantsDemo = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo') === '1'
  if (!import.meta.env.DEV || cookie.value?.cookie || demoSessionToken.value || wantsDemo || isDevAutoLoginSuppressed()) return

  const token = import.meta.env.VITE_DEV_LOGIN_TOKEN?.trim()
  if (token) {
    await GetSelfAccount(token)
    return
  }

  const name = import.meta.env.VITE_DEV_LOGIN_NAME?.trim()
  const password = import.meta.env.VITE_DEV_LOGIN_PASSWORD
  if (!name || !password) return

  const result = await Login(name, password)
  if (result.code != 200) {
    console.warn(`[vtsuru] dev 自动登录失败: ${result.message}`)
    return
  }
  applyAccountSession(result.data)
  isLoadingAccount.value = false
  console.log(`[vtsuru] dev 自动登录成功: ${result.data.account.name}`)
}

async function InitOther() {
  let lastDemoToastAt = 0
  registerDemoReadOnlyHandler((msg) => {
    const now = Date.now()
    if (now - lastDemoToastAt < 2500) return
    lastDemoToastAt = now
    toast.info('体验模式仅供浏览', {
      id: 'vtsuru-demo-readonly',
      description: msg,
      duration: 5000,
      action: {
        label: '免费注册',
        onClick: () => {
          leaveDemoToRegister((to) => void router.push(to))
        },
      },
    })
  })

  const pathname = typeof window !== 'undefined' ? window.location.pathname : ''
  const isObsRoute = isObsRoutePath(pathname)
  const isInviteJoinRoute = pathname === '/join' || pathname === '/org/join'
  const urlSearch = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()
  const routeToken = isInviteJoinRoute
    ? undefined
    : urlSearch.get('token')?.trim() || undefined

  // 先剥离非 /obs 路由地址栏中的 ?token=，再初始化分析与可观测性 SDK，避免明文凭据外泄
  if (routeToken && typeof window !== 'undefined' && !isObsRoute && !isInviteJoinRoute) {
    const cleanUrl = new URL(window.location.href)
    cleanUrl.searchParams.delete('token')
    window.history.replaceState(window.history.state, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash)
  }

  // 并发初始化分析、HyperDX 与本地 TTS，不阻塞账号鉴权请求
  void initAnalytics()
  const hyperdxPromise = initHyperDX()
  void InitTTS()
  await devAutoLogin()
  const account = useAccount()
  const hasExistingSession = Boolean(cookie.value?.cookie?.trim()) || account.value.id > 0
  const effectiveRouteToken =
    routeToken && (!hasExistingSession || isObsRoute || import.meta.env.DEV) ? routeToken : undefined
  const wantsDemo = urlSearch.get('demo') === '1' && !effectiveRouteToken && !cookie.value?.cookie
  if (wantsDemo && !(account.value.id > 0)) {
    const demoRes = await enterDemoMode()
    if (!demoRes.ok) {
      toast.error(getUserErrorMessage(demoRes.message, '暂时无法进入体验模式'))
      isLoadingAccount.value = false
    }
    if (typeof window !== 'undefined') {
      const cleanUrl = new URL(window.location.href)
      cleanUrl.searchParams.delete('demo')
      window.history.replaceState(window.history.state, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash)
    }
  } else if (effectiveRouteToken || !(account.value.id > 0)) {
    // OBS 路由的 ?token= 仅作当前覆盖层页面临时凭据，禁止持久化覆写浏览器主账号登录态
    await GetSelfAccount(effectiveRouteToken, { persistCookie: !isObsRoute })
  }
  const useAuth = useBiliAuth()
  if (account.value.id && !isDemoAccount.value) {
    void import('@/shared/services/sentry')
      .then(({ setSentryUser }) => setSentryUser(account.value))
      .catch(() => {})
    identifyAnalyticsUser(account.value)
    void hyperdxPromise.then(() => {
      const HyperDX = (window as any).__HyperDX__
      HyperDX?.setGlobalAttributes({
        userId: account.value.id.toString(),
        userName: account.value.name,
      })
    })
  }
  void useAuth.getAuthInfo().catch((error) => console.error('[bili-auth] 初始化认证信息失败', error))
  UpdateAccountLoop()

  useNotificationStore().init()
}
let versionCheckTimer: ReturnType<typeof setInterval> | undefined
let overlayReloadUnlisten: (() => void) | undefined
let overlayReloadSetupGeneration = 0

async function initSecondaryTauriReloadSync() {
  if (!isTauri() || import.meta.env.DEV) return
  if (overlayReloadUnlisten) return
  const gen = ++overlayReloadSetupGeneration
  const label = await getTauriWindowLabel()
  if (gen !== overlayReloadSetupGeneration || !label || label === 'main') return
  const unlisten = await listenTauri(FRONTEND_OVERLAY_RELOAD_EVENT, () => {
    window.location.reload()
  })
  if (gen !== overlayReloadSetupGeneration) {
    unlisten()
    return
  }
  overlayReloadUnlisten = unlisten
}

export function stopVersionCheck() {
  overlayReloadSetupGeneration++
  overlayReloadUnlisten?.()
  overlayReloadUnlisten = undefined
  if (versionCheckTimer === undefined) return
  clearInterval(versionCheckTimer)
  versionCheckTimer = undefined
}

import.meta.hot?.dispose(stopVersionCheck)

function InitVersionCheck() {
  if (versionCheckTimer !== undefined) return
  versionCheckTimer = setInterval(() => {
    if (!isTauri() && isHaveNewVersion) {
      return
    }
    ;(
      getApiVtsuruVersion() as Promise<unknown> as Promise<{
        code: number
        data: string
      }>
    )
      .then((keepCheckData) => {
        if (keepCheckData.code == 200 && keepCheckData.data && keepCheckData.data != currentVersion) {
          currentVersion = keepCheckData.data
          void persistedSetItemRaw('Version', currentVersion)
          console.log(`[vtsuru] 发现新版本: ${currentVersion}`)

          if (isTauri()) {
            if (!import.meta.env.DEV) {
              markFrontendUpdatePending(currentVersion)
            }
            return
          }

          isHaveNewVersion = true
          if (router.currentRoute.value?.meta?.forceReload || isObsOverlay()) {
            location.reload()
          } else {
            toast.info('发现新的版本更新', {
              description: `版本 ${currentVersion}，刷新页面后生效`,
              duration: 15000,
              action: {
                label: '刷新',
                onClick: () => location.reload(),
              },
            })
          }
        }
      })
      .catch((err) => {
        console.warn('[vtsuru] 版本检查失败', err)
      })
  }, 60 * 1000)
}
async function InitTTS() {
  try {
    const mod = await import('easy-speech')
    const EasySpeech = (mod as any).default ?? mod
    const result = EasySpeech.detect()
    if (result.speechSynthesis) {
      EasySpeech.init({ maxTimeout: 5000, interval: 250 })
        .then(() => console.log('[SpeechSynthesis] 已加载tts服务'))
        .catch((e) => console.error(e))
    } else {
      console.log('[SpeechSynthesis] 当前浏览器不支持tts服务')
    }
  } catch {
    console.log('[SpeechSynthesis] 当前浏览器不支持tts服务')
  }
}
