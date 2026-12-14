import { safeTauriLog, tauriHttpFetch as tauriFetch } from '../utils/tauriRuntime'
import md5 from 'md5'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, onScopeDispose, ref } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import { isDev } from '@/shared/config'

import { banLiveRoomUser } from '../api/room-control'
import { onSendLiveDanmakuFailed, onSendPrivateMessageFailed } from '../data/notification'
import { QueryBiliAPI } from '../data/utils'
import { normalizeBiliCookie } from '../utils/cookieCloud'
import { extractBiliCsrf, resolveDanmakuCredentialIssue, useBiliAccountManager } from './useBiliAccountManager'
import { useBiliCookie } from './useBiliCookie'
import { useSettings } from './useSettings'

const BILI_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const DANMAKU_SOFT_REJECT_MESSAGES: Record<string, string> = {
  f: '触发 B 站系统屏蔽词 (f)',
  k: '触发直播间屏蔽词 (k)',
  fire: '触发直播间防刷屏限制 (fire)',
  'msg in 1s': '发言频率过快 (msg in 1s)',
  'msg repeat': '重复弹幕被拦截 (msg repeat)',
  'max limit': '超出弹幕字数限制 (max limit)',
}

export interface BiliSendResult {
  ok: boolean
  error?: string
}

function reportBiliFunctionError(message: string) {
  console.error(message)
  safeTauriLog.error(message)
}

async function formatHttpFailureReason(response: Response): Promise<string> {
  const errText = (await response.text().catch(() => '')).trim()
  if (errText) {
    try {
      const parsed = JSON.parse(errText) as { code?: number; message?: string; msg?: string }
      const detail = parsed.message || parsed.msg
      if (parsed.code !== undefined || detail) {
        const suffix =
          parsed.code !== undefined && detail ? `${parsed.code} - ${detail}` : String(parsed.code ?? detail)
        return `HTTP ${response.status} (${suffix})`
      }
    } catch {
      // 非 JSON 响应，截取纯文本摘要
    }
    return `HTTP ${response.status} (${errText.replace(/\s+/g, ' ').slice(0, 120)})`
  }
  return `HTTP ${response.status}`
}

export function formatDanmakuSoftReject(msg?: string | null): string | null {
  const trimmed = msg?.trim()
  if (!trimmed) return null
  const normalized = trimmed.toLowerCase()
  if (normalized === '0' || normalized === 'ok' || normalized === 'success') return null
  return DANMAKU_SOFT_REJECT_MESSAGES[normalized] ?? `B 站拦截弹幕 (${trimmed})`
}

// WBI 混合密钥编码表
const mixinKeyEncTab = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41,
  13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34,
  44, 52,
]

interface DanmakuQueueItem {
  roomId: number
  message: string
  color?: string
  fontsize?: number
  mode?: number
  accountId?: string
  resolve: (result: BiliSendResult) => void
  reject: (error: unknown) => void
}

interface PrivateMessageQueueItem {
  receiverId: number
  message: string
  accountId?: string
  resolve: (result: BiliSendResult) => void
  reject: (error: unknown) => void
}

// 对 imgKey 和 subKey 进行字符顺序打乱编码
function getMixinKey(orig: string): string {
  return mixinKeyEncTab
    .map((n) => orig[n])
    .join('')
    .slice(0, 32)
}

export const useBiliFunction = defineStore('biliFunction', () => {
  const accountManager = useBiliAccountManager()
  const biliCookieStore = useBiliCookie()
  const account = useAccount()
  const settingsStore = useSettings()

  // 账号角色与凭证路由：优先由账号池管理器统一解析
  const danmakuAccount = computed(() => accountManager.danmakuAccount)
  const mainAccount = computed(() => accountManager.mainAccount)

  const activeDanmakuAccountType = computed<'bot' | 'main'>(() => {
    if (
      accountManager.routing.danmakuAccountId !== 'main' &&
      danmakuAccount.value &&
      mainAccount.value &&
      danmakuAccount.value.id !== mainAccount.value.id
    ) {
      return 'bot'
    }
    return 'main'
  })

  // 自动化发送专用 Cookie
  const activeDanmakuCookie = computed(() => normalizeBiliCookie(danmakuAccount.value?.cookie || biliCookieStore.cookie))
  const activeDanmakuUid = computed(() => danmakuAccount.value?.mid || account.value.biliId || 0)
  const activeDanmakuCsrf = computed(() => extractBiliCsrf(activeDanmakuCookie.value))
  const danmakuCredentialIssue = computed(() =>
    resolveDanmakuCredentialIssue({
      danmakuAccount: danmakuAccount.value,
      routing: accountManager.routing,
      fallbackCookie: biliCookieStore.cookie,
      fallbackCookieValid: biliCookieStore.isCookieValid,
    }),
  )

  // 主播号专属凭证（直播管理与房管封禁等操作专用）
  const mainCookie = computed(() => normalizeBiliCookie(mainAccount.value?.cookie || biliCookieStore.cookie))
  const mainCsrf = computed(() => extractBiliCsrf(mainCookie.value))

  // 主播号 UID 与 CSRF（保持向后兼容）
  const uid = computed(() => mainAccount.value?.mid || account.value.biliId)
  const csrf = computed(() => mainCsrf.value)

  // 存储WBI密钥
  const wbiKeys = ref<{ img_key: string; sub_key: string } | null>(null)
  const wbiKeysTimestamp = ref<number | null>(null)

  // 队列相关状态
  const danmakuQueue = ref<DanmakuQueueItem[]>([])
  const pmQueue = ref<PrivateMessageQueueItem[]>([])
  const isDanmakuProcessing = ref(false)
  const isPmProcessing = ref(false)
  const danmakuTimer = ref<ReturnType<typeof setTimeout> | null>(null)
  const pmTimer = ref<ReturnType<typeof setTimeout> | null>(null)

  // 使用computed获取设置中的间隔值
  const danmakuInterval = computed(() => settingsStore.settings.danmakuInterval)
  const pmInterval = computed(() => settingsStore.settings.pmInterval)

  // 设置间隔的方法
  async function setDanmakuInterval(interval: number) {
    settingsStore.settings.danmakuInterval = interval
    await settingsStore.save()
  }

  async function setPmInterval(interval: number) {
    settingsStore.settings.pmInterval = interval
    await settingsStore.save()
  }

  // 按可选账号 ID 解析发送凭证（未指定或 'global' 时走全局路由）
  function resolveSendCredentials(accountId?: string) {
    if (!accountId || accountId === 'global') {
      return {
        cookie: activeDanmakuCookie.value,
        csrf: activeDanmakuCsrf.value,
        uid: activeDanmakuUid.value,
        issue: danmakuCredentialIssue.value,
        label: activeDanmakuAccountType.value === 'bot' ? '机器人小号' : '主播号',
      }
    }
    if (accountId === 'main') {
      const acc = mainAccount.value
      const cookie = normalizeBiliCookie(acc?.cookie || biliCookieStore.cookie)
      const csrfVal = extractBiliCsrf(cookie)
      const uidVal = acc?.mid || account.value.biliId || 0
      const issue = !cookie ? '主播账号未配置 Cookie' : acc && !acc.isValid ? '主播账号 Cookie 已失效' : null
      return { cookie, csrf: csrfVal, uid: uidVal, issue, label: acc?.name ? `主播号(${acc.name})` : '主播号' }
    }
    const targetAcc = accountManager.accounts.find((a) => a.id === accountId)
    if (!targetAcc) {
      return {
        cookie: '',
        csrf: '',
        uid: 0,
        issue: `指定的发送账号不存在 (${accountId})`,
        label: accountId,
      }
    }
    const cookie = normalizeBiliCookie(targetAcc.cookie)
    const csrfVal = extractBiliCsrf(cookie)
    const issue = !cookie
      ? `账号「${targetAcc.name || targetAcc.id}」未配置 Cookie`
      : !targetAcc.isValid
        ? `账号「${targetAcc.name || targetAcc.id}」Cookie 已失效`
        : null
    return {
      cookie,
      csrf: csrfVal,
      uid: targetAcc.mid || 0,
      issue,
      label: targetAcc.alias || targetAcc.name || targetAcc.id,
    }
  }

  // 处理弹幕队列
  async function processDanmakuQueue() {
    if (isDanmakuProcessing.value || danmakuQueue.value.length === 0) return
    isDanmakuProcessing.value = true
    console.log('[BiliFunction] 处理弹幕队列', danmakuQueue.value)
    try {
      const item = danmakuQueue.value[0]
      const result = await _sendLiveDanmaku(
        item.roomId,
        item.message,
        item.color,
        item.fontsize,
        item.mode,
        item.accountId,
      )
      item.resolve(result)
      danmakuQueue.value.shift()
    } catch (error) {
      danmakuQueue.value[0]?.reject(error)
      danmakuQueue.value.shift()
    } finally {
      isDanmakuProcessing.value = false
      if (danmakuQueue.value.length > 0) {
        danmakuTimer.value = setTimeout(async () => processDanmakuQueue(), danmakuInterval.value)
      }
    }
  }

  // 处理私信队列
  async function processPmQueue() {
    if (isPmProcessing.value || pmQueue.value.length === 0) return
    isPmProcessing.value = true

    try {
      const item = pmQueue.value[0]
      const result = await _sendPrivateMessage(item.receiverId, item.message, item.accountId)
      item.resolve(result)
      pmQueue.value.shift()
    } catch (error) {
      pmQueue.value[0]?.reject(error)
      pmQueue.value.shift()
    } finally {
      isPmProcessing.value = false
      if (pmQueue.value.length > 0) {
        pmTimer.value = setTimeout(async () => processPmQueue(), pmInterval.value)
      }
    }
  }

  // 清理定时器
  function clearTimers() {
    if (danmakuTimer.value) {
      clearTimeout(danmakuTimer.value)
      danmakuTimer.value = null
    }
    if (pmTimer.value) {
      clearTimeout(pmTimer.value)
      pmTimer.value = null
    }
  }

  const danmakuQueuePreview = computed(() =>
    danmakuQueue.value.map((item) => ({ roomId: item.roomId, message: item.message })),
  )
  const pmQueuePreview = computed(() =>
    pmQueue.value.map((item) => ({ receiverId: item.receiverId, message: item.message })),
  )

  function clearDanmakuQueue(): number {
    if (danmakuTimer.value) {
      clearTimeout(danmakuTimer.value)
      danmakuTimer.value = null
    }
    const startIdx = isDanmakuProcessing.value ? 1 : 0
    const dropped = danmakuQueue.value.splice(startIdx)
    for (const item of dropped) {
      item.resolve({ ok: false, error: '弹幕发送队列已清空' })
    }
    return dropped.length
  }

  function clearPmQueue(): number {
    if (pmTimer.value) {
      clearTimeout(pmTimer.value)
      pmTimer.value = null
    }
    const startIdx = isPmProcessing.value ? 1 : 0
    const dropped = pmQueue.value.splice(startIdx)
    for (const item of dropped) {
      item.resolve({ ok: false, error: '私信发送队列已清空' })
    }
    return dropped.length
  }

  let isInited = false
  let initPromise: Promise<void> | null = null

  onScopeDispose(() => {
    clearTimers()
    isInited = false
    initPromise = null
  })

  // 初始化函数
  async function init() {
    if (isInited) return
    if (initPromise) return initPromise
    initPromise = (async () => {
      // 确保设置已经初始化
      if (!settingsStore.settings.danmakuInterval) {
        await settingsStore.init()
      }
      // 启动队列处理
      processDanmakuQueue()
      processPmQueue()
      isInited = true
      console.log('[BiliFunction] 队列初始化完成')
    })().finally(() => {
      initPromise = null
    })
    return initPromise
  }

  // 原始发送弹幕方法（重命名为_sendLiveDanmaku）
  async function _sendLiveDanmaku(
    roomId: number,
    message: string,
    color: string = 'ffffff',
    fontsize: number = 25,
    mode: number = 1,
    accountId?: string,
  ): Promise<BiliSendResult> {
    const creds = resolveSendCredentials(accountId)
    if (creds.issue || !creds.csrf || !creds.cookie) {
      const reason = creds.issue || '缺少 cookie 或 csrf token'
      reportBiliFunctionError(`[BiliFunction] 发送弹幕失败 to: ${roomId} [${message}] - ${reason}`)
      onSendLiveDanmakuFailed(roomId, message, reason)
      return { ok: false, error: reason }
    }
    if (!message || message.trim().length === 0) {
      console.warn('尝试发送空弹幕，已阻止。')
      return { ok: false, error: '弹幕内容为空' }
    }

    // 开发环境下只显示通知，不实际发送
    if (isDev) {
      console.log(`[开发环境] 模拟发送弹幕 [${creds.label}] 到房间 ${roomId}: ${message}`)
      toast.info(`开发环境 - 弹幕未实际发送 (${creds.label})`, {
        description: `房间: ${roomId}, 内容: ${message}`,
      })
      return { ok: true }
    }

    const url = 'https://api.live.bilibili.com/msg/send'
    const rnd = Math.floor(Date.now() / 1000)
    const data = {
      bubble: '0',
      msg: message,
      color: Number.parseInt(color, 16).toString(),
      fontsize: fontsize.toString(),
      mode: mode.toString(),
      roomid: roomId.toString(),
      rnd: rnd.toString(),
      csrf: creds.csrf,
      csrf_token: creds.csrf,
    }
    const params = new URLSearchParams(data)
    try {
      const response = await tauriFetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: creds.cookie,
          'User-Agent': BILI_CHROME_UA,
          Origin: 'https://live.bilibili.com',
          Referer: `https://live.bilibili.com/${roomId}`,
        },
        body: params.toString(),
      })

      if (!response.ok) {
        const reason = await formatHttpFailureReason(response)
        reportBiliFunctionError(`[BiliFunction] 发送弹幕网络失败 to: ${roomId} [${message}] - ${reason}`)
        onSendLiveDanmakuFailed(roomId, message, reason)
        return { ok: false, error: reason }
      }
      const json = (await response.json()) as { code: number; message?: string; msg?: string }
      if (json.code !== 0) {
        const reason = `${json.code} - ${json.message || json.msg || 'B 站接口返回错误'}`
        reportBiliFunctionError(`[BiliFunction] 发送弹幕API失败 to: ${roomId} [${message}] - ${reason}`)
        onSendLiveDanmakuFailed(roomId, message, reason)
        return { ok: false, error: reason }
      }
      const softReject = formatDanmakuSoftReject(json.msg)
      if (softReject) {
        reportBiliFunctionError(`[BiliFunction] 发送弹幕被B站拦截 to: ${roomId} [${message}] - ${softReject}`)
        onSendLiveDanmakuFailed(roomId, message, softReject)
        return { ok: false, error: softReject }
      }

      console.log('发送弹幕成功:', message)
      return { ok: true }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      reportBiliFunctionError(`[BiliFunction] 发送弹幕异常 to: ${roomId} [${message}] - ${reason}`)
      onSendLiveDanmakuFailed(roomId, message, reason)
      return { ok: false, error: reason }
    }
  }

  // 为请求参数进行 wbi 签名
  async function encWbi(params: { [key: string]: string | number }): Promise<string> {
    const keys = await getWbiKeys()
    const { img_key, sub_key } = keys
    const mixin_key = getMixinKey(img_key + sub_key)
    const curr_time = Math.round(Date.now() / 1000)
    const chr_filter = /[!'()*]/g

    Object.assign(params, { wts: curr_time.toString() }) // 添加 wts 字段

    // 按照 key 重排参数
    const query = Object.keys(params)
      .toSorted()
      .map((key) => {
        // 过滤 value 中的 "!'()*" 字符
        const value = params[key].toString().replace(chr_filter, '')
        return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`
      })
      .join('&')

    const wbi_sign = md5(query + mixin_key) // 计算 w_rid
    return `${query}&w_rid=${wbi_sign}`
  }

  // 获取最新的 img_key 和 sub_key
  async function _fetchWbiKeys(): Promise<{ img_key: string; sub_key: string }> {
    try {
      const response = await QueryBiliAPI('https://api.bilibili.com/x/web-interface/nav')

      if (!response.ok) {
        console.error('获取WBI密钥失败:', response.status)
        throw new Error('获取WBI密钥失败')
      }

      const result = await response.json()
      const { wbi_img } = result.data

      console.log(`获取WBI秘钥: img_key: ${wbi_img.img_url}, sub_key: ${wbi_img.sub_url}`)

      return {
        img_key: wbi_img.img_url.slice(wbi_img.img_url.lastIndexOf('/') + 1, wbi_img.img_url.lastIndexOf('.')),
        sub_key: wbi_img.sub_url.slice(wbi_img.sub_url.lastIndexOf('/') + 1, wbi_img.sub_url.lastIndexOf('.')),
      }
    } catch (error) {
      console.error('获取WBI密钥时发生错误:', error)
      throw error
    }
  }

  async function getWbiKeys(): Promise<{ img_key: string; sub_key: string }> {
    const now = Date.now()
    if (wbiKeys.value && wbiKeysTimestamp.value && now - wbiKeysTimestamp.value < 10 * 60 * 1000) {
      console.log('使用缓存的WBI密钥')
      return wbiKeys.value
    }

    console.log('缓存不存在或已过期，获取新的WBI密钥')
    const newKeys = await _fetchWbiKeys()
    wbiKeys.value = newKeys
    wbiKeysTimestamp.value = now
    return newKeys
  }

  // 原始发送私信方法（重命名为_sendPrivateMessage）
  async function _sendPrivateMessage(receiverId: number, message: string, accountId?: string): Promise<BiliSendResult> {
    const creds = resolveSendCredentials(accountId)
    if (creds.issue || !creds.csrf || !creds.cookie || !creds.uid) {
      const reason = creds.issue || '缺少 cookie、csrf token 或 uid'
      reportBiliFunctionError(`[BiliFunction] 发送私信失败 to: ${receiverId} - ${reason}`)
      onSendPrivateMessageFailed(receiverId, message, reason)
      return { ok: false, error: reason }
    }
    if (!message || message.trim().length === 0) {
      const reason = '尝试发送空私信，已阻止'
      console.warn(reason)
      return { ok: false, error: reason }
    }

    // 开发环境下只显示通知，不实际发送
    if (isDev) {
      console.log(`[开发环境] 模拟发送私信 [${creds.label}] 到用户 ${receiverId}: ${message}`)
      toast.info(`开发环境 - 私信未实际发送 (${creds.label})`, {
        description: `接收者: ${receiverId}, 内容: ${message}`,
      })
      return { ok: true }
    }

    try {
      const dev_id = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        const v = c == 'x' ? r : (r & 0x3) | 0x8
        return v.toString(16).toUpperCase()
      })

      const timestamp = Math.floor(Date.now() / 1000)
      const content = JSON.stringify({ content: message })

      // 准备URL参数(需要WBI签名的参数)
      const urlParams = {
        w_sender_uid: creds.uid.toString(),
        w_receiver_id: receiverId.toString(),
        w_dev_id: dev_id,
      }

      // 生成带WBI签名的URL查询字符串
      const signedQuery = await encWbi(urlParams)

      // 构建最终URL
      const url = `https://api.vc.bilibili.com/web_im/v1/web_im/send_msg?${signedQuery}`

      // 准备表单数据
      const formData = {
        'msg[sender_uid]': creds.uid.toString(),
        'msg[receiver_id]': receiverId.toString(),
        'msg[receiver_type]': '1',
        'msg[msg_type]': '1',
        'msg[msg_status]': '0',
        'msg[content]': content,
        'msg[timestamp]': timestamp.toString(),
        'msg[new_face_version]': '0',
        'msg[dev_id]': dev_id,
        build: '0',
        mobi_app: 'web',
        csrf: creds.csrf,
        csrf_token: creds.csrf,
      }

      const params = new URLSearchParams(formData)
      const response = await tauriFetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: creds.cookie,
          'User-Agent': BILI_CHROME_UA,
          Origin: 'https://message.bilibili.com',
          Referer: 'https://message.bilibili.com/',
        },
        body: params.toString(),
      })

      if (!response.ok) {
        const reason = await formatHttpFailureReason(response)
        reportBiliFunctionError(`[BiliFunction] 发送私信网络失败 to: ${receiverId} - ${reason}`)
        onSendPrivateMessageFailed(receiverId, message, reason)
        return { ok: false, error: reason }
      }

      const json = (await response.json()) as { code: number; message?: string; msg?: string }
      if (json.code !== 0) {
        const reason = `${json.code} - ${json.message || json.msg || 'B 站接口返回错误'}`
        reportBiliFunctionError(`[BiliFunction] 发送私信API失败 to: ${receiverId} - ${reason}`)
        onSendPrivateMessageFailed(receiverId, message, reason)
        return { ok: false, error: reason }
      }

      console.log(`发送私信给 ${receiverId} 成功`)
      return { ok: true }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      reportBiliFunctionError(`[BiliFunction] 发送私信异常 to: ${receiverId} - ${reason}`)
      // 如果是WBI密钥问题，清空密钥以便下次重新获取
      if (String(error).includes('WBI')) {
        wbiKeys.value = null
      }
      onSendPrivateMessageFailed(receiverId, message, reason)
      return { ok: false, error: reason }
    }
  }

  // 新的队列发送方法（返回完整发送结果与失败原因）
  async function sendLiveDanmakuWithResult(
    roomId: number,
    message: string,
    color: string = 'ffffff',
    fontsize: number = 25,
    mode: number = 1,
    accountId?: string,
  ): Promise<BiliSendResult> {
    return new Promise((resolve, reject) => {
      danmakuQueue.value.push({ roomId, message, color, fontsize, mode, accountId, resolve, reject })
      processDanmakuQueue()
    })
  }

  async function sendPrivateMessageWithResult(
    receiverId: number,
    message: string,
    accountId?: string,
  ): Promise<BiliSendResult> {
    return new Promise((resolve, reject) => {
      pmQueue.value.push({ receiverId, message, accountId, resolve, reject })
      processPmQueue()
    })
  }

  async function sendLiveDanmaku(
    roomId: number,
    message: string,
    color: string = 'ffffff',
    fontsize: number = 25,
    mode: number = 1,
  ): Promise<boolean> {
    const res = await sendLiveDanmakuWithResult(roomId, message, color, fontsize, mode)
    return res.ok
  }

  async function sendPrivateMessage(receiverId: number, message: string): Promise<boolean> {
    const res = await sendPrivateMessageWithResult(receiverId, message)
    return res.ok
  }

  /**
   * 封禁直播间用户 (需要主播或房管权限)
   * @param roomId 直播间 ID
   * @param userId 要封禁的用户 UID
   * @param hours 封禁时长 (-1 永久, 0 本场, 1-720 小时)
   */
  async function banLiveUser(roomId: number, userId: number, hours: number = 1, msg: string = ''): Promise<unknown> {
    if (!mainCsrf.value || !mainCookie.value) {
      console.error('封禁用户失败：主播账号缺少 cookie 或 csrf token')
      return
    }
    try {
      return await banLiveRoomUser(roomId, userId, hours, msg)
    } catch (error) {
      console.error('封禁用户时发生错误:', error)
      return undefined
    }
  }

  return {
    init,
    sendLiveDanmaku,
    sendLiveDanmakuWithResult,
    banLiveUser,
    sendPrivateMessage,
    sendPrivateMessageWithResult,
    csrf,
    uid,
    activeDanmakuAccountType,
    activeDanmakuUid,
    danmakuCredentialIssue,
    danmakuInterval,
    pmInterval,
    setDanmakuInterval,
    setPmInterval,
    danmakuQueuePreview,
    pmQueuePreview,
    clearDanmakuQueue,
    clearPmQueue,
    encWbi,
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useBiliFunction, import.meta.hot))
}
