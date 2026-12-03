import type { StudioDanmakuBridgeState } from '../../realtime/useStudioDanmakuBridge'

export type OpenLiveScope = 'demo' | `anchor:uid:${number}` | `anchor:open-id:${string}`

export function openLiveScope(
  isDemo: boolean,
  externalAuth: boolean,
  bridge: Pick<StudioDanmakuBridgeState, 'status' | 'sessionInfo'>,
): OpenLiveScope | null {
  if (isDemo) return 'demo'
  if (!externalAuth || bridge.status !== 'connected') return null
  const anchor = bridge.sessionInfo?.anchor_info
  const uid = anchor?.uid
  if (uid !== undefined && Number.isSafeInteger(uid) && uid > 0) return `anchor:uid:${uid}`
  const openId = anchor?.open_id
  if (typeof openId === 'string' && openId.trim()) {
    return `anchor:open-id:${encodeURIComponent(openId.trim())}`
  }
  return null
}
