import type { DirectDanmakuAuth } from '@vtsuru/danmaku'

import { ErrorCodes } from './version'
import { signWbi, wbiKeyFromUrl } from './wbi'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

interface NavData {
  mid?: number
  wbi_img?: { img_url?: string; sub_url?: string }
}

interface DanmuInfo {
  token: string
  host_list: { host: string; wss_port: number }[]
}

export type DirectAuthResolution = DirectDanmakuAuth & {
  addresses: string[]
}

async function getJson<T>(url: string, cookie: string, fetchImpl: typeof fetch) {
  const response = await fetchImpl(url, {
    headers: {
      Cookie: cookie,
      'User-Agent': USER_AGENT,
      Referer: 'https://live.bilibili.com/',
    },
  })
  if (!response.ok) throw new Error(`${url} ${response.status}`)
  return (await response.json()) as { code: number; message?: string; data?: T }
}

export async function resolveDirectAuth(input: {
  roomId: number
  cookie: string
  fetch?: typeof fetch
  nowSeconds?: number
  random?: () => number
}): Promise<DirectAuthResolution> {
  const fetchImpl = input.fetch ?? fetch
  const nav = await getJson<NavData>('https://api.bilibili.com/x/web-interface/nav', input.cookie, fetchImpl)
  if (nav.code !== 0 || !nav.data?.mid || !nav.data.wbi_img?.img_url || !nav.data.wbi_img?.sub_url) {
    const error = new Error(nav.message || '无法从 Cookie 获取用户信息')
    error.name = ErrorCodes.COOKIE_CLIENT_UNABLE_GET_USER_INFO
    throw error
  }

  const buvid = await getJson<{ buvid: string }>(
    'https://api.bilibili.com/x/web-frontend/getbuvid',
    input.cookie,
    fetchImpl,
  )
  if (buvid.code !== 0 || !buvid.data?.buvid) throw new Error(buvid.message || '无法获取buvid')

  const signed = signWbi(
    { id: String(input.roomId), type: '0' },
    wbiKeyFromUrl(nav.data.wbi_img.img_url),
    wbiKeyFromUrl(nav.data.wbi_img.sub_url),
    input.nowSeconds ?? Math.floor(Date.now() / 1000),
  )
  const info = await getJson<DanmuInfo>(
    `https://api.live.bilibili.com/xlive/web-room/v1/index/getDanmuInfo?${signed}`,
    input.cookie,
    fetchImpl,
  )
  if (info.code !== 0 || !info.data?.token || !info.data.host_list?.length) {
    throw new Error(info.message || '无法获取直播间 key')
  }
  const allAddresses = Array.from(
    new Set(
      info.data.host_list
        .filter((item) => item.host && item.wss_port > 0)
        .map((item) => directSocketAddress(item.host, item.wss_port)),
    ),
  )
  if (allAddresses.length === 0) throw new Error('无法获取直播间服务器节点')
  const startIndex = Math.floor((input.random ?? Math.random)() * allAddresses.length)
  const addresses = [...allAddresses.slice(startIndex), ...allAddresses.slice(0, startIndex)]
  return {
    type: 'direct',
    roomId: input.roomId,
    token: info.data.token,
    buvid: buvid.data.buvid,
    uid: nav.data.mid,
    address: addresses[0],
    addresses,
  }
}

export function directSocketAddress(host: string, wssPort: number) {
  return `wss://${host}:${wssPort}/sub`
}
