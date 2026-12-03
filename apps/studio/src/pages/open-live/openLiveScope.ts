import type { StudioDanmakuBridgeState } from '../../realtime/useStudioDanmakuBridge'

export type OpenLiveScope = 'demo' | `anchor:uid:${number}`

export function openLiveScope(
  isDemo: boolean,
  externalAuth: boolean,
  bridge: Pick<StudioDanmakuBridgeState, 'status' | 'sessionInfo'>,
): OpenLiveScope | null {
  if (isDemo) return 'demo'
  if (!externalAuth || bridge.status !== 'connected') return null
  const uid = bridge.sessionInfo?.anchor_info?.uid
  if (uid !== undefined && Number.isSafeInteger(uid) && uid > 0) return `anchor:uid:${uid}`
  return null
}
