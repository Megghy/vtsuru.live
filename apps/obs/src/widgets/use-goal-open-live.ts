import { unwrapOk } from '@vtsuru/api'
import { postApiAccountSelf } from '@vtsuru/api/generated/account'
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
import { useEffect, useEffectEvent } from 'react'

async function openGoalEvents(
  userId: string,
  signal: AbortSignal,
  onEvent: (event: DanmakuEventModel) => void,
) {
  const account = unwrapOk(await postApiAccountSelf({ signal }))
  if (signal.aborted || String(account?.id) !== userId) return
  const session = unwrapOk(await postApiOpenLiveStartInternal({ signal }))
  if (signal.aborted) return
  const address = session?.websocket_info?.wss_link?.[0]
  const authBody = session?.websocket_info?.auth_body
  const roomId = session?.anchor_info?.room_id ?? account.biliRoomId
  if (!address || !authBody || !roomId) return

  const emitter = new DanmakuEventEmitter()
  const unsubscribeEvents = emitter.on('*', onEvent)
  const socket = connectDanmaku({
    type: 'openlive',
    roomId,
    authBody: JSON.parse(authBody),
    address,
  })
  const unsubscribeRaw = socket.onRaw((raw) => {
    if (signal.aborted) return
    try {
      const event = normalizeRawDanmakuPacket(JSON.parse(raw), roomId)
      if (event) emitter.emit(event)
    } catch {
      // A malformed live packet should not interrupt the connection.
    }
  })
  let heartbeat: number | undefined
  const stop = () => {
    window.clearInterval(heartbeat)
    unsubscribeRaw()
    unsubscribeEvents()
    socket.stop()
  }
  signal.addEventListener('abort', stop, { once: true })
  const result = await socket.start(signal)
  if (signal.aborted) return
  if (!result.success) {
    signal.removeEventListener('abort', stop)
    stop()
    return
  }
  heartbeat = window.setInterval(() => {
    void getApiOpenLiveHeartbeatInternal({ signal }).catch(() => {})
  }, 15_000)
}

export function useGoalOpenLive(userId: string, onEvent: (event: DanmakuEventModel) => void) {
  const receive = useEffectEvent(onEvent)
  useEffect(() => {
    const abort = new AbortController()
    // The widget continues to render cloud snapshots when direct tracking is unavailable.
    void openGoalEvents(userId, abort.signal, (event) => receive(event)).catch(() => abort.abort())
    return () => abort.abort()
  }, [userId])
}
