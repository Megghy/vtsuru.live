import { AudioFrameBuffer, pcmFrameSize } from './audio'
import { resolveBilibiliStream } from './bilibili'
import { startAudioExtraction, type FfmpegAudioJob } from './ffmpeg'
import { createProvider } from './providers'
import type { TranscriptionProfile } from './settings'
import type { TranscriptionProviderCallbacks } from './types'

interface PipelineOptions extends TranscriptionProviderCallbacks {
  profile: TranscriptionProfile
  roomId: number
  signal: AbortSignal
  onPhase: (phase: 'resolving_stream' | 'connecting_provider' | 'starting_ffmpeg') => void
  onStderr: (line: string) => void
}

export async function openPipeline(options: PipelineOptions): Promise<() => Promise<void>> {
  const { profile, roomId, signal, onPhase } = options
  onPhase('resolving_stream')
  const source = await resolveBilibiliStream(roomId)
  signal.throwIfAborted()
  onPhase('connecting_provider')
  let job: FfmpegAudioJob | undefined
  let closing = false
  let ready = false
  let fault: Error | undefined
  const onError = (error: Error) => {
    if (closing || signal.aborted) return
    if (ready) options.onError(error)
    else fault ??= error
  }
  const provider = createProvider(profile, { ...options, onError })
  const frames = new AudioFrameBuffer(pcmFrameSize(provider.sampleRate), (frame) => {
    if (signal.aborted || fault) return
    try {
      provider.sendAudio(frame)
    } catch (error) {
      onError(new Error('发送识别音频失败', { cause: error }))
    }
  })

  async function close() {
    closing = true
    job?.stdout.close()
    job?.stderr.close()
    try {
      await job?.stop()
    } finally {
      await provider.finish()
    }
  }

  try {
    await provider.connect()
    signal.throwIfAborted()
    onPhase('starting_ffmpeg')
    job = await startAudioExtraction(
      source,
      provider.sampleRate,
      (chunk) => frames.append(chunk),
      options.onStderr,
      () => onError(new Error('FFmpeg 音频流已结束')),
    )
    signal.throwIfAborted()
    if (fault) throw fault
    ready = true
    return close
  } catch (error) {
    await close()
    throw error
  }
}
