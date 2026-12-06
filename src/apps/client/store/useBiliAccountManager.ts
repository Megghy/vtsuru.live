import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { isTauri } from '@/shared/config'
import { usePersistedStorage, whenPersistedReady } from '@/shared/storage/persist'

import type { BiliUserProfile } from '../data/models'
import { QueryBiliAPI } from '../data/utils'
import { refreshBiliCookieAsync } from '../data/cookieRefresh'
import type { CookieCloudConfig } from '../utils/cookieCloud'
import { DEFAULT_COOKIE_CLOUD_HOST, fetchBiliCookieFromCloud, normalizeBiliCookie } from '../utils/cookieCloud'
import { safeTauriLog } from '../utils/tauriRuntime'
import { useTauriStore } from './useTauriStore'

const { debug, error, info } = safeTauriLog

// --- 类型定义 ---

export interface BiliAccountItem {
  id: string // 唯一标识，通常为字符串 UID: `${mid}`
  mid: number // B 站 UID
  name: string // 昵称
  face: string // 头像 URL
  cookie: string // 完整 Cookie 字符串
  refreshToken?: string
  isValid: boolean // Cookie 是否有效
  alias?: string // 用户自定义备注（如 "房管机器人", "主播大号"）
  lastCheckedAt: number // 上次检查时间戳
  addedAt: number // 添加时间戳
}

export interface AccountRoutingConfig {
  mainAccountId: string // 用于直播管理/房管的主账号 ID
  danmakuAccountId: string // 用于自动操作发弹幕/私信的账号 ID ('main' 表示跟随主账号，或指定具体 accountId)
  fallbackToMain: boolean // 当指定的发弹幕账号失效时，是否自动回退到主账号
}

// 持久化存储 Key
export const BILI_ACCOUNTS_POOL_KEY = 'user.bilibili.accounts_pool'
export const BILI_ACCOUNT_ROUTING_KEY = 'user.bilibili.account_routing'
export const BILI_MULTI_COOKIE_CLOUD_KEY = 'user.bilibili.multi_cookie_cloud'

export function extractBiliCsrf(rawCookie?: string | null): string | null {
  const cookie = normalizeBiliCookie(rawCookie)
  if (!cookie) return null
  const match = cookie.match(/(?:^|;\s*)bili_jct=([^;]+)/)
  return match ? match[1] : null
}

export function resolveDanmakuCredentialIssue(params: {
  danmakuAccount?: Pick<BiliAccountItem, 'cookie' | 'isValid'>
  routing: Pick<AccountRoutingConfig, 'danmakuAccountId' | 'fallbackToMain'>
  fallbackCookie?: string | null
  fallbackCookieValid?: boolean
}): string | null {
  const { danmakuAccount, routing, fallbackCookie, fallbackCookieValid } = params
  if (danmakuAccount) {
    if (!danmakuAccount.isValid) {
      if (routing.danmakuAccountId !== 'main' && !routing.fallbackToMain) {
        return '指定发弹幕账号 Cookie 已失效，请重新登录或在账号池开启回退主账号'
      }
      return 'Cookie 未就绪或无效'
    }
    const cookie = normalizeBiliCookie(danmakuAccount.cookie)
    if (!cookie) return 'Cookie 未就绪或无效'
    if (!extractBiliCsrf(cookie)) return 'B 站 Cookie 缺少 bili_jct (CSRF)，请重新扫码登录'
    return null
  }
  const cookie = normalizeBiliCookie(fallbackCookie)
  if (!cookie || !fallbackCookieValid) return 'Cookie 未就绪或无效'
  if (!extractBiliCsrf(cookie)) return 'B 站 Cookie 缺少 bili_jct (CSRF)，请重新扫码登录'
  return null
}

const REGULAR_CHECK_INTERVAL = 60 * 1000 // 每分钟轮询一次各账号有效性

export const useBiliAccountManager = defineStore('biliAccountManager', () => {
  // 1. 持久化存储
  const accountsStore = usePersistedStorage<BiliAccountItem[]>(BILI_ACCOUNTS_POOL_KEY, [])
  const routingStore = usePersistedStorage<AccountRoutingConfig>(BILI_ACCOUNT_ROUTING_KEY, {
    mainAccountId: '',
    danmakuAccountId: 'main',
    fallbackToMain: true,
  })
  const cookieCloudStore = useTauriStore().getTarget<CookieCloudConfig>(BILI_MULTI_COOKIE_CLOUD_KEY, {
    host: DEFAULT_COOKIE_CLOUD_HOST,
    key: '',
    password: '',
  })

  // 2. 状态
  const accounts = ref<BiliAccountItem[]>([])
  const routing = ref<AccountRoutingConfig>({
    mainAccountId: '',
    danmakuAccountId: 'main',
    fallbackToMain: true,
  })

  let _isInitialized = false
  let _checkIntervalId: ReturnType<typeof setInterval> | null = null

  // 3. 计算属性

  // 主账号（直播管理/房管）
  const mainAccount = computed<BiliAccountItem | undefined>(() => {
    if (!routing.value.mainAccountId && accounts.value.length > 0) {
      return accounts.value[0]
    }
    return accounts.value.find((acc) => acc.id === routing.value.mainAccountId) || accounts.value[0]
  })

  // 自动发弹幕专用账号
  const danmakuAccount = computed<BiliAccountItem | undefined>(() => {
    if (routing.value.danmakuAccountId === 'main' || !routing.value.danmakuAccountId) {
      return mainAccount.value
    }
    const target = accounts.value.find((acc) => acc.id === routing.value.danmakuAccountId)
    if (target && target.isValid) {
      return target
    }
    // 若指定小号失效且允许回退，则回退主账号
    if (routing.value.fallbackToMain) {
      return mainAccount.value
    }
    return target || mainAccount.value
  })

  // 当前实际用于发弹幕的有效凭证
  const activeDanmakuCookie = computed(() => normalizeBiliCookie(danmakuAccount.value?.cookie))
  const activeDanmakuUid = computed(() => danmakuAccount.value?.mid || 0)
  const activeDanmakuCsrf = computed(() => extractBiliCsrf(activeDanmakuCookie.value))

  // 4. 工具方法与 API 校验

  const checkCookieValidity = async (
    rawCookie: string,
  ): Promise<{ valid: boolean | null; data?: BiliUserProfile }> => {
    const cookie = normalizeBiliCookie(rawCookie)
    if (!cookie) return { valid: false }
    try {
      const resp = await QueryBiliAPI('https://api.bilibili.com/x/space/myinfo', 'GET', cookie)
      const json = await resp.json()
      if (json.code === 0 && json.data) {
        return { valid: true, data: json.data }
      }
      // 明确未登录(-101)或凭证异常(-111)判定为失效
      if (json.code === -101 || json.code === -111) {
        return { valid: false }
      }
      // 其他业务/风控码(如 -412)或服务端故障视为临时不可用，返回 null 保持现状
      debug(`[AccountManager] 检查 Cookie 接口返回非登录错误: code=${json.code}, msg=${json.message || json.msg}`)
      return { valid: null }
    } catch (err) {
      error(`[AccountManager] 检查 Cookie 网络请求失败: ${String(err)}`)
      // 网络故障返回 null，防止网络波动把正常账号误判为失效
      return { valid: null }
    }
  }

  // 5. 账号管理操作

  /**
   * 添加或更新账号
   */
  const addOrUpdateAccount = async (
    rawCookie: string,
    refreshToken?: string,
    alias?: string,
  ): Promise<BiliAccountItem> => {
    const cookie = normalizeBiliCookie(rawCookie)
    info('[AccountManager] 正在验证并添加新账号...')
    const { valid, data } = await checkCookieValidity(cookie)
    if (valid !== true || !data) {
      throw new Error('该 Cookie 无法通过 B 站 API 验证')
    }

    const accountId = `${data.mid}`
    const existingIndex = accounts.value.findIndex((acc) => acc.id === accountId)

    const accountItem: BiliAccountItem = {
      id: accountId,
      mid: data.mid,
      name: data.name,
      face: data.face,
      cookie,
      refreshToken: refreshToken || (existingIndex >= 0 ? accounts.value[existingIndex].refreshToken : undefined),
      isValid: true,
      alias: alias || (existingIndex >= 0 ? accounts.value[existingIndex].alias : undefined),
      lastCheckedAt: Date.now(),
      addedAt: existingIndex >= 0 ? accounts.value[existingIndex].addedAt : Date.now(),
    }

    if (existingIndex >= 0) {
      accounts.value[existingIndex] = accountItem
    } else {
      accounts.value.push(accountItem)
      // 如果是第一个添加的账号，自动设为主账号
      if (accounts.value.length === 1) {
        routing.value.mainAccountId = accountId
      }
    }

    await saveState()
    info(`[AccountManager] 账号 [${data.name}] (${accountId}) 保存成功`)
    return accountItem
  }

  /**
   * 删除账号
   */
  const removeAccount = async (id: string): Promise<void> => {
    accounts.value = accounts.value.filter((acc) => acc.id !== id)
    if (routing.value.mainAccountId === id) {
      routing.value.mainAccountId = accounts.value[0]?.id || ''
    }
    if (routing.value.danmakuAccountId === id) {
      routing.value.danmakuAccountId = 'main'
    }
    await saveState()
    info(`[AccountManager] 账号 ${id} 已移除`)
  }

  /**
   * 修改备注别名
   */
  const updateAccountAlias = async (id: string, alias: string): Promise<void> => {
    const acc = accounts.value.find((a) => a.id === id)
    if (acc) {
      acc.alias = alias
      await saveState()
    }
  }

  /**
   * 设置主账号（主管直播）
   */
  const setMainAccount = async (id: string): Promise<void> => {
    if (accounts.value.some((a) => a.id === id)) {
      routing.value.mainAccountId = id
      await saveState()
      info(`[AccountManager] 已将主账号切换为: ${id}`)
    }
  }

  /**
   * 设置自动发弹幕账号（'main' 或指定具体 accountId）
   */
  const setDanmakuAccount = async (id: string): Promise<void> => {
    if (id === 'main' || accounts.value.some((a) => a.id === id)) {
      routing.value.danmakuAccountId = id
      await saveState()
      info(`[AccountManager] 已将发弹幕账号切换为: ${id}`)
    }
  }

  /**
   * 设置回退策略
   */
  const setFallbackToMain = async (fallback: boolean): Promise<void> => {
    routing.value.fallbackToMain = fallback
    await saveState()
  }

  /**
   * 检查单个账号有效性
   */
  const checkAccount = async (id: string): Promise<boolean> => {
    const acc = accounts.value.find((a) => a.id === id)
    if (!acc) return false
    const { valid, data } = await checkCookieValidity(acc.cookie)
    if (valid !== null) {
      acc.isValid = valid
    }
    acc.lastCheckedAt = Date.now()
    if (valid && data) {
      acc.name = data.name
      acc.face = data.face
    }
    await saveState()
    return acc.isValid
  }

  /**
   * 按需静默刷新账号凭证 (换票续期)
   */
  const refreshAccountIfNeeded = async (id: string, force = false): Promise<boolean> => {
    const acc = accounts.value.find((a) => a.id === id)
    if (!acc || !acc.refreshToken) return false

    try {
      const res = await refreshBiliCookieAsync(acc.cookie, acc.refreshToken, force)
      if (res.success && res.refreshed && res.newCookie && res.newRefreshToken) {
        acc.cookie = normalizeBiliCookie(res.newCookie)
        acc.refreshToken = res.newRefreshToken
        acc.isValid = true
        acc.lastCheckedAt = Date.now()
        await saveState()
        info(`[AccountManager] 账号 [${acc.name}] (${acc.id}) 自动续期成功！`)
        return true
      }
    } catch (err) {
      error(`[AccountManager] 账号 [${acc.name}] 自动续期失败: ${String(err)}`)
    }
    return false
  }

  /**
   * 检查所有账号有效性
   */
  const checkAllAccounts = async (): Promise<void> => {
    debug('[AccountManager] 批量检查账号有效性与自动续期...')
    for (const acc of accounts.value) {
      // 拥有 refreshToken 的账号优先尝试自动续期
      if (acc.refreshToken) {
        await refreshAccountIfNeeded(acc.id)
      }

      const { valid, data } = await checkCookieValidity(acc.cookie)
      if (valid !== null) {
        acc.isValid = valid
      }
      acc.lastCheckedAt = Date.now()
      if (valid && data) {
        acc.name = data.name
        acc.face = data.face
      }
    }
    await saveState()
  }

  /**
   * 保存持久化状态
   */
  const saveState = async (): Promise<void> => {
    await whenPersistedReady(accountsStore)
    await whenPersistedReady(routingStore)
    accountsStore.value = [...accounts.value]
    routingStore.value = { ...routing.value }
  }

  // 6. CookieCloud 批量导入支持

  const importFromCookieCloud = async (config?: CookieCloudConfig): Promise<BiliAccountItem[]> => {
    const cloudConfig = config ?? (await cookieCloudStore.get())
    if (!cloudConfig?.key || !cloudConfig?.password) {
      throw new Error('CookieCloud 配置不完整')
    }

    const cookieString = await fetchBiliCookieFromCloud(cloudConfig)
    const item = await addOrUpdateAccount(cookieString)
    await cookieCloudStore.set(cloudConfig)
    return [item]
  }

  // 7. 初始化与定时检查

  const init = async (): Promise<void> => {
    if (_isInitialized) return
    _isInitialized = true
    info('[AccountManager] 初始化开始...')

    // 严禁在存储就绪前读取默认空值，必须等待持久化加载完毕以防覆盖清空已有账号
    await Promise.all([whenPersistedReady(accountsStore), whenPersistedReady(routingStore)])

    // 从存储加载账号列表与路由规则，顺带归一化历史残留尾分号的 Cookie
    accounts.value = (accountsStore.value || []).map((acc) => ({
      ...acc,
      cookie: normalizeBiliCookie(acc.cookie),
    }))
    routing.value = {
      mainAccountId: routingStore.value?.mainAccountId || '',
      danmakuAccountId: routingStore.value?.danmakuAccountId || 'main',
      fallbackToMain: routingStore.value?.fallbackToMain ?? true,
    }

    // 容错校正
    if (accounts.value.length > 0 && !routing.value.mainAccountId) {
      routing.value.mainAccountId = accounts.value[0].id
    }

    // 首次启动及定时轮询仅在 Tauri 桌面环境中自动触发 B 站接口检查
    if (isTauri()) {
      void checkAllAccounts()

      if (_checkIntervalId) clearInterval(_checkIntervalId)
      _checkIntervalId = setInterval(checkAllAccounts, REGULAR_CHECK_INTERVAL)
    }

    info(`[AccountManager] 初始化完成，已加载 ${accounts.value.length} 个账号`)
  }

  return {
    accounts: computed(() => accounts.value),
    routing: computed(() => routing.value),
    mainAccount,
    danmakuAccount,
    activeDanmakuCookie,
    activeDanmakuUid,
    activeDanmakuCsrf,

    init,
    addOrUpdateAccount,
    removeAccount,
    updateAccountAlias,
    setMainAccount,
    setDanmakuAccount,
    setFallbackToMain,
    checkAccount,
    checkAllAccounts,
    refreshAccountIfNeeded,
    importFromCookieCloud,
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useBiliAccountManager, import.meta.hot))
}
