import { unwrapOk } from '@vtsuru/api'
import {
  getApiOpenLiveHeartbeatInternal,
  postApiOpenLiveStartInternal,
} from '@vtsuru/api/generated/open-live'
import {
  connectDanmaku,
  DanmakuEventEmitter,
  normalizeRawDanmakuPacket,
  type DanmakuEventModel,
} from '@vtsuru/danmaku'
import {
  clearInterval as clearWorkerInterval,
  setInterval as setWorkerInterval,
} from 'worker-timers'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { fetchBiliBuvid, fetchBiliRoomKey } from '../api/biliHttp'
import { biliAccountStore } from './biliAccountStore'
import { desktopAuthStore } from './desktopAuthStore'
import { settingsStore } from './settingsStore'

type DanmakuClientMode = 'openlive' | 'direct'
type DanmakuPhase = 'stopped' | 'connecting' | 'connected' | 'error'

interface DanmakuClientState {
  phase: DanmakuPhase
  mode: DanmakuClientMode
  roomId: number | null
  serverUrl: string
  error: string
  reconnectCount: number
  recentEvents: DanmakuEventModel[]
  start: (mode?: DanmakuClientMode) => Promise<{ success: boolean; message: string }>
  stop: () => void
  onRawPacket: (listener: (rawText: string) => void) => () => void
  onEvent: (listener: (event: DanmakuEventModel) => void) => () => void
  emitDemoEvent: (kind?: DanmakuEventModel['kind']) => void
}

const emitter = new DanmakuEventEmitter(4096)
const rawListeners = new Set<(rawText: string) => void>()

let activeCleanup: (() => void) | null = null
let demoTimer: ReturnType<typeof setInterval> | null = null
let demoSeq = 1

function ingestPacket(
  rawText: string,
  roomId: number,
  publish: (event: DanmakuEventModel) => void,
) {
  for (const fn of rawListeners) fn(rawText)
  let packet: unknown
  try {
    packet = JSON.parse(rawText)
  } catch {
    return
  }
  const event = normalizeRawDanmakuPacket(packet, roomId)
  if (event) publish(event)
}

function publishEvent(
  event: DanmakuEventModel,
  set: (update: (state: DanmakuClientState) => Partial<DanmakuClientState>) => void,
) {
  if (emitter.emit(event)) {
    set((state) => ({ recentEvents: [event, ...state.recentEvents].slice(0, 200) }))
  }
}

export const danmakuClientStore = createStore<DanmakuClientState>((set, get) => ({
  phase: 'stopped',
  mode: 'openlive',
  roomId: null,
  serverUrl: '',
  error: '',
  reconnectCount: 0,
  recentEvents: [],

  async start(preferredMode) {
    const mode = preferredMode ?? settingsStore.getState().settings.fetcherType
    const auth = desktopAuthStore.getState()
    const account = auth.account
    if (!account) {
      return { success: false, message: '请先登录 VTsuru 账号' }
    }

    get().stop()
    set({ phase: 'connecting', mode, error: '' })

    if (auth.isDemoMode) {
      const demoRoom = account.biliRoomId || 223344
      set({
        phase: 'connected',
        roomId: demoRoom,
        serverUrl: 'wss://demo-danmaku.vtsuru.local/sub',
        error: '',
      })
      demoTimer = setInterval(() => {
        if (Math.random() < 0.45) {
          get().emitDemoEvent('danmaku')
        }
      }, 4500)
      return { success: true, message: '演示弹幕流已启动' }
    }

    const abort = new AbortController()
    let session: ReturnType<typeof connectDanmaku> | null = null
    let openliveHeartbeat: number | null = null
    let unsubRaw: (() => void) | null = null

    activeCleanup = () => {
      unsubRaw?.()
      abort.abort()
      if (openliveHeartbeat !== null) {
        clearWorkerInterval(openliveHeartbeat)
        openliveHeartbeat = null
      }
      session?.stop()
    }

    const bindSession = (
      s: ReturnType<typeof connectDanmaku>,
      roomId: number,
      serverUrl: string,
    ) => {
      session = s
      unsubRaw = s.onRaw((rawText) =>
        ingestPacket(rawText, roomId, (event) => publishEvent(event, set)),
      )
      const listenerOptions = { signal: abort.signal }
      s.socket.addEventListener(
        'live',
        () => {
          set({ phase: 'connected', roomId, serverUrl, error: '' })
        },
        listenerOptions,
      )
      s.socket.addEventListener(
        'close',
        () => {
          if (get().phase !== 'connected') return
          set({ phase: 'connecting', error: '弹幕连接已断开，正在重连' })
        },
        listenerOptions,
      )
      return s.start(abort.signal)
    }

    try {
      const targetRoomId = account.biliRoomId
      if (mode === 'direct') {
        const mainAcc = biliAccountStore.getState().getMainAccount()
        if (!mainAcc?.isValid) {
          if (settingsStore.getState().settings.fallbackToOpenLive) {
            set({ mode: 'openlive' })
          } else {
            throw new Error('直连模式需要有效的 B 站主号 Cookie')
          }
        } else if (targetRoomId > 0) {
          const [keyInfo, buvid] = await Promise.all([
            fetchBiliRoomKey(targetRoomId, mainAcc.cookie),
            fetchBiliBuvid(mainAcc.cookie),
          ])
          if (!keyInfo) {
            throw new Error('获取直播间弹幕服务器密钥失败')
          }
          const address = `wss://${keyInfo.host}:${keyInfo.port}/sub`
          const directSession = connectDanmaku({
            type: 'direct',
            roomId: targetRoomId,
            token: keyInfo.token,
            buvid,
            uid: mainAcc.mid,
            address,
          })
          const res = await bindSession(directSession, targetRoomId, address)
          if (!res.success) throw new Error(res.message)
          return { success: true, message: '直连弹幕已连接' }
        }
      }

      const startData = unwrapOk(
        await postApiOpenLiveStartInternal({ signal: abort.signal }),
        '启动开放平台场次失败',
      )
      const authBodyRaw = startData?.websocket_info?.auth_body
      const address = startData?.websocket_info?.wss_link?.[0]
      const roomId = startData?.anchor_info?.room_id ?? targetRoomId
      if (!authBodyRaw || !address || !roomId) {
        throw new Error('开放平台未返回有效的弹幕 WS 地址')
      }

      const openSession = connectDanmaku({
        type: 'openlive',
        roomId,
        authBody: JSON.parse(authBodyRaw),
        address,
      })
      const res = await bindSession(openSession, roomId, address)
      if (!res.success) throw new Error(res.message)

      openliveHeartbeat = setWorkerInterval(() => {
        void getApiOpenLiveHeartbeatInternal({ signal: abort.signal }).catch(() => {})
      }, 15_000)

      return { success: true, message: '开放平台弹幕已连接' }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '弹幕连接失败'
      get().stop()
      set({ phase: 'error', error: msg })
      return { success: false, message: msg }
    }
  },

  stop() {
    if (demoTimer) {
      clearInterval(demoTimer)
      demoTimer = null
    }
    const fn = activeCleanup
    activeCleanup = null
    fn?.()
    set({ phase: 'stopped', serverUrl: '' })
  },

  onRawPacket(listener) {
    rawListeners.add(listener)
    return () => rawListeners.delete(listener)
  },

  onEvent(listener) {
    return emitter.on('*', listener)
  },

  emitDemoEvent(kind = 'danmaku') {
    const seq = demoSeq++
    const roomId = get().roomId ?? 223344
    const names = ['夜风', '青柠气泡', '北极星', '小满', '阿橘']
    const msgs = ['打卡签到！', '今天唱得真好听', '点歌 青花瓷', '66666', '老板大气~']
    const uname = names[seq % names.length] ?? '夜风'
    const uid = 100000 + (seq % names.length)

    if (kind === 'enter' || kind === 'follow') {
      ingestPacket(
        JSON.stringify({
          cmd: 'INTERACT_WORD',
          data: {
            uid,
            uname,
            msg_type: kind === 'follow' ? 2 : 1,
            timestamp: Math.floor(Date.now() / 1000),
          },
        }),
        roomId,
        (event) => publishEvent(event, set),
      )
      return
    }

    const event: DanmakuEventModel =
      kind === 'gift'
        ? {
            id: `demo-${Date.now()}-${seq}`,
            kind: 'gift',
            uid,
            uname,
            guardLevel: 0,
            giftName: '小花花',
            num: 5,
            price: 5,
            timestamp: Date.now(),
            roomId,
            fansMedalLevel: 12,
            fansMedalName: '星汐',
            fansMedalWearing: true,
          }
        : kind === 'sc'
          ? {
              id: `demo-${Date.now()}-${seq}`,
              kind: 'sc',
              uid,
              uname,
              msg: '支持主播继续加油！',
              price: 30,
              timestamp: Date.now(),
              roomId,
              fansMedalLevel: 18,
              fansMedalName: '星汐',
              fansMedalWearing: true,
              guardLevel: 3,
            }
          : kind === 'guard'
            ? {
                id: `demo-${Date.now()}-${seq}`,
                kind: 'guard',
                uid,
                uname,
                msg: '舰长',
                giftName: '舰长',
                num: 1,
                price: 138,
                guardLevel: 3,
                timestamp: Date.now(),
                roomId,
              }
            : {
                id: `demo-${Date.now()}-${seq}`,
                kind: 'danmaku',
                uid,
                uname,
                msg: msgs[seq % msgs.length] ?? '你好呀',
                timestamp: Date.now(),
                roomId,
                fansMedalLevel: seq % 15,
                fansMedalName: '星汐',
                fansMedalWearing: seq % 2 === 0,
                guardLevel: seq % 5 === 0 ? 3 : 0,
              }

    const rawObj = {
      cmd:
        event.kind === 'gift'
          ? 'SEND_GIFT'
          : event.kind === 'sc'
            ? 'SUPER_CHAT_MESSAGE'
            : event.kind === 'guard'
              ? 'GUARD_BUY'
              : 'DANMU_MSG',
      data: event,
    }
    const rawText = JSON.stringify(rawObj)
    for (const fn of rawListeners) fn(rawText)
    publishEvent(event, set)
  },
}))

export function useDanmakuClientStore<T>(selector: (state: DanmakuClientState) => T): T {
  return useStore(danmakuClientStore, selector)
}
