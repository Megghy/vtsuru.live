import { DEFAULT_OPENAI_TTS } from '@vtsuru/shared'
import { afterEach, expect, it, vi } from 'vitest'

import { synthesizeOpenAiTts } from './openai-tts'

afterEach(() => vi.restoreAllMocks())

it('requests an OpenAI compatible speech endpoint and carries the supplied signal', async () => {
  const fetcher = vi.fn(async () => new Response(new Uint8Array([1, 2]), { status: 200 }))
  const signal = new AbortController().signal
  const settings = {
    ...DEFAULT_OPENAI_TTS,
    baseUrl: 'https://speech.example/custom/v1/',
    apiKey: 'fixture-key',
    model: 'fixture-model',
    voice: 'custom-voice',
    format: 'wav' as const,
  }

  await synthesizeOpenAiTts('hello', settings, 1.2, { fetcher, signal })

  expect(fetcher).toHaveBeenCalledWith(
    new URL('https://speech.example/custom/v1/audio/speech'),
    expect.objectContaining({
      method: 'POST',
      signal,
      headers: { Authorization: 'Bearer fixture-key', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'fixture-model',
        input: 'hello',
        voice: 'custom-voice',
        response_format: 'wav',
        speed: 1.2,
      }),
    }),
  )
})

it('wraps raw PCM as 24 kHz WAV audio', async () => {
  const fetcher = vi.fn(async () => new Response(new Uint8Array([1, 0, 2, 0]), { status: 200 }))
  const audio = await synthesizeOpenAiTts(
    'hello',
    { ...DEFAULT_OPENAI_TTS, apiKey: 'fixture-key', format: 'pcm' },
    1,
    { fetcher },
  )
  const bytes = new DataView(await audio.arrayBuffer())

  expect(audio.type).toBe('audio/wav')
  expect(bytes.getUint32(24, true)).toBe(24_000)
  expect(bytes.getUint16(34, true)).toBe(16)
  expect(bytes.getUint32(40, true)).toBe(4)
})

it('surfaces API errors and rejects missing credentials', async () => {
  await expect(
    synthesizeOpenAiTts('hello', DEFAULT_OPENAI_TTS, 1, { fetcher: vi.fn() }),
  ).rejects.toThrow('请填写 OpenAI API Key')
  await expect(
    synthesizeOpenAiTts('hello', { ...DEFAULT_OPENAI_TTS, apiKey: 'fixture-key' }, 1, {
      fetcher: vi.fn(async () =>
        Response.json({ error: { message: 'invalid fixture' } }, { status: 401 }),
      ),
    }),
  ).rejects.toThrow('invalid fixture')
})

it('cancels a pending synthesis request', async () => {
  const controller = new AbortController()
  const fetcher = vi.fn<typeof fetch>(
    (_url, init) =>
      new Promise((_, reject) => {
        const signal = init?.signal
        signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
      }),
  )
  const pending = synthesizeOpenAiTts(
    'hello',
    { ...DEFAULT_OPENAI_TTS, apiKey: 'fixture-key' },
    1,
    {
      fetcher,
      signal: controller.signal,
    },
  )
  const finished = expect(pending).rejects.toThrow('skipped')
  controller.abort(new Error('skipped'))
  await finished
})
