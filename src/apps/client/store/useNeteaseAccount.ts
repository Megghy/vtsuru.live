import { invoke } from '@tauri-apps/api/core'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import type { CookieCloudConfig } from '@/apps/client/utils/cookieCloud'
import { getClientErrorMessage } from '@/apps/client/utils/clientError'
import { fetchNeteaseCookieFromCloud } from '@/apps/client/utils/cookieCloud'
import { isTauri } from '@/shared/config/api'
import { clientCapabilities, initClientVersion } from '@/shared/config/clientVersion'
import type { NeteaseAccountStatus } from '@/domains/music/localMusicBridge'
import { getDesktopNeteaseStatus, invalidateDesktopNeteaseStatusCache } from '@/domains/music/localMusicBridge'

export interface NeteaseQrCreateResult {
  unikey: string
  qrUrl: string
}

export interface NeteaseQrCheckResult {
  status: 'waiting' | 'scanned' | 'confirmed' | 'expired' | 'unknown'
  code: number
  message: string
  nickname?: string | null
  avatarUrl?: string | null
  account?: NeteaseAccountStatus | null
}

function createEmptyStatus(): NeteaseAccountStatus {
  return {
    loggedIn: false,
    isValid: false,
    userId: null,
    nickname: null,
    avatarUrl: null,
    vipType: 0,
    redVipLevel: 0,
    updatedAt: null,
    message: null,
  }
}

export const useNeteaseAccount = defineStore('client.neteaseAccount', () => {
  const status = ref<NeteaseAccountStatus>(createEmptyStatus())
  const isChecking = ref(false)
  const isSupported = ref(true)
  const initialized = ref(false)
  const lastError = ref<string | null>(null)

  const isLoggedIn = computed(() => status.value.loggedIn && status.value.isValid)
  const hasVip = computed(() => isLoggedIn.value && (status.value.vipType > 0 || status.value.redVipLevel > 0))

  async function detectSupport(): Promise<boolean> {
    if (!isTauri()) {
      isSupported.value = false
      return false
    }
    if (!clientCapabilities.value) {
      await initClientVersion().catch(() => {})
    }
    const features = clientCapabilities.value?.features ?? []
    if (features.includes('netease_local_music')) {
      isSupported.value = true
      return true
    }
    // 兼容本地 dev 模式下 capabilities 尚未同步的情况：交由实际命令判断
    return isSupported.value
  }

  async function refreshStatus(force = false): Promise<NeteaseAccountStatus> {
    if (isChecking.value && !force) return status.value
    isChecking.value = true
    lastError.value = null
    try {
      if (isTauri()) {
        await detectSupport()
        const next = await invoke<NeteaseAccountStatus>('netease_get_status', { refresh: force })
        isSupported.value = true
        status.value = next
        invalidateDesktopNeteaseStatusCache()
        initialized.value = true
        return next
      }

      // 浏览器端若已连接本地桌面桥接，也允许只读展示客户端登录态
      const bridged = await getDesktopNeteaseStatus(force)
      if (bridged) {
        status.value = bridged
        initialized.value = true
        return bridged
      }
      status.value = createEmptyStatus()
      initialized.value = true
      return status.value
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.toLowerCase().includes('not found') || msg.toLowerCase().includes('unknown command')) {
        isSupported.value = false
      }
      lastError.value = getClientErrorMessage(err, '检查网易云账号状态失败')
      return status.value
    } finally {
      isChecking.value = false
    }
  }

  async function createQrCode(): Promise<NeteaseQrCreateResult> {
    if (!isTauri()) {
      throw new Error('扫码登录仅支持在桌面客户端中进行')
    }
    return invoke<NeteaseQrCreateResult>('netease_qr_create')
  }

  async function checkQrCode(unikey: string): Promise<NeteaseQrCheckResult> {
    if (!isTauri()) {
      throw new Error('扫码登录仅支持在桌面客户端中进行')
    }
    const res = await invoke<NeteaseQrCheckResult>('netease_qr_check', { unikey })
    if (res.status === 'confirmed' && res.account) {
      status.value = res.account
      invalidateDesktopNeteaseStatusCache()
      initialized.value = true
    }
    return res
  }

  async function importCookie(cookie: string): Promise<NeteaseAccountStatus> {
    if (!isTauri()) {
      throw new Error('导入凭据仅支持在桌面客户端中进行')
    }
    const next = await invoke<NeteaseAccountStatus>('netease_import_cookie', { cookie })
    status.value = next
    invalidateDesktopNeteaseStatusCache()
    initialized.value = true
    return next
  }

  async function importFromCookieCloud(config: CookieCloudConfig): Promise<NeteaseAccountStatus> {
    const cookie = await fetchNeteaseCookieFromCloud(config)
    return importCookie(cookie)
  }

  async function logout(): Promise<void> {
    if (!isTauri()) {
      throw new Error('退出登录仅支持在桌面客户端中进行')
    }
    await invoke('netease_logout')
    status.value = createEmptyStatus()
    invalidateDesktopNeteaseStatusCache()
  }

  return {
    status,
    isChecking,
    isSupported,
    initialized,
    lastError,
    isLoggedIn,
    hasVip,
    refreshStatus,
    createQrCode,
    checkQrCode,
    importCookie,
    importFromCookieCloud,
    logout,
  }
})
