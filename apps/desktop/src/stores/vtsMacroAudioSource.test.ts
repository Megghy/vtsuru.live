// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'

import { pickVtsMacroAudio, resolveVtsMacroAudio } from './vtsMacroAudioSource'

const { open, invoke, read, write, isTauri } = vi.hoisted(() => ({
  open: vi.fn(),
  invoke: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
  isTauri: vi.fn(),
}))

vi.mock('@tauri-apps/plugin-dialog', () => ({ open }))
vi.mock('../tauri/runtime', () => ({ strictInvoke: invoke, isTauriRuntime: isTauri }))
vi.mock('../tauri/storage', () => ({ desktopKvGet: read, desktopKvSet: write }))

const playbackUrl = 'http://127.0.0.1/sound'

beforeEach(() => {
  vi.resetAllMocks()
  isTauri.mockReturnValue(true)
})

it.each([
  ['C:\\', '\\\\?\\C:\\', 'c:/Pack/INTRO.wav', 'Pack/intro.wav'],
  [
    '\\\\Server\\Share\\Pack',
    '\\\\?\\UNC\\Server\\Share\\Pack',
    '//SERVER/share/pack/intro.wav',
    'intro.wav',
  ],
])(
  'resolves %s against the canonical directory from Tauri',
  async (root, canonical, path, relativePath) => {
    read.mockResolvedValue([root])
    invoke.mockResolvedValueOnce([{ dirRoot: canonical, relativePath, fileId: 'sound-id' }])
    invoke.mockResolvedValueOnce(playbackUrl)

    await expect(resolveVtsMacroAudio(path)).resolves.toBe(playbackUrl)
    const scope = invoke.mock.calls[0]?.[1].scope
    expect(scope).toMatch(/^vts-sfx-[0-9a-f]{24}$/)
    expect(invoke).toHaveBeenNthCalledWith(1, 'host_scan_authorized_dirs', {
      scope,
      dirs: [root],
      extensions: expect.arrayContaining(['wav']),
      withFingerprint: false,
    })
    expect(invoke).toHaveBeenNthCalledWith(2, 'host_resolve_authorized_file_url', {
      scope,
      fileId: 'sound-id',
    })
  },
)

it('indexes only the deepest authorized root for an absolute path', async () => {
  const root = 'C:/Music/Pack'
  read.mockResolvedValue(['C:/Music', root])
  invoke.mockResolvedValueOnce([{ dirRoot: root, relativePath: 'intro.wav', fileId: 'same-id' }])
  invoke.mockResolvedValueOnce(playbackUrl)

  await expect(resolveVtsMacroAudio(`${root}/intro.wav`)).resolves.toBe(playbackUrl)
  expect(invoke).toHaveBeenCalledTimes(2)
  expect(invoke).toHaveBeenCalledWith(
    'host_scan_authorized_dirs',
    expect.objectContaining({ dirs: [root] }),
  )
})

it('rejects ambiguous legacy paths without resolving a colliding native file ID', async () => {
  const roots = ['C:/Music', 'D:/Music']
  read.mockResolvedValue(roots)
  invoke.mockImplementation(async (_command, { dirs }) => [
    { dirRoot: dirs[0], relativePath: 'intro.wav', fileId: 'same-id' },
  ])

  await expect(resolveVtsMacroAudio('INTRO.WAV')).rejects.toThrow('找不到唯一的音效文件')
  expect(invoke).toHaveBeenCalledTimes(2)
  expect(new Set(invoke.mock.calls.map(([, { scope }]) => scope)).size).toBe(2)
  expect(invoke.mock.calls.every(([command]) => command === 'host_scan_authorized_dirs')).toBe(true)
})

it('does not index paths outside an authorized root or send remote URLs to Tauri', async () => {
  read.mockResolvedValue(['C:/Music'])
  await expect(resolveVtsMacroAudio('C:/Music-Other/intro.wav')).rejects.toThrow('请先授权')
  await expect(resolveVtsMacroAudio('https://example.com/intro.wav')).resolves.toBe(
    'https://example.com/intro.wav',
  )
  expect(invoke).not.toHaveBeenCalled()
})

it('only persists a selected directory after a file inside it is picked', async () => {
  const folder = 'C:/Music'
  const file = 'C:/Music/intro.wav'
  const canonical = '\\\\?\\C:\\Music'
  open.mockResolvedValueOnce(folder).mockResolvedValueOnce('C:/Music-Other/intro.wav')
  await expect(pickVtsMacroAudio()).rejects.toThrow('请选择授权目录内的文件')
  expect(invoke).not.toHaveBeenCalled()
  expect(write).not.toHaveBeenCalled()

  open.mockResolvedValueOnce(folder).mockResolvedValueOnce(file)
  read.mockResolvedValue([canonical])
  invoke.mockResolvedValue([canonical])
  await expect(pickVtsMacroAudio()).resolves.toBe(file)
  expect(invoke).toHaveBeenCalledWith('host_set_authorized_dirs', {
    scope: 'vts-macro-audio',
    dirs: [folder],
  })
  expect(write).toHaveBeenCalledWith('vts.macroAudioDirectories', [canonical])
})
