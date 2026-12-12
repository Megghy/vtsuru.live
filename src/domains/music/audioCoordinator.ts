type Listener = () => void
type BooleanListener = (active: boolean) => void

const CHANNEL_NAME = 'vtsuru:audio-coordinator'
const INSTANCE_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

const karaokeStartListeners = new Set<Listener>()
const karaokeStopListeners = new Set<Listener>()
const liveRequestSingingListeners = new Set<BooleanListener>()
const otherMusicRequestListeners = new Set<Listener>()
let channel: BroadcastChannel | null = null
let lastLocalMusicPlayAt = 0
const activeKaraokeSenders = new Map<string, number>()
const lastKaraokeSenderAt = new Map<string, number>()
let lastLiveRequestSinging: boolean | null = null
let lastLiveRequestSingingAt = 0

function shouldYieldToRemoteClaim(remoteAt: number, remoteSenderId: string): boolean {
  if (remoteAt !== lastLocalMusicPlayAt) {
    return remoteAt > lastLocalMusicPlayAt
  }
  return remoteSenderId > INSTANCE_ID
}

function applyKaraokePlayingState(senderId: string, playing: boolean, at: number): void {
  const prevAt = lastKaraokeSenderAt.get(senderId) ?? 0
  if (at < prevAt) return
  lastKaraokeSenderAt.set(senderId, at)

  const wasAnyPlaying = activeKaraokeSenders.size > 0
  if (playing) {
    activeKaraokeSenders.set(senderId, at)
    for (const fn of karaokeStartListeners) {
      fn()
    }
  } else {
    activeKaraokeSenders.delete(senderId)
    if (wasAnyPlaying && activeKaraokeSenders.size === 0) {
      for (const fn of karaokeStopListeners) {
        fn()
      }
    }
  }
}

function applyLiveRequestSingingState(hasSinging: boolean, at: number): void {
  if (at < lastLiveRequestSingingAt) return
  lastLiveRequestSingingAt = at
  lastLiveRequestSinging = hasSinging
  for (const fn of liveRequestSingingListeners) {
    fn(hasSinging)
  }
}

function ensureChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null
  }
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME)
    channel.addEventListener('message', (event) => {
      const data = event.data
      if (!data || typeof data !== 'object') return
      const remoteAt = typeof data.at === 'number' ? data.at : Date.now()
      const senderId = typeof data.senderId === 'string' && data.senderId ? data.senderId : 'remote-anonymous'
      if (data.type === 'karaoke-play') {
        applyKaraokePlayingState(senderId, true, remoteAt)
      } else if (data.type === 'karaoke-stop') {
        applyKaraokePlayingState(senderId, false, remoteAt)
      } else if (data.type === 'live-request-singing' && typeof data.hasSinging === 'boolean') {
        applyLiveRequestSingingState(data.hasSinging, remoteAt)
      } else if (
        data.type === 'music-request-play' &&
        typeof data.senderId === 'string' &&
        data.senderId !== INSTANCE_ID
      ) {
        if (shouldYieldToRemoteClaim(remoteAt, data.senderId)) {
          for (const fn of otherMusicRequestListeners) {
            fn()
          }
        }
      }
    })
  }
  return channel
}

export function getLocalKaraokePlaying(): boolean {
  return activeKaraokeSenders.size > 0
}

export function getLocalLiveRequestSinging(): boolean | null {
  return lastLiveRequestSinging
}

export function notifyKaraokePlayStarted(senderId = INSTANCE_ID): void {
  const prevAt = lastKaraokeSenderAt.get(senderId) ?? 0
  const at = Math.max(Date.now(), prevAt)
  const ch = ensureChannel()
  if (ch) {
    ch.postMessage({ type: 'karaoke-play', senderId, at })
  }
  applyKaraokePlayingState(senderId, true, at)
}

export function notifyKaraokePlayStopped(senderId = INSTANCE_ID): void {
  const prevAt = lastKaraokeSenderAt.get(senderId) ?? 0
  const at = Math.max(Date.now(), prevAt)
  const ch = ensureChannel()
  if (ch) {
    ch.postMessage({ type: 'karaoke-stop', senderId, at })
  }
  applyKaraokePlayingState(senderId, false, at)
}

export function onKaraokePlayStarted(handler: Listener): () => void {
  ensureChannel()
  karaokeStartListeners.add(handler)
  return () => {
    karaokeStartListeners.delete(handler)
  }
}

export function onKaraokePlayStopped(handler: Listener): () => void {
  ensureChannel()
  karaokeStopListeners.add(handler)
  return () => {
    karaokeStopListeners.delete(handler)
  }
}

export function notifyLiveRequestSingingChanged(hasSinging: boolean): void {
  const at = Math.max(Date.now(), lastLiveRequestSingingAt)
  const ch = ensureChannel()
  if (ch) {
    ch.postMessage({ type: 'live-request-singing', hasSinging, senderId: INSTANCE_ID, at })
  }
  applyLiveRequestSingingState(hasSinging, at)
}

export function onLiveRequestSingingChanged(handler: BooleanListener): () => void {
  ensureChannel()
  liveRequestSingingListeners.add(handler)
  return () => {
    liveRequestSingingListeners.delete(handler)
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
