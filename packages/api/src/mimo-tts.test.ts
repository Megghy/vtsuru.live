import { DEFAULT_MIMO_TTS } from '@vtsuru/shared'
import { expect, it, vi } from 'vitest'

import { synthesizeMimoTts } from './mimo-tts'

it('keeps hosted preset and custom request parameters separate', async () => {
  const preset = await synthesizeMimoTts(
    '测试 & 试听',
    { ...DEFAULT_MIMO_TTS, mimoStyleTag: '<开心>' },
    { accountToken: 'fixture' },
  )
  const custom = await synthesizeMimoTts(
    '测试 & 试听',
    { ...DEFAULT_MIMO_TTS, mimoVoice: 'custom:7', mimoStyleTag: '<开心>' },
    { accountToken: 'fixture' },
  )
  if (preset.kind !== 'url' || custom.kind !== 'url') throw new Error('Expected hosted audio URLs')
  const presetUrl = new URL(preset.url)
  const customUrl = new URL(custom.url)
  expect(presetUrl.pathname).toBe('/api/tts/mimo')
  expect(Object.fromEntries(presetUrl.searchParams)).toEqual({
    text: '测试 & 试听',
    voice: '冰糖',
    styleTag: '<开心>',
    token: 'fixture',
  })
  expect(customUrl.pathname).toBe('/api/tts/mimo/custom')
  expect(Object.fromEntries(customUrl.searchParams)).toEqual({
    text: '测试 & 试听',
    voiceId: '7',
    token: 'fixture',
  })
})

it('sends a reference recording and forwards cancellation to both direct requests', async () => {
  const signal = new AbortController().signal
  const audioUrl = 'https://audio.example/reference.wav'
  const fetcher = vi.fn(async (url: string, _init?: RequestInit) =>
    url === audioUrl
      ? new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'audio/wav' } })
      : Response.json({ choices: [{ message: { audio: { data: 'AQI=' } } }] }),
  )
  const result = await synthesizeMimoTts(
    '测试',
    { ...DEFAULT_MIMO_TTS, mimoVoice: 'custom:7', mimoApiKey: 'fixture' },
    {
      signal,
      fetcher,
      customVoices: [
        { id: 7, name: '音色', type: 'clone', directorNote: '低声', audioUrl, createdAt: '' },
      ],
    },
  )
  expect(fetcher).toHaveBeenNthCalledWith(1, audioUrl, { signal })
  const request = fetcher.mock.calls[1]?.[1]
  expect(request?.signal).toBe(signal)
  expect(JSON.parse(request?.body as string)).toEqual({
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [
      { role: 'user', content: '低声' },
      { role: 'assistant', content: '测试' },
    ],
    audio: { format: 'wav', voice: 'data:audio/wav;base64,AQI=' },
  })
  expect(result).toMatchObject({
    kind: 'blob',
    blob: expect.objectContaining({ size: 2, type: 'audio/wav' }),
  })
})
