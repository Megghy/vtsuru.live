import '@/shared/polyfills'
import '@unocss/reset/tailwind.css'
import 'virtual:uno.css'
import 'vue-sonner/style.css'
import { createPinia } from 'pinia'
import { createApp } from 'vue'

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
  // 与存储/API 初始化并行拉取 Sentry，既避免进入 /obs 包体又保证在 app.mount() 前完成初始化
  const sentryModulePromise =
    typeof window !== 'undefined' && !window.location.pathname.startsWith('/obs')
      ? import('@/shared/services/sentry')
      : null

  await initPersistedStorage()
  await Promise.all([initializeAPISelection(), whenPersistedReady(cookie)])

  const app = createApp(App)
  window.$mitt = emitter
  app.use(router).use(pinia).use(MotionRevealPlugin)

  if (sentryModulePromise) {
    const { initSentry } = await sentryModulePromise
    initSentry(app)
  }

  app.mount('#app')
  dismissBootSplash()

  void import('@/app/bootstrap').then((m) => m.InitVTsuru())
  if (isTauri()) {
    void import('@/apps/client/data/initialize').then(async ({ checkUpdate }) => {
      if ((await getTauriWindowLabel()) === 'main') checkUpdate()
    })
  }
}

void bootstrapApp()
