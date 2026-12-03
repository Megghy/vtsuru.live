import { useRouter } from '@tanstack/react-router'
import { DanmakuEventEmitter, type DanmakuEventModel } from '@vtsuru/danmaku'
import { toast } from '@vtsuru/ui'
import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'

import {
  useStudioDanmakuBridge,
  type OpenLiveAuthInfo,
  type StudioDanmakuBridgeState,
} from '../../realtime/useStudioDanmakuBridge'
import { DEMO_CODE, manualOpenLiveAuth, openLiveSearch, parseOpenLiveAuth } from './openLiveAuth'
import { openLiveScope } from './openLiveScope'

const SAMPLE_UNAMES = ['星野观众', '白雾旅人', '雾岛晴空', '夜航船长', '青空柠檬']
const SAMPLE_MSGS = ['晚上好！', '点歌 群青', '排队', '666666', '取消排队']
const DEMO_ROOM = 223344
const DEMO_SESSION = {
  game_info: { game_id: 'demo-open-live' },
  anchor_info: { room_id: DEMO_ROOM, uid: 10001, uname: '开放平台演示直播间', uface: '' },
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

interface OpenLiveSessionProps {
  auth: OpenLiveAuthInfo | null
  setAuth: (auth: OpenLiveAuthInfo | null) => void
  children: ReactNode
}

export function OpenLiveSession({ children }: { children: ReactNode }) {
  const router = useRouter()
  const search = useSyncExternalStore(
    router.history.subscribe,
    () => router.history.location.search,
  )
  const auth = useMemo(() => parseOpenLiveAuth(search), [search])
  const key = openLiveSearch(auth)

  function setAuth(nextAuth: OpenLiveAuthInfo | null) {
    const { pathname, search: currentSearch, hash, state } = router.history.location
    router.history.replace(pathname + openLiveSearch(nextAuth, currentSearch) + hash, state)
  }

  // The shared bridge retains its last handshake snapshot for the lifetime of its hook.
  return (
    <OpenLiveSessionInstance
      key={key}
      auth={auth}
      setAuth={setAuth}
    >
      {children}
    </OpenLiveSessionInstance>
  )
}

function useOpenLiveSession({ auth, setAuth }: Omit<OpenLiveSessionProps, 'children'>) {
  const isDemoPreview = auth?.Code === DEMO_CODE
  const realAuth = isDemoPreview ? null : auth
  const rawBridge = useStudioDanmakuBridge({
    autoConnect: Boolean(realAuth),
    externalAuth: realAuth,
  })
  const scope = openLiveScope(isDemoPreview, Boolean(realAuth), rawBridge)
  const { onEvent } = rawBridge
  const [events] = useState(() => new DanmakuEventEmitter(2048))
  const subscribe = useMemo(() => events.on.bind(events, '*'), [events])
  const connected = Boolean(realAuth) && rawBridge.status === 'connected'
  useLayoutEffect(() => {
    if (connected) return onEvent((event) => events.emit(event))
  }, [connected, onEvent, events])

  const bridge: StudioDanmakuBridgeState = isDemoPreview
    ? {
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
        disconnect: () => {},
        onEvent: subscribe,
      }
    : {
        ...rawBridge,
        connect: realAuth ? rawBridge.connect : async () => {},
        onEvent: subscribe,
      }

  function applyManualAuth(nextCode: string) {
    const code = nextCode.trim()
    if (code === auth?.Code) {
      if (realAuth) void bridge.connect()
      return
    }
    setAuth(code ? manualOpenLiveAuth(code) : null)
  }

  return {
    code: auth?.Code ?? '',
    hasCode: Boolean(auth),
    searchSuffix: openLiveSearch(auth),
    isDemoPreview,
    scope,
    bridge,
    emitSimulatedEvent: (partial?: Partial<DanmakuEventModel>) =>
      events.emit(createSimulatedEvent(bridge.roomId, partial)),
    applyManualAuth,
    enterDemoPreview: () => setAuth(manualOpenLiveAuth(DEMO_CODE)),
  }
}

export type OpenLiveControllerState = ReturnType<typeof useOpenLiveSession>
const SessionContext = createContext<OpenLiveControllerState | null>(null)

function OpenLiveSessionInstance({ children, ...props }: OpenLiveSessionProps) {
  const controller = useOpenLiveSession(props)
  return <SessionContext.Provider value={controller}>{children}</SessionContext.Provider>
}

export function useOpenLiveController(): OpenLiveControllerState {
  const controller = useContext(SessionContext)
  if (!controller) throw new Error('OpenLiveSession is required')
  return controller
}
