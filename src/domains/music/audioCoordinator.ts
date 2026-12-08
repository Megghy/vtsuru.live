type Listener = () => void

const CHANNEL_NAME = 'vtsuru:audio-coordinator'
const INSTANCE_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

const karaokeListeners = new Set<Listener>()
const otherMusicRequestListeners = new Set<Listener>()
let channel: BroadcastChannel | null = null
let lastLocalMusicPlayAt = 0

function shouldYieldToRemoteClaim(remoteAt: number, remoteSenderId: string): boolean {
  if (remoteAt !== lastLocalMusicPlayAt) {
    return remoteAt > lastLocalMusicPlayAt
  }
  return remoteSenderId > INSTANCE_ID
}

function ensureChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null
  }
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME)
    channel.addEventListener('message', (event) => {
      if (event.data?.type === 'karaoke-play') {
        for (const fn of karaokeListeners) {
          fn()
        }
      } else if (
        event.data?.type === 'music-request-play' &&
        typeof event.data.senderId === 'string' &&
        event.data.senderId !== INSTANCE_ID
      ) {
        const remoteAt = typeof event.data.at === 'number' ? event.data.at : Date.now()
        if (shouldYieldToRemoteClaim(remoteAt, event.data.senderId)) {
          for (const fn of otherMusicRequestListeners) {
            fn()
          }
        }
      }
    })
  }
  return channel
}

export function notifyKaraokePlayStarted(): void {
  const ch = ensureChannel()
  if (ch) {
    ch.postMessage({ type: 'karaoke-play', at: Date.now() })
  }
  for (const fn of karaokeListeners) {
    fn()
  }
}

export function onKaraokePlayStarted(handler: Listener): () => void {
  ensureChannel()
  karaokeListeners.add(handler)
  return () => {
    karaokeListeners.delete(handler)
  }
}

export function notifyMusicRequestPlayStarted(): void {
  lastLocalMusicPlayAt = Date.now()
  const ch = ensureChannel()
  if (ch) {
    ch.postMessage({ type: 'music-request-play', senderId: INSTANCE_ID, at: lastLocalMusicPlayAt })
  }
}

export function onOtherMusicRequestPlayStarted(handler: Listener): () => void {
  ensureChannel()
  otherMusicRequestListeners.add(handler)
  return () => {
    otherMusicRequestListeners.delete(handler)
  }
}
