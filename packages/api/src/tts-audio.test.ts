import { afterEach, expect, it, vi } from 'vitest'

import { postApiTtsSynthesize } from './generated/tts/tts'
import { synthesizeHostedSpeech } from './tts-audio'

vi.mock('./generated/tts/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./generated/tts/tts')>()),
  postApiTtsSynthesize: vi.fn(),
}))

afterEach(() => vi.resetAllMocks())

it('keeps Azure voice, locale, pitch, rate and text in the streaming URL', async () => {
  const result = await synthesizeHostedSpeech(
    {
      provider: 'azure',
      text: '中 & +',
      voice: 'ja-JP-Test',
      language: 'ja-JP',
      rate: 1.2,
      pitch: 0.9,
    },
    'fixture-token',
  )
  if (result.kind !== 'url') throw new Error('Expected a streaming URL')
  const url = new URL(result.url)
  expect(url.pathname).toBe('/api/tts/azure')
  expect(Object.fromEntries(url.searchParams)).toEqual({
    text: '中 & +',
    voice: 'ja-JP-Test',
    language: 'ja-JP',
    rate: '1.2',
    pitch: '0.9',
    streaming: 'true',
    token: 'fixture-token',
  })
})

it('propagates user cancellation to the active synthesis request', async () => {
  vi.mocked(postApiTtsSynthesize).mockImplementation(
    (_request, options) =>
      new Promise((_, reject) => {
        options?.signal?.addEventListener('abort', () => reject(options.signal?.reason), {
          once: true,
        })
      }),
  )
  const controller = new AbortController()
  const pending = synthesizeHostedSpeech(
    { provider: 'grok-tts', text: 'test', voice: '', rate: 1.2, pitch: 0.9 },
    'fixture-token',
    controller.signal,
  )
  expect(postApiTtsSynthesize).toHaveBeenCalledWith(
    {
      provider: 'grok-tts',
      text: 'test',
      voice: 'eve',
      language: 'zh',
      rate: 1.2,
      pitch: 1,
      streaming: false,
    },
    {
      headers: { Authorization: 'Bearer fixture-token' },
      signal: expect.any(AbortSignal),
    },
  )
  const finished = expect(pending).rejects.toThrow('skipped')
  controller.abort(new Error('skipped'))
  await finished
})
