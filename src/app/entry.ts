import { isTauri } from '@/shared/platform'
import { installStaleChunkReload, isStaleChunkMessage, reloadOnStaleChunk } from '@/shared/services/staleChunkReload'

// 在拉取主入口 chunk 前注册旧版本分片自愈，避免发版窗口或缓存 HTML 导致静态/动态 chunk 失败后永久停留在启动页。
installStaleChunkReload()

// 仅在 Tauri 桌面环境中按需加载本地保活，避免将 @tauri-apps/api 打入 Web 首屏入口。
if (isTauri()) {
  void import('@/apps/client/services/heartbeat').then((m) => m.startHeartbeat())
}

const BOOT_SLOW_HINT_MS = 12_000
const BACKUP_SITE_ORIGIN = 'https://vtsuru.suki.club'

function getBackupSiteUrl(): string | null {
  if (typeof window === 'undefined' || isTauri()) return null
  const host = window.location.hostname.toLowerCase()
  if (host === 'vtsuru.live' || host.endsWith('.vtsuru.live')) {
    return `${BACKUP_SITE_ORIGIN}${window.location.pathname}${window.location.search}${window.location.hash}`
  }
  return null
}

function createSplashActionRow(showBackupLink: boolean) {
  const row = document.createElement('div')
  row.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:4px;'

  const reloadBtn = document.createElement('button')
  reloadBtn.type = 'button'
  reloadBtn.textContent = '刷新页面'
  reloadBtn.style.cssText =
    'padding:7px 16px;border-radius:8px;border:1px solid rgba(35,173,229,0.45);background:#23ade5;color:#fff;font-size:13px;font-weight:500;cursor:pointer;'
  reloadBtn.addEventListener('click', () => window.location.reload())
  row.append(reloadBtn)

  const backupUrl = showBackupLink ? getBackupSiteUrl() : null
  if (backupUrl) {
    const link = document.createElement('a')
    link.href = backupUrl
    link.textContent = '切换国内线路'
    link.style.cssText =
      'padding:7px 14px;border-radius:8px;border:1px solid rgba(128,128,128,0.3);color:inherit;text-decoration:none;font-size:13px;font-weight:500;'
    row.append(link)
  }
  return row
}

function showSlowHintOnSplash() {
  if (typeof document === 'undefined') return
  const splash = document.getElementById('vtsuru-boot-splash')
  if (!splash || splash.classList.contains('is-leaving') || splash.dataset.bootState) return

  splash.dataset.bootState = 'slow'
  splash.style.pointerEvents = 'auto'

  const hint = document.createElement('div')
  hint.textContent = '当前网络加载较慢，可刷新重试'
  hint.style.cssText = 'font-size:12px;opacity:0.68;margin-top:4px;text-align:center;'

  splash.append(hint, createSplashActionRow(true))
}

function showBootFailureOnSplash(err: unknown) {
  console.error('[boot] 主入口加载失败:', err)
  if (typeof document === 'undefined') return
  const splash = document.getElementById('vtsuru-boot-splash')
  if (!splash) return

  splash.dataset.bootState = 'error'
  splash.style.pointerEvents = 'auto'
  splash.innerHTML = ''

  const title = document.createElement('div')
  title.textContent = '页面资源加载失败'
  title.style.cssText = 'font-size:15px;font-weight:600;letter-spacing:0.02em;'

  const desc = document.createElement('div')
  desc.textContent = '网络连接异常或站点刚发布新版本，请刷新页面重试。'
  desc.style.cssText = 'font-size:12px;opacity:0.68;max-width:300px;text-align:center;line-height:1.5;'

  splash.append(title, desc, createSplashActionRow(true))
}

const slowHintTimer =
  typeof window !== 'undefined' && !document.documentElement.classList.contains('transparent-shell')
    ? window.setTimeout(showSlowHintOnSplash, BOOT_SLOW_HINT_MS)
    : null

void import('./main')
  .then(() => {
    if (slowHintTimer !== null) window.clearTimeout(slowHintTimer)
  })
  .catch((err) => {
    if (slowHintTimer !== null) window.clearTimeout(slowHintTimer)
    const msg = err instanceof Error ? err.message : String(err ?? '')
    if (isStaleChunkMessage(msg) && reloadOnStaleChunk()) {
      return
    }
    showBootFailureOnSplash(err)
  })
