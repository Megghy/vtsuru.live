import { patchObsStoreRuntime, updateObsStoreState } from '@vtsuru/live-dashboard'

import { startArchive } from './archive'
import { openPipeline } from './pipeline'
import { type TranscriptionProfile } from './settings'
import type { ProviderTranscript } from './types'

export type TranscriptionPhase =
  | 'idle'
  | 'resolving_stream'
  | 'connecting_provider'
  | 'starting_ffmpeg'
  | 'running'
  | 'reconnecting'
  | 'stopping'
  | 'error'

export interface TranscriptLine {
  id: string
  text: string
  startedAt: number
  endedAt: number
}

interface SessionOptions {
  profile: TranscriptionProfile
  roomId: number
  obsChannel?: string
  onPhase: (phase: TranscriptionPhase) => void
  onStderr: (line: string) => void
  onLine: (line: TranscriptLine) => void
  onPartial: (text: string) => void
  onUploaded: (count: number) => void
  onError: (error: unknown) => void
  onArchiveError: (message: string) => void
  onObsError: (message: string) => void
  onFatal: (error: Error) => void
}

export function createSession(options: SessionOptions) {
  const abort = new AbortController()
  const openedAt = Date.now()
  const recent: { text: string; ts: number }[] = []
  let partialText = ''
  let archive: Awaited<ReturnType<typeof startArchive>> | undefined
  let close: Awaited<ReturnType<typeof openPipeline>> | undefined
  let reconnect: Promise<void> | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let obsTimer: ReturnType<typeof setTimeout> | undefined
  let obsWrite: Promise<void> | undefined
  let obsDirty = false
  let lastEnd = 0
  let nextLine = 0

  function scheduleSubtitle() {
    const channel = options.obsChannel
    if (!channel || abort.signal.aborted) return
    obsDirty = true
    if (obsTimer || obsWrite) return
    obsTimer = setTimeout(() => {
      obsTimer = undefined
      obsDirty = false
      obsWrite = writeSubtitle(channel).finally(() => {
        obsWrite = undefined
        if (obsDirty) scheduleSubtitle()
      })
    }, 250)
  }

  async function writeSubtitle(channel: string) {
    const patch = { lines: [...recent], partialText, updatedAt: Date.now() }
    try {
      await updateObsStoreState('subtitle', channel, (state) => patchObsStoreRuntime(state, patch))
      options.onObsError('')
    } catch (error) {
      options.onObsError(String(error))
    }
  }

  function onFinal(result: ProviderTranscript, offset: number) {
    const text = result.text.trim()
    if (!text) return
    const start = Math.max(
      0,
      Math.round(result.startMs == null ? lastEnd : offset + result.startMs),
    )
    const end = Math.max(start, Math.round(result.endMs == null ? start : offset + result.endMs))
    lastEnd = Math.max(lastEnd, end)
    partialText = ''
    options.onPartial('')
    options.onLine({
      id: String(nextLine++),
      text,
      startedAt: openedAt + start,
      endedAt: openedAt + end,
    })
    recent.push({ text, ts: Date.now() })
    if (recent.length > 6) recent.shift()
    scheduleSubtitle()
    try {
      archive?.enqueue(text, start, end, result.speaker)
    } catch (error) {
      options.onFatal(new Error(String(error)))
    }
  }

  async function connect() {
    const offset = Date.now() - openedAt
    const seen = new Set<string>()
    close = await openPipeline({
      ...options,
      signal: abort.signal,
      onPartial({ text }) {
        partialText = text
        options.onPartial(text)
        scheduleSubtitle()
      },
      onFinal(result) {
        if (seen.has(result.id)) return
        seen.add(result.id)
        onFinal(result, offset)
      },
      onError(error) {
        if (reconnect || abort.signal.aborted) return
        reconnect = recover(error).finally(() => {
          reconnect = undefined
        })
      },
    })
    options.onPhase('running')
  }

  async function recover(cause: Error) {
    try {
      options.onPhase('reconnecting')
      await close?.()
      close = undefined
      for (let attempt = 0; attempt < 3; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 2_000))
        if (abort.signal.aborted) return
        try {
          await connect()
          return
        } catch (error) {
          options.onError(error)
        }
      }
      if (!abort.signal.aborted) options.onFatal(cause)
    } catch (error) {
      if (!abort.signal.aborted) options.onFatal(new Error('无法恢复转写连接', { cause: error }))
    }
  }

  return {
    cancel: () => abort.abort(),
    async start() {
      archive = await startArchive(options.profile, options.onUploaded)
      abort.signal.throwIfAborted()
      await connect()
      timer = setInterval(() => {
        void archive?.flush().then(
          () => options.onArchiveError(''),
          (error: unknown) => options.onArchiveError(String(error)),
        )
      }, 2_000)
    },
    async finish() {
      clearInterval(timer)
      clearTimeout(obsTimer)
      await reconnect
      const finishPipeline = close
      close = undefined
      try {
        await finishPipeline?.()
      } finally {
        const { obsChannel } = options
        if (finishPipeline && obsChannel) {
          partialText = ''
          await obsWrite
          await writeSubtitle(obsChannel)
        }
        await archive?.finish()
        archive = undefined
      }
    },
  }
}
