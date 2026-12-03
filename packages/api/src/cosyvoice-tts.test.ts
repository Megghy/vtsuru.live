import { DEFAULT_COSYVOICE_TTS } from '@vtsuru/shared'
import { expect, it, vi } from 'vitest'

import { listCosyVoiceCustomVoices, synthesizeCosyVoiceTts } from './cosyvoice-tts'
import { postApiTtsSynthesize } from './generated/tts/tts'

vi.mock('./generated/tts/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./generated/tts/tts')>()),
  postApiTtsSynthesize: vi.fn(),
}))

it('requests and filters the DashScope custom voice catalog', async () => {
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({
      output: {
        voice_list: [
          { voice_id: 'clone-1', target_model: 'cosyvoice-v3.5-flash', status: 'OK' },
          { voice_id: 'pending', status: 'PROCESSING' },
        ],
      },
    }),
  )
  await expect(listCosyVoiceCustomVoices('fixture-key', fetcher)).resolves.toEqual([
    {
      label: 'clone-1 (cosyvoice-v3.5-flash)',
      value: 'clone-1',
      meta: { type: 'custom', status: 'OK', targetModel: 'cosyvoice-v3.5-flash' },
    },
  ])
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({
    headers: { Authorization: 'Bearer fixture-key' },
  })
})

it('synthesizes directly with model, rate, pitch and language hint', async () => {
  const fetcher = vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response('data: {"output":{"audio":{"data":"AQI="}}}\n\n'),
  )
  const signal = new AbortController().signal
  const audio = await synthesizeCosyVoiceTts(
    '试听',
    {
      ...DEFAULT_COSYVOICE_TTS,
      apiKey: 'fixture-key',
      model: 'cosyvoice-v3.5-flash',
      voice: 'clone-1',
      languageHint: 'ja',
    },
    { rate: 3, pitch: 0.1 },
    { fetcher, signal },
  )
  expect(audio).toMatchObject({ size: 2, type: 'audio/mpeg' })
  const request = fetcher.mock.calls[0]?.[1]
  expect(request?.signal).toBe(signal)
  expect(request?.headers).toMatchObject({ 'X-DashScope-SSE': 'enable' })
  expect(JSON.parse(request?.body as string)).toEqual({
    model: 'cosyvoice-v3.5-flash',
    input: {
      text: '试听',
      voice: 'clone-1',
      format: 'mp3',
      sample_rate: 24000,
      rate: 2,
      pitch: 0.5,
      language_hints: ['ja'],
    },
  })
})

it('routes managed speech through the VTsuru provider API', async () => {
  vi.mocked(postApiTtsSynthesize).mockResolvedValue(new Blob(['audio']))
  const response = await synthesizeCosyVoiceTts(
    '试听',
    DEFAULT_COSYVOICE_TTS,
    { rate: 1, pitch: 1 },
    { accountToken: 'fixture-token' },
  )
  expect(response).toBeInstanceOf(Blob)
  expect(postApiTtsSynthesize).toHaveBeenCalledWith(
    expect.objectContaining({ provider: 'cosyvoice', text: '试听', streaming: true }),
    expect.objectContaining({ headers: { Authorization: 'Bearer fixture-token' } }),
  )
})
