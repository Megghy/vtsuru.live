import '@/shared/polyfills'
import '@unocss/reset/tailwind.css'
import 'virtual:uno.css'
import 'vue-sonner/style.css'
import { createPinia } from 'pinia'
import { createApp } from 'vue'

import { isLoadingAccount } from '@/api/account'
import { cookie } from '@/api/auth'
import { setBiliReserveHostLoader } from '@/domains/live-reserve/biliReserveApi'
import { initializeAPISelection } from '@/shared/config'
import { MotionRevealPlugin } from '@/shared/motion'
import { getTauriWindowLabel, isTauri } from '@/shared/platform'
import { setDesktopHostRegistryLoader } from '@/shared/rpc/desktopBridge'
import { installStaleChunkReload } from '@/shared/services/staleChunkReload'
import { initPersistedStorage, whenPersistedReady } from '@/shared/storage/persist'

import App from './App.vue'
import emitter from './mitt'
import router from './router'

// Monaco 的 worker 在编辑器组件中懒加载配置
// VueKonva 在 CanvasEditor 中按需注册，Sentry 按非 OBS 路由按需加载并在 mount 前初始化

const pinia = createPinia()
export const getPinia = () => pinia

installStaleChunkReload()

if (isTauri()) {
  setDesktopHostRegistryLoader(() => import('@/apps/client/rpc/internalActionRegistry'))
  setBiliReserveHostLoader(() => import('@/apps/client/api/bili-auth-http'))
}

function dismissBootSplash() {
  if (typeof document === 'undefined') return
  const splash = document.getElementById('vtsuru-boot-splash')
  if (!splash) return
  if (
    document.documentElement.classList.contains('transparent-shell') ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    splash.remove()
    return
  }
  requestAnimationFrame(() => {
    splash.classList.add('is-leaving')
    const cleanup = () => splash.remove()
    splash.addEventListener('transitionend', cleanup, { once: true })
    window.setTimeout(cleanup, 320)
  })
}

async function bootstrapApp() {
  try {
    await initPersistedStorage()
    await Promise.all([initializeAPISelection(), whenPersistedReady(cookie)])
  } catch (err) {
    console.warn('[boot] 初始化本地存储或节点选择失败，已降级继续挂载:', err)
  }

  const app = createApp(App)
  window.$mitt = emitter
  app.use(router).use(pinia).use(MotionRevealPlugin)

  app.mount('#app')
  dismissBootSplash()

  // 首屏挂载后异步拉取错误上报模块，避免广告拦截器或隐私插件拦截 telemetry chunk 阻断应用挂载
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/obs')) {
    void import('@/shared/services/sentry')
      .then(({ initSentry }) => initSentry(app))
      .catch((err) => {
        console.warn('[boot] 错误上报模块未加载，已跳过:', err)
      })
  }

  void import('@/app/bootstrap')
    .then((m) => m.InitVTsuru())
    .catch((err) => {
      console.error('[boot] 初始化后台服务失败:', err)
      isLoadingAccount.value = false
    })
  if (isTauri()) {
    void import('@/apps/client/data/initialize').then(async ({ checkUpdate }) => {
      if ((await getTauriWindowLabel()) === 'main') checkUpdate()
    })
  }
}

void bootstrapApp()
