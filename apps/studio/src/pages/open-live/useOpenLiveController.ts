import { DanmakuEventEmitter, type DanmakuEventModel } from '@vtsuru/danmaku'
import { toast } from '@vtsuru/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import {
  useStudioDanmakuBridge,
  type OpenLiveAuthInfo,
  type StudioDanmakuBridgeState,
} from '../../realtime/useStudioDanmakuBridge'

const DEMO_CODE = 'DEMO-OPEN-LIVE-CODE'

function getParamCI(sp: URLSearchParams, ...names: string[]): string {
  for (const name of names) {
    const direct = sp.get(name)
    if (direct && direct.trim()) return direct.trim()
  }
  for (const [key, val] of sp.entries()) {
    const lower = key.toLowerCase()
    if (names.some((n) => n.toLowerCase() === lower) && val.trim()) {
      return val.trim()
    }
  }
  return ''
}

function parseOpenLiveAuthFromLocation(): OpenLiveAuthInfo | null {
  if (typeof window === 'undefined') return null
  const sp = new URLSearchParams(window.location.search)
  const code = getParamCI(sp, 'Code', 'code')
  if (!code) return null
  const mid = getParamCI(sp, 'Mid', 'mid')
  const caller = getParamCI(sp, 'Caller', 'caller')
  const codeSign = getParamCI(sp, 'CodeSign', 'codeSign')
  const timestamp = getParamCI(sp, 'Timestamp', 'timestamp')
  return {
    Code: code,
    Mid: mid,
    Caller: caller,
    CodeSign: codeSign,
    Timestamp: timestamp,
  }
}

function buildOpenLiveSearchSuffix(auth: OpenLiveAuthInfo | null): string {
  if (!auth?.Code) return ''
  const sp = new URLSearchParams()
  sp.set('Code', auth.Code)
  if (auth.Mid) sp.set('Mid', auth.Mid)
  if (auth.Caller) sp.set('Caller', auth.Caller)
  if (auth.CodeSign) sp.set('CodeSign', auth.CodeSign)
  if (auth.Timestamp) sp.set('Timestamp', auth.Timestamp)
  return `?${sp.toString()}`
}

function syncUrlParams(nextAuth: OpenLiveAuthInfo | null) {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  for (const k of ['Code', 'code', 'Mid', 'mid', 'Caller', 'caller', 'CodeSign', 'Timestamp']) {
    url.searchParams.delete(k)
  }
  if (nextAuth?.Code) {
    url.searchParams.set('Code', nextAuth.Code)
    if (nextAuth.Mid) url.searchParams.set('Mid', nextAuth.Mid)
    if (nextAuth.Caller) url.searchParams.set('Caller', nextAuth.Caller)
    if (nextAuth.CodeSign) url.searchParams.set('CodeSign', nextAuth.CodeSign)
    if (nextAuth.Timestamp) url.searchParams.set('Timestamp', nextAuth.Timestamp)
  }
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
}

const SAMPLE_UNAMES = ['星野观众', '白雾旅人', '雾岛晴空', '夜航船长', '青空柠檬']
const SAMPLE_MSGS = ['晚上好！', '点歌 群青', '排队', '666666', '取消排队']
const DEMO_ROOM = 223344
const DEMO_SESSION = {
  game_info: { game_id: 'demo-open-live' },
  anchor_info: { room_id: DEMO_ROOM, uid: 10001, uname: '开放平台演示直播间', uface: '' },
}

function createOpenLiveSession() {
  const store = createStore<{ auth: OpenLiveAuthInfo | null }>(() => ({
    auth: parseOpenLiveAuthFromLocation(),
  }))
  const events = new DanmakuEventEmitter(2048)
  function setAuth(auth: OpenLiveAuthInfo | null) {
    store.setState({ auth })
    syncUrlParams(auth)
  }
  function applyManualAuth(nextCode: string) {
    const Code = nextCode.trim()
    const { auth } = store.getState()
    const { Mid = '', Caller = '', CodeSign = '', Timestamp = '' } = auth ?? {}
    setAuth(Code ? { Code, Mid, Caller, CodeSign, Timestamp } : null)
  }
  return {
    store,
    applyManualAuth,
    enterDemoPreview: () =>
      setAuth({ Code: DEMO_CODE, Mid: '', Caller: 'demo', CodeSign: '', Timestamp: '' }),
    forward: (event: DanmakuEventModel) => events.emit(event),
    onEvent: (handler: (event: DanmakuEventModel) => void) => events.on('*', handler),
  }
}

function createSimulatedEvent(
  roomId: number | null,
  partial?: Partial<DanmakuEventModel>,
): DanmakuEventModel {
  const idx = Math.floor(Math.random() * SAMPLE_UNAMES.length)
  const uname = partial?.uname ?? SAMPLE_UNAMES[idx]!
  return {
    id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'danmaku',
    roomId: roomId || DEMO_ROOM,
    timestamp: Date.now(),
    uid: 100000 + Math.floor(Math.random() * 900000),
    openId: `open-sim-${uname}`,
    uname,
    uface: '',
    guardLevel: (idx % 4) as 0 | 1 | 2 | 3,
    fansMedalLevel: 10 + idx * 3,
    fansMedalName: '璃音',
    fansMedalWearing: true,
    msg: partial?.msg ?? SAMPLE_MSGS[idx % SAMPLE_MSGS.length]!,
    ...partial,
  }
}

export type OpenLiveControllerState = ReturnType<typeof useOpenLiveController>

export function useOpenLiveController() {
  const [session] = useState(createOpenLiveSession)
  const auth = useStore(session.store, (state) => state.auth)
  const isDemoPreview = auth?.Code === DEMO_CODE
  const realAuth = isDemoPreview ? null : auth
  const rawBridge = useStudioDanmakuBridge({
    autoConnect: Boolean(realAuth?.Code),
    externalAuth: realAuth,
  })
  const { onEvent, roomId } = rawBridge
  useEffect(() => onEvent(session.forward), [onEvent, session])
  const emitSimulatedEvent = useCallback(
    (partial?: Partial<DanmakuEventModel>) => {
      const event = createSimulatedEvent(roomId, partial)
      session.forward(event)
      return event
    },
    [roomId, session],
  )

  const bridge = useMemo<StudioDanmakuBridgeState>(() => {
    if (!isDemoPreview) return { ...rawBridge, onEvent: session.onEvent }
    return {
      status: 'connected',
      roomId: DEMO_ROOM,
      anchorName: DEMO_SESSION.anchor_info.uname,
      anchorAvatar: '',
      gameId: DEMO_SESSION.game_info.game_id,
      sessionInfo: DEMO_SESSION,
      error: '',
      isServerFetcherOnline: false,
      connect: async () => {
        toast.success('本地演示连接已就绪')
      },
      // The demo remains selected for as long as its code is in the URL.
      disconnect: () => {},
      onEvent: session.onEvent,
    }
  }, [isDemoPreview, rawBridge, session])

  return {
    code: auth?.Code ?? '',
    hasCode: Boolean(auth?.Code.trim()),
    searchSuffix: buildOpenLiveSearchSuffix(auth),
    isDemoPreview,
    bridge,
    emitSimulatedEvent,
    applyManualAuth: session.applyManualAuth,
    enterDemoPreview: session.enterDemoPreview,
  }
}
