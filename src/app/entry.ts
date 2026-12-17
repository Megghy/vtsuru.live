import { isTauri } from '@/shared/platform'
import { installStaleChunkReload, isStaleChunkMessage, reloadOnStaleChunk } from '@/shared/services/staleChunkReload'

// 在拉取主入口 chunk 前注册旧版本分片自愈，避免发版窗口或缓存 HTML 导致静态/动态 chunk 失败后永久停留在启动页。
installStaleChunkReload()

// 仅在 Tauri 桌面环境中按需加载本地保活，避免将 @tauri-apps/api 打入 Web 首屏入口。
if (isTauri()) {
  void import('@/apps/client/services/heartbeat').then((m) => m.startHeartbeat())
}

function showBootFailureOnSplash(err: unknown) {
  console.error('[boot] 主入口加载失败:', err)
  if (typeof document === 'undefined') return
  const splash = document.getElementById('vtsuru-boot-splash')
  if (!splash) return

  splash.style.pointerEvents = 'auto'
  splash.innerHTML = ''

  const title = document.createElement('div')
  title.textContent = '页面资源加载失败'
  title.style.cssText = 'font-size:15px;font-weight:600;letter-spacing:0.02em;'

  const desc = document.createElement('div')
  desc.textContent = '网络连接异常或站点刚发布新版本，请刷新页面重试。'
  desc.style.cssText = 'font-size:12px;opacity:0.68;max-width:300px;text-align:center;line-height:1.5;'

  const btn = document.createElement('button')
  btn.type = 'button'
  btn.textContent = '刷新页面'
  btn.style.cssText =
    'margin-top:4px;padding:7px 16px;border-radius:8px;border:1px solid rgba(35,173,229,0.45);background:#23ade5;color:#fff;font-size:13px;font-weight:500;cursor:pointer;'
  btn.addEventListener('click', () => window.location.reload())

  splash.append(title, desc, btn)
}

void import('./main').catch((err) => {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  if (isStaleChunkMessage(msg) && reloadOnStaleChunk()) {
    return
  }
  showBootFailureOnSplash(err)
})
