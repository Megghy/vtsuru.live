import { unwrapOk } from '@vtsuru/api'
import type { PlaybackSyncState } from '@vtsuru/api/generated'
import { postApiLiveRequestPlaybackState } from '@vtsuru/api/generated/live-request'

const pending = new Map<number, PlaybackSyncState>()
const sending = new Set<number>()

async function sendPending(userId: number, onError: (error: unknown) => void) {
  if (sending.has(userId)) return
  sending.add(userId)
  try {
    let next = pending.get(userId)
    while (next) {
      pending.delete(userId)
      try {
        // Serialize writes for each account so an older position cannot overwrite a seek.
        // oxlint-disable-next-line no-await-in-loop
        unwrapOk(await postApiLiveRequestPlaybackState(next))
      } catch (error) {
        onError(error)
      }
      next = pending.get(userId)
    }
  } finally {
    sending.delete(userId)
  }
}

export function publishKaraokeState(
  userId: number,
  state: PlaybackSyncState,
  lyrics: object | null,
  isDemoMode: boolean,
  onError: (error: unknown) => void,
) {
  const channel = new BroadcastChannel('vtsuru:playback-sync')
  channel.postMessage({ ...state, ...lyrics, userId })
  channel.close()
  if (isDemoMode) return
  pending.set(userId, state)
  void sendPending(userId, onError)
}
