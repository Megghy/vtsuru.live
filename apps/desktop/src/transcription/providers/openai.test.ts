import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { OpenAITranscriptionProfile } from '../settings'
import { OpenAITranscriptionClient } from './openai'

vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: async () => Response.json({ value: 'fixture-token' }),
}))

class RealtimeSocket extends EventTarget {
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3
  static current: RealtimeSocket
  readyState = 0
  readonly send = vi.fn<(message: string) => void>()

  constructor() {
    super()
    RealtimeSocket.current = this
    queueMicrotask(() => {
      this.readyState = RealtimeSocket.OPEN
      this.dispatchEvent(new Event('open'))
    })
  }

  close() {
    this.readyState = RealtimeSocket.CLOSED
    this.dispatchEvent(new Event('close'))
  }

  receive(type: string, fields: Record<string, string | number> = {}) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type, ...fields }) }))
  }
}

const profile: OpenAITranscriptionProfile = {
  id: 'test',
  name: 'Test',
  provider: 'openai',
  model: 'gpt-4o-transcribe',
  apiKey: 'fixture-key',
  baseUrl: 'wss://realtime.test/v1/realtime',
  language: 'zh',
  hotwords: [],
}

beforeEach(() => vi.stubGlobal('WebSocket', RealtimeSocket))
afterEach(() => vi.unstubAllGlobals())

it('keeps the socket open until the final manual commit is acknowledged and transcribed', async () => {
  const onFinal = vi.fn()
  const client = new OpenAITranscriptionClient(profile, {
    onFinal,
    onError: vi.fn(),
    onPartial: vi.fn(),
  })
  await client.connect()
  const socket = RealtimeSocket.current
  socket.receive('input_audio_buffer.speech_started', { audio_start_ms: 10, item_id: 'first' })
  socket.receive('input_audio_buffer.speech_stopped', { audio_end_ms: 650, item_id: 'first' })
  socket.receive('input_audio_buffer.committed', { item_id: 'first' })
  client.sendAudio(new Uint8Array(19_200))
  const finished = client.finish()
  expect(socket.send).toHaveBeenLastCalledWith(
    JSON.stringify({ type: 'input_audio_buffer.commit' }),
  )
  socket.receive('conversation.item.input_audio_transcription.completed', {
    item_id: 'first',
    transcript: 'first',
  })
  await Promise.resolve()
  expect(socket.readyState).toBe(RealtimeSocket.OPEN)

  socket.receive('input_audio_buffer.committed', { item_id: 'tail' })
  socket.receive('conversation.item.input_audio_transcription.completed', {
    item_id: 'tail',
    transcript: 'tail',
  })
  await finished
  expect(onFinal.mock.calls.map(([result]) => result.text)).toEqual(['first', 'tail'])
  expect(socket.readyState).toBe(RealtimeSocket.CLOSED)
})
