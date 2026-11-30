type Listener = () => void

const CHANNEL_NAME = 'vtsuru:audio-coordinator'

const localListeners = new Set<Listener>()
let channel: BroadcastChannel | null = null

function ensureChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null
  }
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME)
    channel.addEventListener('message', (event) => {
      if (event.data?.type === 'karaoke-play') {
        for (const fn of localListeners) {
          fn()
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
  for (const fn of localListeners) {
    fn()
  }
}

export function onKaraokePlayStarted(handler: Listener): () => void {
  ensureChannel()
  localListeners.add(handler)
  return () => {
    localListeners.delete(handler)
  }
}
