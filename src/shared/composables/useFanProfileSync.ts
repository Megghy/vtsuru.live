import { onScopeDispose } from 'vue'

export interface FanProfileSyncEvent {
  type: 'updated' | 'batch' | 'settings'
  canonicalOUId?: string
  timestamp: number
}

const CHANNEL_NAME = 'vtsuru:fan-profiles-sync'

let sharedChannel: BroadcastChannel | null = null

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null
  }
  if (!sharedChannel) {
    sharedChannel = new BroadcastChannel(CHANNEL_NAME)
  }
  return sharedChannel
}

export function broadcastFanProfileSync(type: FanProfileSyncEvent['type'] = 'updated', canonicalOUId?: string) {
  const ch = getChannel()
  if (!ch) return
  const payload: FanProfileSyncEvent = {
    type,
    canonicalOUId,
    timestamp: Date.now(),
  }
  ch.postMessage(payload)
}

export function useFanProfileSyncListener(onSync: (event: FanProfileSyncEvent) => void) {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return
  }
  const ch = new BroadcastChannel(CHANNEL_NAME)
  const handler = (ev: MessageEvent<FanProfileSyncEvent>) => {
    if (ev.data && typeof ev.data.timestamp === 'number') {
      onSync(ev.data)
    }
  }
  ch.addEventListener('message', handler)
  onScopeDispose(() => {
    ch.removeEventListener('message', handler)
    ch.close()
  })
}
