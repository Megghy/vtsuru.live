import { webFetcherStore } from '../stores/webFetcherStore'
import { profileModel, type TranscriptionProfile } from './settings'

interface HubResult {
  Success: boolean
  Message: string
}
interface Segment {
  Sequence: number
  StartMs: number
  EndMs: number
  Text: string
  Speaker: string | null
}

function accepted<T extends HubResult>(result: T): T {
  if (!result.Success) throw new Error(result.Message)
  return result
}

function invoke<T>(method: string, ...args: unknown[]): Promise<T> {
  const fetcher = webFetcherStore.getState()
  if (!fetcher.isHubConnected()) throw new Error('EventFetcher 未连接，无法归档字幕')
  return fetcher.invokeHub<T>(method, ...args)
}

export async function startArchive(
  profile: TranscriptionProfile,
  onUploaded: (count: number) => void,
) {
  const { SessionId } = accepted(
    await invoke<HubResult & { SessionId: string }>(
      'StartTranscriptSession',
      profile.provider,
      profileModel(profile),
      profile.language,
    ),
  )
  if (!SessionId) throw new Error('服务端未返回归档会话编号')
  const pending: Segment[] = []
  let sequence = 0
  let inFlight: Promise<void> | undefined

  async function upload() {
    const batch = pending.slice(0, 100)
    const { ProcessedCount } = accepted(
      await invoke<HubResult & { ProcessedCount: number }>(
        'UploadTranscriptSegments',
        SessionId,
        batch,
      ),
    )
    if (ProcessedCount !== batch.length) throw new Error('服务端确认的字幕条数与上传批次不一致')
    pending.splice(0, batch.length)
    onUploaded(ProcessedCount)
  }

  async function flush() {
    if (inFlight) return inFlight
    if (pending.length === 0) return
    inFlight = upload().finally(() => {
      inFlight = undefined
    })
    await inFlight
  }

  return {
    id: SessionId,
    enqueue(text: string, start: number, end: number, speaker: string | undefined) {
      if (pending.length >= 10_000) throw new Error('待归档字幕已满，停止转写以保留待上传字幕')
      pending.push({
        Sequence: sequence++,
        StartMs: start,
        EndMs: end,
        Text: text,
        Speaker: speaker ?? null,
      })
    },
    flush,
    async finish() {
      while (pending.length) await flush()
      accepted(await invoke<HubResult>('EndTranscriptSession', SessionId))
    },
  }
}
