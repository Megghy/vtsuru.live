import { expect, it, vi } from 'vitest'

import {
  deleteApiTtsMimoVoicesCustomId,
  postApiTtsMimoPreview,
  postApiTtsMimoVoicesCustom,
  putApiTtsMimoVoicesCustomId,
} from './generated/tts/tts'
import { previewMimoCustomVoice, removeMimoCustomVoice, saveMimoCustomVoice } from './mimo-tts'

vi.mock('./generated/tts/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./generated/tts/tts')>()),
  deleteApiTtsMimoVoicesCustomId: vi.fn(),
  postApiTtsMimoPreview: vi.fn(),
  postApiTtsMimoVoicesCustom: vi.fn(),
  putApiTtsMimoVoicesCustomId: vi.fn(),
}))

it('creates, updates and deletes custom voices through the generated API', async () => {
  vi.mocked(postApiTtsMimoVoicesCustom).mockResolvedValue({
    code: 200,
    message: '',
    data: { id: 7, name: 'fixture', type: 'clone', createdAt: '' },
  })
  vi.mocked(putApiTtsMimoVoicesCustomId).mockResolvedValue({ code: 200, message: '', data: null })
  vi.mocked(deleteApiTtsMimoVoicesCustomId).mockResolvedValue({
    code: 200,
    message: '',
    data: null,
  })
  const draft = { name: 'fixture', type: 'clone' as const, directorNote: 'warm' }
  await saveMimoCustomVoice(draft)
  await saveMimoCustomVoice({ ...draft, audioFile: new File(['audio'], 'fixture.wav') }, 7)
  await removeMimoCustomVoice(7)
  expect(postApiTtsMimoVoicesCustom).toHaveBeenCalledWith(draft)
  expect(putApiTtsMimoVoicesCustomId).toHaveBeenCalledWith(
    7,
    expect.objectContaining({ audioFile: expect.any(File) }),
  )
  expect(deleteApiTtsMimoVoicesCustomId).toHaveBeenCalledWith(7)
})

it('previews a managed custom voice through the multipart endpoint', async () => {
  vi.mocked(postApiTtsMimoPreview).mockResolvedValue(new Blob(['audio']))
  const result = await previewMimoCustomVoice(
    '试听',
    {
      name: 'fixture',
      type: 'design',
      description: 'clear',
      directorNote: 'warm',
    },
    { apiKey: '' },
  )
  expect(result).toBeInstanceOf(Blob)
  expect(postApiTtsMimoPreview).toHaveBeenCalledWith(
    expect.objectContaining({ text: '试听', type: 'design', description: 'clear' }),
    expect.anything(),
  )
})
