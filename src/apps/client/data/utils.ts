import { safeTauriLog, tauriHttpFetch } from '../utils/tauriRuntime'
import { postApiOpenLiveStart } from '@/api/generated/open-live/open-live'
import { getClientErrorMessage } from '@/apps/client/utils/clientError'

import { useBiliCookie } from '../store/useBiliCookie'
import { useBiliFunction } from '../store/useBiliFunction'
import { normalizeBiliCookie } from '../utils/cookieCloud'

const CHROME_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
]

export async function QueryBiliAPI(
  url: string,
  method: string = 'GET',
  cookie: string = '',
  useCookie: boolean = true,
  body?: string | URLSearchParams,
) {
  console.log(`调用bilibili api: ${url}`)
  const randomUserAgent = CHROME_USER_AGENTS[Math.floor(Math.random() * CHROME_USER_AGENTS.length)]

  const headers: Record<string, string> = {
    'User-Agent': randomUserAgent,
    Origin: 'https://www.bilibili.com',
    Referer: 'https://live.bilibili.com/',
  }

  if (useCookie) {
    const resolvedCookie = normalizeBiliCookie(cookie || (await useBiliCookie().getBiliCookie()))
    if (resolvedCookie) {
      headers.Cookie = resolvedCookie
    }
  }

  if (body) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded'
  }

  return tauriHttpFetch(url, {
    method,
    headers,
    body: body instanceof URLSearchParams ? body.toString() : body,
  })
}

export async function getRoomKey(roomId: number, _cookie: string) {
  return (await getDirectDanmakuInfo(roomId))?.token
}

export async function getDirectDanmakuInfo(
  roomId: number,
  cookie?: string,
): Promise<{ token: string; addresses: string[] } | undefined> {
  try {
    const wbiKeys = await useBiliFunction().encWbi({
      id: roomId,
      type: 0,
    })
    const result = await QueryBiliAPI(
      `https://api.live.bilibili.com/xlive/web-room/v1/index/getDanmuInfo?${wbiKeys}`,
      'GET',
      cookie,
    )
    const json = (await result.json()) as {
      code: number
      data?: { token?: string; host_list?: { host: string; wss_port: number }[] }
      message?: string
    }
    if (json.code !== 0) {
      safeTauriLog.error(`无法获取直播间key: ${json.message}`)
      return
    }
    const { token, host_list = [] } = json.data ?? {}
    if (!token) return
    const addresses = [...new Set(host_list
      .filter(({ host, wss_port }) => host && Number.isInteger(wss_port) && wss_port > 0 && wss_port <= 65535)
      .map(({ host, wss_port }) => `wss://${host}:${wss_port}/sub`))]
    return { token, addresses: addresses.length ? addresses : ['wss://broadcastlv.chat.bilibili.com/sub'] }
  } catch (err) {
    safeTauriLog.error(`无法获取直播间key: ${err}`)
  }
}
export async function getBuvid() {
  try {
    const result = await QueryBiliAPI('https://api.bilibili.com/x/web-frontend/getbuvid')
    if (result.ok) {
      const json = (await result.json()) as { code: number; data?: { buvid?: string }; message?: string }
      if (json.code === 0) {
        return json.data?.buvid
      } else {
        safeTauriLog.error(`无法获取buvid: ${json.message}`)
      }
    } else {
      safeTauriLog.error(`无法获取buvid: ${result.statusText}`)
    }
  } catch (err) {
    safeTauriLog.error(`无法获取buvid: ${err}`)
  }
}

export async function getAuthInfo(): Promise<{
  data: any
  message: string
}> {
  try {
    const data = await postApiOpenLiveStart()
    if (data.code == 200) {
      console.log(`[open-live] 已获取认证信息`)
      return {
        data: data.data,
        message: '',
      }
    } else {
      return {
        data: null,
        message: data.message,
      }
    }
  } catch (err) {
    return {
      data: null,
      message: getClientErrorMessage(err, '获取开放平台连接信息失败'),
    }
  }
}
