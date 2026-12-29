import { isSameDay } from 'date-fns'
import { computed, ref, toRaw } from 'vue'

import { formatUserError, getUserErrorMessage } from '@/shared/utils/userError'

import {
  postApiAccountBiliAuthComplete,
  postApiAccountBiliAuthPrepare,
  postApiAccountBlackListAddBili,
  postApiAccountBlackListDelete,
  postApiAccountBlackListDeleteBili,
  postApiAccountLogin,
  postApiAccountRefreshToken,
  postApiAccountRegister,
  postApiAccountSelf,
  postApiAccountSettingsFanProfile,
  postApiAccountSettingsIndex,
  postApiAccountSettingsMusicRequest,
  postApiAccountSettingsPoint,
  postApiAccountSettingsQuestionBox,
  postApiAccountSettingsQuestionDisplay,
  postApiAccountSettingsQueue,
  postApiAccountSettingsSendEmail,
  postApiAccountSettingsSongRequest,
  postApiAccountSettingsTemplates,
  postApiAccountUpdateEnableFunctions,
} from '@/api/generated/account/account'
import {
  getApiUserConfigGet,
  getApiUserConfigGetHash,
  getApiUserConfigGetUser,
  postApiUserConfigSet,
} from '@/api/generated/config/config'
import type {
  FunctionTypes,
  ResponseResult,
  SettingFanProfile,
  SettingIndex,
  SettingMusicRequest,
  SettingPoint,
  SettingQuestionBox,
  SettingQuestionDisplay,
  SettingQueue,
  SettingSendEmail,
  SettingSongRequest,
  UserSetting,
} from '@/api/generated/model'
import type { PrepareAccountBiliAuthResponse } from '@/api/generated/model/prepareAccountBiliAuthResponse'
import type { ResponseAccountInfo } from '@/api/generated/model/responseAccountInfo'
import type { TempResponseAloginModel } from '@/api/generated/model/tempResponseAloginModel'
import { getApiBaseUrl } from '@/shared/config'
import { identifyAnalyticsUser, resetAnalyticsUser } from '@/shared/services/analytics'
import { persistedFlush, persistedRemoveItem, whenPersistedReady } from '@/shared/storage/persist'
import { MANAGE_WORKSPACE_STATE_STORAGE_KEY } from '@/shared/storage/persistKeys'
import { message } from '@/shared/utils'

import {
  type AuthCookie,
  broadcastAuthSync,
  clearDemoSessionToken,
  cookie,
  demoSessionToken,
  onAuthSync,
  setDemoSessionToken,
} from './auth'
import { DemoReadOnlyError, isDemoReadOnlyResponse, QueryPostAPI } from './query'

// 手动登出后本次标签页会话内不再 dev 自动登录；关闭标签页后恢复。生产构建不会读写该键。
const DEV_AUTO_LOGIN_SUPPRESSED_KEY = 'vtsuru.devAutoLoginSuppressed'

export function isDevAutoLoginSuppressed() {
  return import.meta.env.DEV && sessionStorage.getItem(DEV_AUTO_LOGIN_SUPPRESSED_KEY) === '1'
}

function suppressDevAutoLogin() {
  if (import.meta.env.DEV) sessionStorage.setItem(DEV_AUTO_LOGIN_SUPPRESSED_KEY, '1')
}

export async function logoutAccount(options?: { redirectTo?: string } | Event) {
  if (isDemoAccount.value && !cookie.value?.cookie) {
    exitDemoMode({
      redirectTo:
        options && typeof options === 'object' && 'redirectTo' in options && typeof options.redirectTo === 'string'
          ? options.redirectTo
          : undefined,
    })
    return
  }
  authSessionEpoch += 1
  inFlightGetSelf.clear()
  inFlightRefreshCookie.clear()
  suppressDevAutoLogin()
  stopUpdateAccountLoop()
  resetAnalyticsUser()
  clearDemoSessionToken()
  cookie.value = undefined
  ACCOUNT.value = {} as ResponseAccountInfo
  broadcastAuthSync({ type: 'logout' })
  await Promise.all([
    persistedRemoveItem('Cookie'),
    persistedRemoveItem(MANAGE_WORKSPACE_STATE_STORAGE_KEY),
  ])
  await persistedFlush()
  const redirectTo =
    options && typeof options === 'object' && 'redirectTo' in options && typeof options.redirectTo === 'string'
      ? options.redirectTo
      : undefined
  if (redirectTo) {
    try {
      const target = new URL(redirectTo, window.location.origin)
      if (target.origin === window.location.origin && !redirectTo.startsWith('//') && !redirectTo.startsWith('/\\')) {
        window.location.assign(`${target.pathname}${target.search}${target.hash}`)
        return
      }
    } catch {
      // 忽略无效跳转路径，回退当前页刷新
    }
  }
  window.location.reload()
}

export const ACCOUNT = ref<ResponseAccountInfo>({} as ResponseAccountInfo)
export const isLoadingAccount = ref(true)
export const isDemoAccount = computed<boolean>(() => {
  const account = ACCOUNT.value as ResponseAccountInfo & { isDemo?: boolean }
  return Boolean(account?.isDemo) || (Boolean(demoSessionToken.value) && !cookie.value?.cookie && account?.id > 0)
})
export const isLoggedIn = computed<boolean>(() => {
  return ACCOUNT.value.id > 0 && !isDemoAccount.value
})

let authSessionEpoch = 0
const inFlightGetSelf = new Map<string, Promise<ResponseAccountInfo | undefined>>()
const inFlightRefreshCookie = new Map<string, Promise<void>>()
let isHandlingUnauthorized = false

export async function GetSelfAccount(
  token?: string,
  options?: { persistCookie?: boolean },
): Promise<ResponseAccountInfo | undefined> {
  const persistCookie = options?.persistCookie ?? true
  const flightKey = `${token ?? '__cookie__'}|${persistCookie ? '1' : '0'}`
  const existing = inFlightGetSelf.get(flightKey)
  if (existing) return existing

  // 显式传入新 token 登录时推进会话代次，使先发后至的旧登录/刷新请求失效，确保最后一次登录意图生效
  if (token) {
    authSessionEpoch += 1
    inFlightGetSelf.clear()
    inFlightRefreshCookie.clear()
  }
  const requestEpoch = authSessionEpoch
  const task = (async () => {
    try {
      if (!token && !cookie.value?.cookie) {
        await whenPersistedReady(cookie)
        if (requestEpoch !== authSessionEpoch) return undefined
      }
      const isUsingDemoToken = Boolean(!token && !cookie.value?.cookie && demoSessionToken.value)
      const effectiveToken = token ?? (isUsingDemoToken ? (demoSessionToken.value ?? undefined) : undefined)
      if (cookie.value?.cookie || effectiveToken) {
        const result = await Self(effectiveToken)
        if (requestEpoch !== authSessionEpoch) return undefined
        if (result.code == 200) {
          const resultIsDemo =
            Boolean((result.data as ResponseAccountInfo & { isDemo?: boolean })?.isDemo) || isUsingDemoToken
          if (resultIsDemo) {
            ACCOUNT.value = result.data
            isLoadingAccount.value = false
            stopUpdateAccountLoop()
            return result.data
          }
          if (!cookie.value?.cookie) {
            await whenPersistedReady(cookie)
            if (requestEpoch !== authSessionEpoch) return undefined
          }
          const needsTokenPersist = Boolean(persistCookie && token && (!cookie.value?.cookie || cookie.value.cookie !== token))
          const needsDailyRefresh = Boolean(
            persistCookie &&
              cookie.value?.cookie &&
              !cookie.value.staticToken &&
              !isSameDay(new Date(), cookie.value.refreshDate ?? 0),
          )
          // 显式 token 登录时先确保凭据写入 cookie，再原子发布 ACCOUNT 与结束加载态，避免工作台携带空/旧凭据发请求
          if (needsTokenPersist) {
            await refreshCookie(token)
            if (requestEpoch !== authSessionEpoch) return undefined
          }
          ACCOUNT.value = result.data
          isLoadingAccount.value = false
          if (!needsTokenPersist && needsDailyRefresh) {
            void refreshCookie()
          }
          return result.data
        } else if (result.code == 401) {
          if (isUsingDemoToken) {
            clearDemoSessionToken()
            ACCOUNT.value = {} as ResponseAccountInfo
            isLoadingAccount.value = false
            return undefined
          }
          if (persistCookie || !token) {
            await persistedRemoveItem('JWT_Token')
          }
          if (requestEpoch !== authSessionEpoch) return undefined
          if (!token && !isHandlingUnauthorized) {
            authSessionEpoch += 1
            inFlightRefreshCookie.clear()
            isHandlingUnauthorized = true
            stopUpdateAccountLoop()
            cookie.value = undefined
            ACCOUNT.value = {} as ResponseAccountInfo
            broadcastAuthSync({ type: 'logout' })
            console.warn('[vtsuru] Cookie 已失效, 需要重新登陆')
            message.error('登录状态已失效，请重新登录')
            setTimeout(() => {
              location.reload()
            }, 1500)
          }
        } else {
          console.warn(`[vtsuru] ${result.message}`)
          message.error(getUserErrorMessage(result.message, '获取账号信息失败'))
        }
      }
      return undefined
    } catch (err) {
      console.warn('[vtsuru] 获取账户信息失败:', err)
      return undefined
    } finally {
      if (requestEpoch === authSessionEpoch) {
        isLoadingAccount.value = false
      }
    }
  })().finally(() => {
    if (inFlightGetSelf.get(flightKey) === task) {
      inFlightGetSelf.delete(flightKey)
    }
  })

  inFlightGetSelf.set(flightKey, task)
  return task
}

let accountLoopTimer: ReturnType<typeof setInterval> | undefined

export function stopUpdateAccountLoop() {
  if (accountLoopTimer === undefined) return
  clearInterval(accountLoopTimer)
  accountLoopTimer = undefined
}

import.meta.hot?.dispose(stopUpdateAccountLoop)

export function UpdateAccountLoop() {
  if (accountLoopTimer !== undefined) return
  accountLoopTimer = setInterval(() => {
    const urlParams = new URLSearchParams(window.location.search)
    if (urlParams.get('as') || isDemoAccount.value) {
      return
    }
    if (ACCOUNT.value && (typeof window === 'undefined' || window.location.pathname !== '/question-display')) {
      void GetSelfAccount().catch((err) => {
        console.warn('[vtsuru] 定时刷新账户信息失败:', err)
      })
    }
  }, 60 * 1000)
}

function refreshCookie(token?: string) {
  const sourceCookie = token ?? cookie.value?.cookie
  const flightKey = sourceCookie ?? '__cookie__'
  const existing = inFlightRefreshCookie.get(flightKey)
  if (existing) return existing

  const requestEpoch = authSessionEpoch
  const isCurrentSession = () =>
    requestEpoch === authSessionEpoch && (Boolean(token) || cookie.value?.cookie === sourceCookie)

  const persistFallback = (rawToken: string, isStatic: boolean) => {
    const nextCookie: AuthCookie = {
      cookie: rawToken,
      refreshDate: isStatic ? Date.now() : 0,
      ...(isStatic ? { staticToken: true } : {}),
    }
    cookie.value = nextCookie
    broadcastAuthSync({ type: 'cookie-updated', cookie: nextCookie })
  }

  const task = postApiAccountRefreshToken(
    token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  )
    .then((data) => {
      if (!isCurrentSession()) return
      if (data.code == 200 && data.data) {
        const nextCookie: AuthCookie = {
          cookie: data.data,
          refreshDate: Date.now(),
        }
        cookie.value = nextCookie
        broadcastAuthSync({ type: 'cookie-updated', cookie: nextCookie })
        console.log('[vtsuru] 已刷新Cookie')
        return
      }
      // 后端安全加固禁止静态 Token 调用 refresh-token 换发 JWT（403）；回退保留已验通的静态凭据供常规接口鉴权
      if (data.code == 403) {
        if (sourceCookie) {
          persistFallback(sourceCookie, true)
        }
        return
      }
      if (token && cookie.value?.cookie !== token) {
        persistFallback(token, false)
      }
    })
    .catch((err) => {
      console.warn('[vtsuru] 刷新Cookie失败', err)
      if (isCurrentSession() && token && cookie.value?.cookie !== token) {
        persistFallback(token, false)
      }
    })
    .finally(() => {
      if (inFlightRefreshCookie.get(flightKey) === task) {
        inFlightRefreshCookie.delete(flightKey)
      }
    })
  inFlightRefreshCookie.set(flightKey, task)
  return task
}

const stopAuthSync = onAuthSync((event) => {
  if (event.type === 'logout') {
    // 当前标签页若正在独立演示会话中，忽略其他标签页的正式账号登出广播
    if (demoSessionToken.value && !cookie.value?.cookie) {
      return
    }
    authSessionEpoch += 1
    inFlightGetSelf.clear()
    inFlightRefreshCookie.clear()
    stopUpdateAccountLoop()
    cookie.value = undefined
    ACCOUNT.value = {} as ResponseAccountInfo
    return
  }
  if (event.type === 'cookie-updated' && event.cookie?.cookie) {
    isHandlingUnauthorized = false
    const hadDemoSession = Boolean(demoSessionToken.value) || isDemoAccount.value
    clearDemoSessionToken()
    const changed = hadDemoSession || cookie.value?.cookie !== event.cookie.cookie
    if (changed) {
      authSessionEpoch += 1
      inFlightGetSelf.clear()
      inFlightRefreshCookie.clear()
      if (hadDemoSession) {
        stopUpdateAccountLoop()
        ACCOUNT.value = {} as ResponseAccountInfo
        isLoadingAccount.value = true
      }
    }
    cookie.value = {
      cookie: event.cookie.cookie,
      refreshDate: event.cookie.refreshDate,
      ...(event.cookie.staticToken ? { staticToken: true } : {}),
    }
    if (changed || !ACCOUNT.value?.id) {
      void GetSelfAccount()
    }
  }
})
import.meta.hot?.dispose(stopAuthSync)

export interface SettingPublicStats {
  enableLiveSummary: boolean
  enableIncomeStats: boolean
  enableGuardList: boolean
  enableDanmakuRanking: boolean
  enableMedalRanking: boolean
  enableSongRequestRanking: boolean
  enableGiftCatalog: boolean
}

export const DEFAULT_PUBLIC_STATS_SETTING: SettingPublicStats = {
  enableLiveSummary: false,
  enableIncomeStats: false,
  enableGuardList: false,
  enableDanmakuRanking: false,
  enableMedalRanking: false,
  enableSongRequestRanking: false,
  enableGiftCatalog: true,
}

export interface AccountSettingSectionMap {
  SendEmail: SettingSendEmail
  QuestionBox: SettingQuestionBox
  QuestionDisplay: SettingQuestionDisplay
  SongRequest: SettingSongRequest
  Queue: SettingQueue
  MusicRequest: SettingMusicRequest
  Point: SettingPoint
  Index: SettingIndex
  FanProfile: SettingFanProfile
  PublicStats: SettingPublicStats
}

export type AccountSettingSection = keyof AccountSettingSectionMap

type UserSettingKeyMap = {
  SendEmail: 'sendEmail'
  QuestionBox: 'questionBox'
  QuestionDisplay: 'questionDisplay'
  SongRequest: 'songRequest'
  Queue: 'queue'
  MusicRequest: 'musicRequest'
  Point: 'point'
  Index: 'index'
  FanProfile: 'fanProfile'
  PublicStats: 'publicStats'
}

const SECTION_PROPERTY_MAP: UserSettingKeyMap = {
  SendEmail: 'sendEmail',
  QuestionBox: 'questionBox',
  QuestionDisplay: 'questionDisplay',
  SongRequest: 'songRequest',
  Queue: 'queue',
  MusicRequest: 'musicRequest',
  Point: 'point',
  Index: 'index',
  FanProfile: 'fanProfile',
  PublicStats: 'publicStats',
}

function savePublicStatsSetting(payload: SettingPublicStats): Promise<ResponseResult> {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  return QueryPostAPI<unknown>(`${base}/account/settings/public-stats`, payload) as Promise<ResponseResult>
}

const SECTION_SAVERS: {
  [K in AccountSettingSection]: (payload: AccountSettingSectionMap[K]) => Promise<ResponseResult>
} = {
  SendEmail: postApiAccountSettingsSendEmail,
  QuestionBox: postApiAccountSettingsQuestionBox,
  QuestionDisplay: postApiAccountSettingsQuestionDisplay,
  SongRequest: postApiAccountSettingsSongRequest,
  Queue: postApiAccountSettingsQueue,
  MusicRequest: postApiAccountSettingsMusicRequest,
  Point: postApiAccountSettingsPoint,
  Index: postApiAccountSettingsIndex,
  FanProfile: postApiAccountSettingsFanProfile,
  PublicStats: savePublicStatsSetting,
}

export function getAccountSettingKey<K extends AccountSettingSection>(name: K): UserSettingKeyMap[K] {
  return SECTION_PROPERTY_MAP[name]
}

export async function SaveSetting<K extends AccountSettingSection>(
  name: K,
  setting: AccountSettingSectionMap[K],
): Promise<boolean> {
  const payload = structuredClone(toRaw(setting))
  const saver = SECTION_SAVERS[name]
  const result = await saver(payload)
  if (result.code !== 200) {
    if (isDemoReadOnlyResponse(result)) {
      throw new DemoReadOnlyError(result.message)
    }
    throw new Error(result.message || '保存失败')
  }
  if (ACCOUNT.value?.settings) {
    const propKey = SECTION_PROPERTY_MAP[name]
    ;(ACCOUNT.value.settings as UserSetting & { publicStats?: SettingPublicStats })[propKey] = structuredClone(
      payload,
    ) as never
  }
  return true
}

export async function PatchSetting<K extends AccountSettingSection>(
  name: K,
  patch: Partial<AccountSettingSectionMap[K]>,
): Promise<AccountSettingSectionMap[K]> {
  const propKey = SECTION_PROPERTY_MAP[name]
  const current =
    (ACCOUNT.value?.settings as (UserSetting & { publicStats?: SettingPublicStats }) | undefined)?.[propKey] ??
    (name === 'PublicStats' ? DEFAULT_PUBLIC_STATS_SETTING : undefined)
  if (!current) {
    throw new Error('账户设置尚未就绪')
  }
  const merged = {
    ...structuredClone(toRaw(current)),
    ...structuredClone(toRaw(patch)),
  } as AccountSettingSectionMap[K]
  await SaveSetting(name, merged)
  return merged
}

export async function SaveTemplateSettings(patch: {
  songListTemplate?: string | null
  scheduleTemplate?: string | null
}): Promise<boolean> {
  const updateSongListTemplate = Object.hasOwn(patch, 'songListTemplate')
  const updateScheduleTemplate = Object.hasOwn(patch, 'scheduleTemplate')
  const result = await postApiAccountSettingsTemplates({
    songListTemplate: patch.songListTemplate ?? null,
    updateSongListTemplate,
    scheduleTemplate: patch.scheduleTemplate ?? null,
    updateScheduleTemplate,
  })
  if (result.code !== 200) {
    if (isDemoReadOnlyResponse(result)) {
      throw new DemoReadOnlyError(result.message)
    }
    throw new Error(result.message || '保存模板失败')
  }
  if (ACCOUNT.value?.settings) {
    if (updateSongListTemplate) {
      ACCOUNT.value.settings.songListTemplate = patch.songListTemplate || null
    }
    if (updateScheduleTemplate) {
      ACCOUNT.value.settings.scheduleTemplate = patch.scheduleTemplate || null
    }
  }
  return true
}

async function saveEnableFunctions(functions: FunctionTypes[]) {
  const unique = Array.from(new Set(functions))
  const res = await postApiAccountUpdateEnableFunctions(unique)
  if (res.code !== 200 && isDemoReadOnlyResponse(res)) {
    throw new DemoReadOnlyError(res.message)
  }
  if (res.code === 200 && ACCOUNT.value?.settings) {
    ACCOUNT.value.settings.enableFunctions = unique
  }
  return res
}

export async function SetFunctionEnabled(func: FunctionTypes, enabled: boolean): Promise<boolean> {
  const current = ACCOUNT.value?.settings?.enableFunctions
  if (!current) return false
  const currentlyEnabled = current.includes(func)
  if (currentlyEnabled === enabled) return true

  const next = enabled ? Array.from(new Set([...current, func])) : current.filter((item) => item !== func)
  try {
    const res = await saveEnableFunctions(next)
    if (res.code === 200) {
      return true
    }
    console.error(`[vtsuru] 更新启用功能列表失败: ${res.message}`)
    return false
  } catch (err) {
    console.error('[vtsuru] 更新启用功能列表异常:', err)
    return false
  }
}

export async function EnableFunction(func: FunctionTypes) {
  return SetFunctionEnabled(func, true)
}

export async function DisableFunction(func: FunctionTypes) {
  return SetFunctionEnabled(func, false)
}

export async function UpdateFunctionEnable(func: FunctionTypes) {
  const current = ACCOUNT.value?.settings?.enableFunctions
  if (!current) return
  const nextEnabled = !current.includes(func)
  const ok = await SetFunctionEnabled(func, nextEnabled)
  if (ok) {
    message.success(`已${nextEnabled ? '启用' : '禁用'}`)
  } else {
    message.error(`${nextEnabled ? '启用' : '禁用'}失败`)
  }
}

export function useAccount() {
  return ACCOUNT
}

export async function Register(name: string, email: string, password: string, token: string) {
  return postApiAccountRegister({ name, email, password }, { headers: { Turnstile: token } })
}

export type AccountSession = TempResponseAloginModel

export function applyAccountSession(session: AccountSession) {
  authSessionEpoch += 1
  inFlightGetSelf.clear()
  inFlightRefreshCookie.clear()
  isHandlingUnauthorized = false
  clearDemoSessionToken()
  ACCOUNT.value = session.account
  identifyAnalyticsUser(session.account)
  const nextCookie = { cookie: session.token, refreshDate: Date.now() }
  cookie.value = nextCookie
  broadcastAuthSync({ type: 'cookie-updated', cookie: nextCookie })
}

export async function enterDemoMode(): Promise<{ ok: boolean; message?: string }> {
  if (cookie.value?.cookie) {
    return { ok: false, message: '当前已登录正式账号' }
  }
  authSessionEpoch += 1
  const requestEpoch = authSessionEpoch
  inFlightGetSelf.clear()
  inFlightRefreshCookie.clear()
  const base = getApiBaseUrl().replace(/\/+$/, '')
  try {
    const resp = await QueryPostAPI<TempResponseAloginModel>(`${base}/account/demo-login`, undefined, [['Authorization', '']])
    // 请求期间若已有正式账号登录或其他会话切换，丢弃过期的演示响应，防止真实 Cookie 叠加演示视图
    if (requestEpoch !== authSessionEpoch || cookie.value?.cookie) {
      return { ok: false, message: '登录状态已变更' }
    }
    if (resp.code !== 200 || !resp.data?.token || !resp.data?.account) {
      return { ok: false, message: getUserErrorMessage(resp.message, '体验模式暂不可用') }
    }
    isHandlingUnauthorized = false
    stopUpdateAccountLoop()
    setDemoSessionToken(resp.data.token)
    ACCOUNT.value = resp.data.account
    isLoadingAccount.value = false
    return { ok: true }
  } catch (err) {
    return { ok: false, message: getUserErrorMessage(err, '进入体验模式失败') }
  }
}

export function exitDemoMode(options?: { redirectTo?: string }): boolean {
  if (!isDemoAccount.value && !demoSessionToken.value) {
    return false
  }
  clearDemoSessionToken()
  // 若已存在正式会话 Cookie，仅清理演示令牌，不误清正式账号状态
  if (cookie.value?.cookie) {
    return false
  }
  authSessionEpoch += 1
  inFlightGetSelf.clear()
  inFlightRefreshCookie.clear()
  ACCOUNT.value = {} as ResponseAccountInfo
  isLoadingAccount.value = false
  const redirectTo = options?.redirectTo
  if (redirectTo && typeof window !== 'undefined') {
    try {
      const target = new URL(redirectTo, window.location.origin)
      if (target.origin === window.location.origin && !redirectTo.startsWith('//') && !redirectTo.startsWith('/\\')) {
        window.location.assign(`${target.pathname}${target.search}${target.hash}`)
      }
    } catch {
      // 忽略无效重定向路径
    }
  }
  return true
}

export function leaveDemoToRegister(navigate: (to: { name: string; query: { tab: string } }) => unknown): boolean {
  if (!exitDemoMode()) return false
  navigate({ name: 'manage-index', query: { tab: 'register' } })
  return true
}

export type BiliAccountProof = PrepareAccountBiliAuthResponse

export async function prepareBiliAccount(key: string) {
  return postApiAccountBiliAuthPrepare({ key })
}

export async function completeBiliAccount(proof: string, password?: string, resetPassword = false) {
  return postApiAccountBiliAuthComplete({ proof, password, resetPassword })
}

export function getAccountPageAlias(account?: Pick<ResponseAccountInfo, 'name'> & { pageAlias?: string | null }) {
  return account?.pageAlias?.trim() || ''
}

export function getAccountPageRouteId(account?: Pick<ResponseAccountInfo, 'name'> & { pageAlias?: string | null }) {
  return getAccountPageAlias(account) || account?.name || ''
}

export async function UpdatePageAlias(alias: string | null) {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  const trimmed = alias?.trim() || null
  const resp = await QueryPostAPI<{ pageAlias?: string | null }>(`${base}/account/page-alias`, { alias: trimmed })
  if (resp.code === 200 && ACCOUNT.value) {
    ;(ACCOUNT.value as ResponseAccountInfo & { pageAlias?: string | null }).pageAlias = resp.data?.pageAlias ?? trimmed
  }
  return resp
}

export async function Login(nameOrEmail: string, password: string) {
  return postApiAccountLogin({ nameOrEmail, password })
}
export async function Self(token?: string) {
  return postApiAccountSelf(token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
}
export function isInBiliBlackList(ouid?: string | null) {
  return !!ouid && Object.hasOwn(ACCOUNT.value.biliBlackList ?? {}, ouid)
}

/** id 为后端 OUId（uid 派生 Guid 或开放平台 open_id，见 GuidUtils.toOuid）；成功后同步本地账户的黑名单 */
export async function AddBiliBlackList(id: string, name: string) {
  const resp = await postApiAccountBlackListAddBili({ id, name })
  if (resp.code === 200) ACCOUNT.value.biliBlackList = { ...ACCOUNT.value.biliBlackList, [id]: name }
  return resp
}
export async function DelBiliBlackList(id: string) {
  const resp = await postApiAccountBlackListDeleteBili({ id })
  if (resp.code === 200) {
    const { [id]: _removed, ...rest } = ACCOUNT.value.biliBlackList ?? {}
    ACCOUNT.value.biliBlackList = rest
  }
  return resp
}
export async function DelBlackList(id: number) {
  return postApiAccountBlackListDelete({ id })
}
export async function downloadConfigDirect(name: string) {
  return getApiUserConfigGet({ name })
}
export type ConfigStatus = 'success' | 'error' | 'notfound'
export async function DownloadConfig<T>(
  name: string,
  id?: number,
): Promise<
  | {
      msg: undefined
      status: ConfigStatus
      data: T
    }
  | {
      msg: string
      status: ConfigStatus
      data: undefined
    }
> {
  try {
    const resp = id ? await getApiUserConfigGetUser({ name, id }) : await getApiUserConfigGet({ name })
    if (resp.code == 200) {
      console.log(`已获取配置文件: ${name}`)
      return {
        msg: undefined,
        status: 'success',
        data: JSON.parse(resp.data) as T,
      }
    } else if (resp.code == 404) {
      console.error(`未找到名为 ${name} 的配置文件`)
      return {
        msg: '未找到对应配置，请先保存上传',
        status: 'notfound',
        data: undefined,
      }
    } else {
      console.error(`无法获取配置文件 [${name}]: ${resp.message}`)
      return {
        msg: formatUserError('获取配置失败', resp.message),
        status: 'error',
        data: undefined,
      }
    }
  } catch (err) {
    console.error(`无法获取配置文件 [${name}]: ${err}`)
    return {
      msg: formatUserError('获取配置失败', err),
      status: 'error',
      data: undefined,
    }
  }
}
export async function UploadConfig(name: string, data: unknown, isPublic: boolean = false) {
  try {
    const resp = await postApiUserConfigSet({ name, json: JSON.stringify(data), public: isPublic })
    if (resp.code == 200) {
      console.log(`已保存配置文件至服务器:${name}`)
      return true
    } else {
      console.error(`保存失败: ${resp.message}`)
    }
  } catch (err) {
    console.error(`保存配置文件失败: ${err}`)
  }
  return false
}
export async function GetConfigHash(name: string) {
  try {
    const resp = await getApiUserConfigGetHash({ name })
    if (resp.code == 200) {
      return resp.data
    } else {
      console.error(`获取配置文件hash失败: ${resp.message}`)
      return null
    }
  } catch (err) {
    console.error(`获取配置文件hash失败: ${err}`)
    return null
  }
}
