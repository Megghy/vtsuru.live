type ObsState = Record<string, unknown>

export function obsStoreTransport(userId: string, widgetId: string, channel: string, demo = false) {
  const localKey = [userId, widgetId, channel].filter(Boolean).join(':')
  const liveKey = `${userId}:${widgetId}:${channel}`
  const prefix = demo ? 'vtsuru_obs_demo_state:' : 'vtsuru_obs_state:'
  const broadcast = `${demo ? 'vtsuru:obs-demo:' : 'vtsuru:obs:'}${localKey}`
  return {
    key: JSON.stringify([demo, userId, widgetId, channel]),
    topic: `obs-store:state:${liveKey}`,
    broadcast,
    storageKey: userId || demo ? `${prefix}${localKey}` : broadcast,
    storageKeys: demo
      ? [`${prefix}${localKey}`]
      : userId
        ? [`${prefix}${localKey}`, `vtsuru:obs-store:${localKey}`]
        : [broadcast, `vtsuru:obs-store:${localKey}`],
  }
}

export function parseObsStoreData(value: unknown): ObsState | null {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as ObsState) : null
}

export function readObsStoreCache(keys: readonly string[]): ObsState | null {
  try {
    for (const key of keys) {
      const value = parseObsStoreData(localStorage.getItem(key))
      if (value) return value
    }
  } catch {
    // Storage may be blocked in browser sources.
  }
  return null
}

export function writeObsStoreCache(key: string, state: ObsState): void {
  try {
    const value = JSON.stringify(state)
    if (localStorage.getItem(key) !== value) localStorage.setItem(key, value)
  } catch {
    // Local preview can still use BroadcastChannel when storage is unavailable.
  }
}

export function broadcastObsStore(name: string, payload: unknown): void {
  try {
    const channel = new BroadcastChannel(name)
    try {
      channel.postMessage(payload)
    } finally {
      channel.close()
    }
  } catch {
    // HTTP and realtime remain available when BroadcastChannel is blocked.
  }
}

export function normalizeObsStoreUserId(raw: string): string {
  const value = raw.trim()
  const id = Number(value)
  return /^\d+$/.test(value) && id > 0 && id <= 2_147_483_647 ? String(id) : ''
}
