import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive, ref, type Ref } from 'vue'

import { calcPcm16Level } from '@/apps/client/services/transcription/audio'
import { resolveVtsuruModelForLanguage, type TranscriptionSettings } from '@/shared/models/transcription'

const mocks = vi.hoisted(() => {
  const storeData = new Map<string, unknown>()
  const invokeMock = vi.fn()
  const hubInvokeMock = vi.fn()
  const hubHandlers = new Map<string, Set<(...args: any[]) => void>>()
  const hubOnMock = vi.fn((event: string, handler: (...args: any[]) => void) => {
    if (!hubHandlers.has(event)) hubHandlers.set(event, new Set())
    hubHandlers.get(event)!.add(handler)
  })
  const hubOffMock = vi.fn((event: string, handler: (...args: any[]) => void) => {
    hubHandlers.get(event)?.delete(handler)
  })
  const emitHubEvent = (event: string, ...args: any[]) => {
    for (const handler of hubHandlers.get(event) ?? []) {
      handler(...args)
    }
  }
  const resolveBilibiliStreamMock = vi.fn()
  const startAudioExtractionMock = vi.fn()
  const stopStaleTranscriptionJobsMock = vi.fn()
  const isMicrophoneSupportedMock = vi.fn(() => true)
  const startMicrophoneCaptureMock = vi.fn()
  const createProviderMock = vi.fn()
  const getApiLiveCurrentMock = vi.fn()
  const isTauriMock = vi.fn(() => true)
  const clientSupportsTranscriptionMock = vi.fn(() => true)

  return {
    storeData,
    invokeMock,
    hubInvokeMock,
    hubHandlers,
    hubOnMock,
    hubOffMock,
    emitHubEvent,
    resolveBilibiliStreamMock,
    startAudioExtractionMock,
    stopStaleTranscriptionJobsMock,
    isMicrophoneSupportedMock,
    startMicrophoneCaptureMock,
    createProviderMock,
    getApiLiveCurrentMock,
    isTauriMock,
    clientSupportsTranscriptionMock,
    isLiveStreamingRef: null as unknown as Ref<boolean>,
    roomInfoRef: null as unknown as Ref<Record<string, unknown> | undefined>,
  }
})

vi.mock('@tauri-apps/api/core', () => ({
  invoke: mocks.invokeMock,
}))

vi.mock('@/shared/config', () => ({
  isTauri: mocks.isTauriMock,
}))

vi.mock('@/shared/config/clientVersion', () => ({
  clientSupportsTranscription: mocks.clientSupportsTranscriptionMock,
  TRANSCRIPTION_MIN_CLIENT_VERSION: '0.1.11',
}))

vi.mock('@/api/account', () => ({
  useAccount: () => ref({ id: 42, biliRoomId: 1294406 }),
}))

vi.mock('@/api/generated/live/live', () => ({
  getApiLiveCurrent: mocks.getApiLiveCurrentMock,
}))

vi.mock('@/api/obs-store', () => ({
  getObsSyncState: vi.fn(),
  updateObsSyncState: vi.fn(),
  ObsSyncConflict: class extends Error {},
}))

vi.mock('@/apps/client/data/info', async () => {
  const { ref: vueRef } = await vi.importActual<typeof import('vue')>('vue')
  mocks.isLiveStreamingRef = vueRef(false)
  mocks.roomInfoRef = vueRef<Record<string, unknown> | undefined>({ room_id: 1294406 })
  return {
    isLiveStreaming: mocks.isLiveStreamingRef,
    roomInfo: mocks.roomInfoRef,
  }
})

vi.mock('@/domains/danmaku/useWebFetcher', () => ({
  useWebFetcher: () =>
    reactive({
      state: 'connected',
      signalRClient: {
        invoke: mocks.hubInvokeMock,
        on: mocks.hubOnMock,
        off: mocks.hubOffMock,
      },
    }),
}))

vi.mock('@/apps/client/store/useTauriStore', () => ({
  useTauriStore: () => ({
    getTarget: <T>(key: string) => ({
      get: async () => mocks.storeData.get(key) as T | undefined,
      set: async (value: T) => {
        mocks.storeData.set(key, structuredClone(value))
      },
    }),
  }),
}))

vi.mock('@/apps/client/services/transcription/bilibili', () => ({
  resolveBilibiliStream: mocks.resolveBilibiliStreamMock,
}))

vi.mock('@/apps/client/services/transcription/ffmpeg', () => ({
  startAudioExtraction: mocks.startAudioExtractionMock,
  stopStaleTranscriptionJobs: mocks.stopStaleTranscriptionJobsMock,
}))

vi.mock('@/apps/client/services/transcription/microphone', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/apps/client/services/transcription/microphone')>()
  return {
    ...actual,
    isMicrophoneSupported: mocks.isMicrophoneSupportedMock,
    startMicrophoneCapture: mocks.startMicrophoneCaptureMock,
  }
})

vi.mock('@/apps/client/services/transcription/providers', () => ({
  createProvider: mocks.createProviderMock,
}))

import { Pcm16Resampler, probeMicrophoneDevices } from '@/apps/client/services/transcription/microphone'

import { useTranscription } from '../useTranscription'
import { useTranscriptionSettings } from '../useTranscriptionSettings'

function makeSinePcm16(samples: number, amplitude: number): Uint8Array {
  const buf = new ArrayBuffer(samples * 2)
  const view = new DataView(buf)
  for (let i = 0; i < samples; i++) {
    const sample = Math.sin((i / 32) * Math.PI * 2) * amplitude
    view.setInt16(i * 2, Math.round(sample * 32767), true)
  }
  return new Uint8Array(buf)
}

function setupDefaultHubMocks(sessionId = '11111111-1111-1111-1111-111111111111') {
  mocks.hubInvokeMock.mockImplementation(async (method: string) => {
    if (method === 'StartOrResumeTranscriptSession' || method === 'StartTranscriptSession') {
      return { Success: true, Message: 'ok', SessionId: sessionId, NextSequence: 0, TimeOffsetMs: 0, Resumed: false }
    }
    if (method === 'IssueBuiltinTranscriptToken') {
      return {
        Success: true,
        Message: 'ok',
        WsUrl: 'wss://asr.vtsuru.suki.club/v1/realtime',
        Token: 'ek_test',
        ExpiresAt: 1800000000,
      }
    }
    if (method === 'UploadTranscriptSegments') return { Success: true, Message: 'ok' }
    if (method === 'EndTranscriptSession') return { Success: true, Message: 'ok' }
    throw new Error(`unexpected hub method: ${method}`)
  })
}

describe('transcription audio utilities', () => {
  it('calculates PCM16 input level for silence and loud signal', () => {
    expect(calcPcm16Level(new Uint8Array(0))).toBe(0)
    expect(calcPcm16Level(new Uint8Array(4096))).toBe(0)

    const quiet = calcPcm16Level(makeSinePcm16(1024, 0.05))
    const loud = calcPcm16Level(makeSinePcm16(1024, 0.8))
    expect(quiet).toBeGreaterThan(0)
    expect(loud).toBeGreaterThan(quiet)
    expect(loud).toBeLessThanOrEqual(100)
  })

  it('resamples float32 audio to 16-bit PCM seamlessly across chunks', () => {
    const sameRate = new Pcm16Resampler(24_000, 24_000)
    const input = new Float32Array([0, 0.5, -0.5, 1])
    expect(sameRate.process(input).byteLength).toBe(8)

    const full = new Float32Array(4096)
    for (let i = 0; i < full.length; i++) full[i] = Math.sin(i * 0.03)

    // 48kHz -> 24kHz 分块处理应与整段处理逐字节一致
    const full48 = new Pcm16Resampler(48_000, 24_000).process(full)
    const chunked48Resampler = new Pcm16Resampler(48_000, 24_000)
    const parts48: Uint8Array[] = []
    for (let off = 0; off < full.length; off += 1024) {
      parts48.push(chunked48Resampler.process(full.subarray(off, off + 1024)))
    }
    const joined48 = new Uint8Array(parts48.reduce((sum, p) => sum + p.byteLength, 0))
    let cursor = 0
    for (const part of parts48) {
      joined48.set(part, cursor)
      cursor += part.byteLength
    }
    expect(joined48).toEqual(full48)

    // 44.1kHz -> 24kHz 非整数倍分块长度一致且最大误差不超过 1 LSB
    const full44 = new Pcm16Resampler(44_100, 24_000).process(full)
    const chunked44Resampler = new Pcm16Resampler(44_100, 24_000)
    const parts44: Uint8Array[] = []
    for (let off = 0; off < full.length; off += 1024) {
      parts44.push(chunked44Resampler.process(full.subarray(off, off + 1024)))
    }
    const joined44 = new Uint8Array(parts44.reduce((sum, p) => sum + p.byteLength, 0))
    cursor = 0
    for (const part of parts44) {
      joined44.set(part, cursor)
      cursor += part.byteLength
    }
    expect(joined44.byteLength).toBe(full44.byteLength)
    const vFull = new DataView(full44.buffer, full44.byteOffset, full44.byteLength)
    const vJoined = new DataView(joined44.buffer, joined44.byteOffset, joined44.byteLength)
    for (let i = 0; i < full44.byteLength; i += 2) {
      expect(Math.abs(vFull.getInt16(i, true) - vJoined.getInt16(i, true))).toBeLessThanOrEqual(1)
    }
  })

  it('probes audioinput availability separately from permitted device labels', async () => {
    const enumerateDevices = vi.fn()
    const origMediaDevices = navigator.mediaDevices
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { enumerateDevices },
    })
    try {
      enumerateDevices.mockResolvedValueOnce([{ kind: 'audiooutput', deviceId: 'out-1', label: 'Speaker' }])
      expect(await probeMicrophoneDevices()).toEqual({ devices: [], hasAudioInput: false })

      enumerateDevices.mockResolvedValueOnce([{ kind: 'audioinput', deviceId: '', label: '' }])
      expect(await probeMicrophoneDevices()).toEqual({ devices: [], hasAudioInput: true })

      enumerateDevices.mockResolvedValueOnce([
        { kind: 'audioinput', deviceId: 'default', label: 'Default' },
        { kind: 'audioinput', deviceId: 'mic-1', label: 'USB Mic' },
      ])
      expect(await probeMicrophoneDevices()).toEqual({
        devices: [{ deviceId: 'mic-1', label: 'USB Mic' }],
        hasAudioInput: true,
      })
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: origMediaDevices })
    }
  })
})

describe('transcription model & settings', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.storeData.clear()
    vi.clearAllMocks()
    mocks.isTauriMock.mockReturnValue(true)
    mocks.clientSupportsTranscriptionMock.mockReturnValue(true)
    mocks.isMicrophoneSupportedMock.mockReturnValue(true)
    mocks.invokeMock.mockImplementation(async (cmd: string) =>
      cmd === 'get_ffmpeg_status' ? { available: true } : undefined,
    )
    mocks.stopStaleTranscriptionJobsMock.mockResolvedValue(undefined)
    mocks.isLiveStreamingRef.value = false
    mocks.roomInfoRef.value = { room_id: 1294406 }
    mocks.hubHandlers.clear()
  })

  it('auto-selects built-in engine model based on language', () => {
    expect(resolveVtsuruModelForLanguage('zh')).toBe('dual')
    expect(resolveVtsuruModelForLanguage('en')).toBe('dual')
    expect(resolveVtsuruModelForLanguage('auto')).toBe('dual')
    expect(resolveVtsuruModelForLanguage('ja')).toBe('sensevoice')
    expect(resolveVtsuruModelForLanguage('yue')).toBe('sensevoice')
    expect(resolveVtsuruModelForLanguage('ko')).toBe('sensevoice')
  })

  it('defaults to built-in vtsuru provider, local microphone input, and autoStartOnLive enabled', async () => {
    const store = useTranscriptionSettings()
    await store.init()

    expect(store.activeProfile?.provider).toBe('vtsuru')
    expect(store.settings.inputSource).toBe('microphone')
    expect(store.settings.microphoneDeviceId).toBe('default')
    expect(store.settings.autoStartOnLive).toBe(true)
  })

  it('migrates legacy unconfigured third-party profile back to built-in vtsuru', async () => {
    const legacy: TranscriptionSettings = {
      activeProfileId: 'legacy-tencent',
      profiles: [
        {
          id: 'legacy-tencent',
          name: '腾讯云',
          provider: 'tencent',
          language: 'zh-CN',
          hotwords: [],
          engineModelType: '16k_zh',
          appId: '',
          secretId: '',
          secretKey: '',
        },
      ],
    }
    mocks.storeData.set('transcription.settings', legacy)

    const store = useTranscriptionSettings()
    await store.init()

    expect(store.activeProfile?.provider).toBe('vtsuru')
    expect(store.settings.inputSource).toBe('microphone')
    expect(store.settings.autoStartOnLive).toBe(true)
    expect(store.settings.profiles.some((p) => p.provider === 'vtsuru')).toBe(true)
  })

  it('preserves configured third-party profile when credentials exist', async () => {
    const saved: TranscriptionSettings = {
      activeProfileId: 'my-openai',
      inputSource: 'stream',
      autoStartOnLive: false,
      profiles: [
        {
          id: 'my-openai',
          name: 'OpenAI',
          provider: 'openai',
          language: 'zh',
          hotwords: [],
          model: 'gpt-live-transcribe',
          apiKey: 'sk-test-configured',
          baseUrl: 'wss://api.openai.com/v1/realtime',
        },
      ],
    }
    mocks.storeData.set('transcription.settings', saved)

    const store = useTranscriptionSettings()
    await store.init()

    expect(store.activeProfile?.id).toBe('my-openai')
    expect(store.activeProfile?.provider).toBe('openai')
    expect(store.settings.inputSource).toBe('stream')
    expect(store.settings.autoStartOnLive).toBe(false)
  })

  it('reuses existing provider profile when switching via selectProvider', async () => {
    const store = useTranscriptionSettings()
    await store.init()

    const tencent = store.selectProvider('tencent')
    if (tencent.provider === 'tencent') tencent.appId = '123456'

    store.selectProvider('vtsuru')
    expect(store.activeProfile?.provider).toBe('vtsuru')

    const switchedBack = store.selectProvider('tencent')
    expect(switchedBack.id).toBe(tencent.id)
    expect(switchedBack.provider === 'tencent' && switchedBack.appId).toBe('123456')
  })
})

describe('useTranscription pipeline', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.storeData.clear()
    vi.clearAllMocks()
    mocks.isTauriMock.mockReturnValue(true)
    mocks.clientSupportsTranscriptionMock.mockReturnValue(true)
    mocks.isMicrophoneSupportedMock.mockReturnValue(true)
    mocks.invokeMock.mockImplementation(async (cmd: string) =>
      cmd === 'get_ffmpeg_status' ? { available: true } : undefined,
    )
    mocks.stopStaleTranscriptionJobsMock.mockResolvedValue(undefined)
    mocks.isLiveStreamingRef.value = false
    mocks.roomInfoRef.value = { room_id: 1294406 }
    mocks.hubHandlers.clear()
  })

  it('uses local microphone by default, tracks input level, and uploads PascalCase segments', async () => {
    let capturedCallbacks:
      | {
          onPartial: (r: { id: string; text: string }) => void
          onFinal: (r: { id: string; text: string; startMs?: number; endMs?: number; speaker?: string }) => void
          onError: (err: Error) => void
        }
      | undefined
    let capturedOnAudio: ((chunk: Uint8Array) => void) | undefined
    let capturedBuiltinModel: string | undefined

    const finishMock = vi.fn().mockResolvedValue(undefined)
    const connectMock = vi.fn().mockResolvedValue(undefined)
    const sendAudioMock = vi.fn()
    const stopMicMock = vi.fn().mockResolvedValue(undefined)

    mocks.createProviderMock.mockImplementation((_profile, callbacks, options) => {
      capturedCallbacks = callbacks
      return {
        sampleRate: 24_000,
        connect: async () => {
          const params = await options.resolveBuiltinConnection()
          capturedBuiltinModel = params.model
          await connectMock()
        },
        sendAudio: sendAudioMock,
        finish: finishMock,
      }
    })

    mocks.startMicrophoneCaptureMock.mockImplementation(async (options) => {
      capturedOnAudio = options.onAudio
      return {
        deviceId: 'mic-1',
        deviceLabel: 'USB 电容麦克风',
        stop: stopMicMock,
      }
    })

    const sessionId = '11111111-1111-1111-1111-111111111111'
    setupDefaultHubMocks(sessionId)

    const settingsStore = useTranscriptionSettings()
    await settingsStore.init()
    if (settingsStore.activeProfile?.provider === 'vtsuru') {
      settingsStore.activeProfile.language = 'ja'
    }

    const transcription = useTranscription()
    await transcription.start()

    expect(transcription.status.running).toBe(true)
    expect(transcription.status.phase).toBe('running')
    expect(transcription.status.inputSource).toBe('microphone')
    expect(transcription.status.microphoneLabel).toBe('USB 电容麦克风')
    expect(finishMock).not.toHaveBeenCalled()
    expect(mocks.resolveBilibiliStreamMock).not.toHaveBeenCalled()
    expect(mocks.startAudioExtractionMock).not.toHaveBeenCalled()
    expect(capturedBuiltinModel).toBe('sensevoice')
    expect(mocks.hubInvokeMock).toHaveBeenCalledWith('StartOrResumeTranscriptSession', 'vtsuru', 'sensevoice', 'ja', [])

    // 输入音频帧后应同时驱动输入音量和转写发送
    capturedOnAudio?.(makeSinePcm16(4800, 0.7))
    expect(transcription.inputLevel).toBeGreaterThan(0)
    expect(sendAudioMock).toHaveBeenCalled()

    capturedCallbacks?.onFinal({
      id: 'item_1',
      text: 'こんにちは、配信テストです。',
      startMs: 120,
      endMs: 1850,
    })

    await transcription.flush(true)

    expect(mocks.hubInvokeMock).toHaveBeenCalledWith('UploadTranscriptSegments', sessionId, [
      {
        Sequence: 0,
        StartMs: 120,
        EndMs: 1850,
        Text: 'こんにちは、配信テストです。',
        Speaker: null,
      },
    ])
    expect(transcription.archivedCount).toBe(1)

    await transcription.stop()
    expect(finishMock).toHaveBeenCalledTimes(1)
    expect(stopMicMock).toHaveBeenCalledTimes(1)
    expect(transcription.inputLevel).toBe(0)
    expect(mocks.hubInvokeMock).toHaveBeenCalledWith('EndTranscriptSession', sessionId)
    expect(transcription.status.running).toBe(false)
  })

  it('supports stream input source via Bilibili playurl + FFmpeg', async () => {
    const finishMock = vi.fn().mockResolvedValue(undefined)
    const connectMock = vi.fn().mockResolvedValue(undefined)
    const stopJobMock = vi.fn().mockResolvedValue({ id: 'job-1', state: 'stopped', startedAt: 1 })

    mocks.createProviderMock.mockImplementation((_profile, _callbacks, options) => ({
      sampleRate: 24_000,
      connect: async () => {
        await options.resolveBuiltinConnection()
        await connectMock()
      },
      sendAudio: vi.fn(),
      finish: finishMock,
    }))

    mocks.resolveBilibiliStreamMock.mockResolvedValue({
      url: 'https://example.com/live.flv',
      canonicalRoomId: 1294406,
      protocol: 'http_stream',
      format: 'flv',
    })

    mocks.startAudioExtractionMock.mockResolvedValue({
      id: 'job-1',
      stdout: { close: vi.fn() },
      stderr: { close: vi.fn() },
      stop: stopJobMock,
    })

    setupDefaultHubMocks()

    const settingsStore = useTranscriptionSettings()
    await settingsStore.init()
    settingsStore.settings.inputSource = 'stream'

    const transcription = useTranscription()
    await transcription.start()

    expect(transcription.status.running).toBe(true)
    expect(transcription.status.inputSource).toBe('stream')
    expect(mocks.startMicrophoneCaptureMock).not.toHaveBeenCalled()
    expect(mocks.resolveBilibiliStreamMock).toHaveBeenCalledTimes(1)
    expect(mocks.startAudioExtractionMock).toHaveBeenCalledTimes(1)
    expect(finishMock).not.toHaveBeenCalled()

    await transcription.stop()
    expect(stopJobMock).toHaveBeenCalledTimes(1)
    expect(finishMock).toHaveBeenCalledTimes(1)
  })

  it('deduplicates concurrent start calls and ignores false offline when roomInfo is missing', async () => {
    let resolveMic!: (job: { deviceId: string; deviceLabel: string; stop: () => Promise<void> }) => void
    const stopMicMock = vi.fn().mockResolvedValue(undefined)
    mocks.startMicrophoneCaptureMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveMic = resolve
        }),
    )
    mocks.createProviderMock.mockImplementation((_profile, _callbacks, options) => ({
      sampleRate: 24_000,
      connect: async () => {
        await options.resolveBuiltinConnection()
      },
      sendAudio: vi.fn(),
      finish: vi.fn().mockResolvedValue(undefined),
    }))
    setupDefaultHubMocks()

    const transcription = useTranscription()
    await transcription.init()

    const p1 = transcription.start()
    const p2 = transcription.start()
    await vi.waitFor(() => expect(mocks.startMicrophoneCaptureMock).toHaveBeenCalledTimes(1))
    resolveMic({ deviceId: 'default', deviceLabel: '默认麦克风', stop: stopMicMock })
    await Promise.all([p1, p2])

    expect(mocks.startMicrophoneCaptureMock).toHaveBeenCalledTimes(1)
    expect(transcription.status.running).toBe(true)

    // 房间信息临时为空时，isLiveStreaming=false 不应误停正在运行的转写
    mocks.isLiveStreamingRef.value = true
    await nextTick()
    mocks.roomInfoRef.value = undefined
    mocks.isLiveStreamingRef.value = false
    await nextTick()
    expect(transcription.status.running).toBe(true)

    await transcription.dispose()
  })

  it('aborts in-flight auto-start when user stops manually', async () => {
    let resolveLiveCurrent!: (res: { code: number; data: { live: { isFinish: boolean } } }) => void
    mocks.getApiLiveCurrentMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLiveCurrent = resolve
        }),
    )
    setupDefaultHubMocks()

    const transcription = useTranscription()
    await transcription.init()

    mocks.isLiveStreamingRef.value = true
    await nextTick()
    expect(mocks.getApiLiveCurrentMock).toHaveBeenCalledTimes(1)

    // 在开播检测尚未返回前手动停止，应取消该次自动启动
    await transcription.stop()
    resolveLiveCurrent({ code: 200, data: { live: { isFinish: false } } })
    await nextTick()
    await Promise.resolve()

    expect(mocks.startMicrophoneCaptureMock).not.toHaveBeenCalled()
    expect(transcription.status.running).toBe(false)

    await transcription.dispose()
  })

  it('passes hotwords on StartTranscriptSession and applies TranscriptSegmentsCorrected in-place', async () => {
    let providerCallbacks: { onFinal: (item: { id: string; text: string; startMs?: number; endMs?: number }) => void } | undefined
    mocks.startMicrophoneCaptureMock.mockResolvedValue({
      deviceId: 'default',
      deviceLabel: '默认麦克风',
      stop: vi.fn().mockResolvedValue(undefined),
    })
    mocks.createProviderMock.mockImplementation((_profile, callbacks, options) => {
      providerCallbacks = callbacks
      return {
        sampleRate: 24_000,
        connect: async () => {
          await options.resolveBuiltinConnection()
        },
        sendAudio: vi.fn(),
        finish: vi.fn().mockResolvedValue(undefined),
      }
    })
    const sid = '22222222-2222-2222-2222-222222222222'
    setupDefaultHubMocks(sid)

    const settings = useTranscriptionSettings()
    const transcription = useTranscription()
    await transcription.init()
    settings.activeProfile!.hotwords = ['小宜', '怡宝']

    await transcription.start()

    expect(mocks.hubInvokeMock).toHaveBeenCalledWith('StartOrResumeTranscriptSession', 'vtsuru', 'dual', 'zh', ['小宜', '怡宝'])

    providerCallbacks!.onFinal({ id: 'f1', text: '小姨遵命。', startMs: 1000, endMs: 2500 })
    providerCallbacks!.onFinal({ id: 'f2', text: '没问题。', startMs: 3000, endMs: 4000 })
    expect(transcription.lines.map((l) => l.text)).toEqual(['小姨遵命。', '没问题。'])

    // 忽略不匹配会话 ID 的推送
    mocks.emitHubEvent('TranscriptSegmentsCorrected', {
      SessionId: '99999999-9999-9999-9999-999999999999',
      Segments: [{ Sequence: 0, Text: '不应覆盖' }],
    })
    expect(transcription.lines[0].text).toBe('小姨遵命。')

    // 命中当前会话 ID 时按 sequence 原地覆写并刷新最新终稿
    mocks.emitHubEvent('TranscriptSegmentsCorrected', {
      SessionId: sid,
      Segments: [
        { Sequence: 0, Text: '小宜遵命。' },
        { Sequence: 1, Text: '没问题！' },
      ],
    })
    expect(transcription.lines.map((l) => l.text)).toEqual(['小宜遵命。', '没问题！'])
    expect(transcription.lines.map((l) => l.originalText)).toEqual(['小姨遵命。', '没问题。'])
    expect(transcription.lastFinalText).toBe('没问题！')

    await transcription.dispose()
  })

  it('falls back to livestream audio when local microphone permission is denied or unavailable', async () => {
    mocks.startMicrophoneCaptureMock.mockRejectedValue(
      new Error('未授予本地麦克风访问权限，请在系统或客户端设置中允许麦克风权限'),
    )
    mocks.resolveBilibiliStreamMock.mockResolvedValue({
      canonicalRoomId: 1294406,
      protocol: 'http_stream',
      format: 'flv',
      url: 'https://example.com/live.flv',
      headers: {},
    })
    mocks.startAudioExtractionMock.mockResolvedValue({
      jobId: 'job-fallback-1',
      stop: vi.fn().mockResolvedValue(undefined),
    })
    mocks.createProviderMock.mockImplementation((_profile, _callbacks, options) => ({
      sampleRate: 24_000,
      connect: async () => {
        await options.resolveBuiltinConnection()
      },
      sendAudio: vi.fn(),
      finish: vi.fn().mockResolvedValue(undefined),
    }))
    setupDefaultHubMocks('33333333-3333-3333-3333-333333333333')

    const settings = useTranscriptionSettings()
    const transcription = useTranscription()
    await transcription.init()
    expect(settings.settings.inputSource).toBe('microphone')

    await transcription.start()

    expect(mocks.startMicrophoneCaptureMock).toHaveBeenCalledTimes(1)
    expect(mocks.resolveBilibiliStreamMock).toHaveBeenCalledWith(1294406)
    expect(mocks.startAudioExtractionMock).toHaveBeenCalledTimes(1)
    expect(transcription.status.running).toBe(true)
    expect(transcription.status.phase).toBe('running')
    expect(transcription.status.inputSource).toBe('stream')
    expect(transcription.status.message).toContain('已自动回退到直播间音频流')
    // 不永久篡改用户偏好，仅当前会话回退
    expect(settings.settings.inputSource).toBe('microphone')

    await transcription.dispose()
  })

  it('falls back directly to livestream audio when microphone API is unsupported', async () => {
    mocks.isMicrophoneSupportedMock.mockReturnValue(false)
    mocks.resolveBilibiliStreamMock.mockResolvedValue({
      canonicalRoomId: 1294406,
      protocol: 'http_stream',
      format: 'flv',
      url: 'https://example.com/live.flv',
      headers: {},
    })
    mocks.startAudioExtractionMock.mockResolvedValue({
      jobId: 'job-fallback-2',
      stop: vi.fn().mockResolvedValue(undefined),
    })
    mocks.createProviderMock.mockImplementation((_profile, _callbacks, options) => ({
      sampleRate: 24_000,
      connect: async () => {
        await options.resolveBuiltinConnection()
      },
      sendAudio: vi.fn(),
      finish: vi.fn().mockResolvedValue(undefined),
    }))
    setupDefaultHubMocks('44444444-4444-4444-4444-444444444444')

    const transcription = useTranscription()
    await transcription.init()
    await transcription.start()

    expect(mocks.startMicrophoneCaptureMock).not.toHaveBeenCalled()
    expect(mocks.resolveBilibiliStreamMock).toHaveBeenCalledWith(1294406)
    expect(transcription.status.phase).toBe('running')
    expect(transcription.status.inputSource).toBe('stream')
    expect(transcription.status.message).toContain('已自动回退到直播间音频流')

    await transcription.dispose()
  })

  it('does not create 0s sessions or loop on 15s roomInfo refreshes when mic and FFmpeg are both unavailable', async () => {
    mocks.invokeMock.mockImplementation(async (cmd: string) =>
      cmd === 'get_ffmpeg_status' ? { available: false } : undefined,
    )
    mocks.getApiLiveCurrentMock.mockResolvedValue({ code: 200, data: { live: { isFinish: false } } })
    mocks.startMicrophoneCaptureMock.mockRejectedValue(
      new Error('未授予本地麦克风访问权限，请在系统或客户端设置中允许麦克风权限'),
    )
    const connectMock = vi.fn().mockResolvedValue(undefined)
    mocks.createProviderMock.mockImplementation(() => ({
      sampleRate: 24_000,
      connect: connectMock,
      sendAudio: vi.fn(),
      finish: vi.fn().mockResolvedValue(undefined),
    }))
    setupDefaultHubMocks()

    const transcription = useTranscription()
    await transcription.init()

    mocks.isLiveStreamingRef.value = true
    await vi.waitFor(() => expect(mocks.startMicrophoneCaptureMock).toHaveBeenCalledTimes(1))
    await vi.waitFor(() => expect(transcription.status.phase).toBe('error'))

    // 音频源未就绪前不得建档、不得签发令牌、不得连接识别 WS
    expect(mocks.hubInvokeMock).not.toHaveBeenCalled()
    expect(connectMock).not.toHaveBeenCalled()
    expect(mocks.resolveBilibiliStreamMock).not.toHaveBeenCalled()
    expect(mocks.startAudioExtractionMock).not.toHaveBeenCalled()

    // 模拟直播期间每 15s 刷新 roomInfo 新对象引用，不应重复触发自动启动
    for (let i = 1; i <= 5; i++) {
      mocks.roomInfoRef.value = { room_id: 1294406, online: 100 + i }
      await nextTick()
      await Promise.resolve()
    }
    expect(mocks.getApiLiveCurrentMock).toHaveBeenCalledTimes(1)
    expect(mocks.startMicrophoneCaptureMock).toHaveBeenCalledTimes(1)
    expect(mocks.hubInvokeMock).not.toHaveBeenCalled()

    // 下播后再次开播应解除本场熔断
    mocks.isLiveStreamingRef.value = false
    await nextTick()
    mocks.isLiveStreamingRef.value = true
    await vi.waitFor(() => expect(mocks.startMicrophoneCaptureMock).toHaveBeenCalledTimes(2))
    expect(mocks.hubInvokeMock).not.toHaveBeenCalled()

    await transcription.dispose()
  })

  it('starts FFmpeg before creating archive session or connecting WS, and leaves no empty session on extraction failure', async () => {
    const callOrder: string[] = []
    mocks.resolveBilibiliStreamMock.mockResolvedValue({
      canonicalRoomId: 1294406,
      protocol: 'http_stream',
      format: 'flv',
      url: 'https://example.com/live.flv',
      headers: {},
    })
    mocks.startAudioExtractionMock.mockRejectedValueOnce(new Error('FFmpeg 进程启动失败'))
    const connectMock = vi.fn().mockImplementation(async () => {
      callOrder.push('provider.connect')
    })
    mocks.createProviderMock.mockImplementation((_profile, _callbacks, options) => ({
      sampleRate: 24_000,
      connect: async () => {
        await options.resolveBuiltinConnection()
        await connectMock()
      },
      sendAudio: vi.fn(),
      finish: vi.fn().mockResolvedValue(undefined),
    }))
    mocks.hubInvokeMock.mockImplementation(async (method: string) => {
      callOrder.push(`hub.${method}`)
      if (method === 'StartOrResumeTranscriptSession' || method === 'StartTranscriptSession') {
        return { Success: true, Message: 'ok', SessionId: '55555555-5555-5555-5555-555555555555' }
      }
      if (method === 'IssueBuiltinTranscriptToken') {
        return {
          Success: true,
          Message: 'ok',
          WsUrl: 'wss://asr.vtsuru.suki.club/v1/realtime',
          Token: 'ek_test',
          ExpiresAt: 1800000000,
        }
      }
      if (method === 'EndTranscriptSession') return { Success: true, Message: 'ok' }
      throw new Error(`unexpected hub method: ${method}`)
    })

    const settings = useTranscriptionSettings()
    await settings.init()
    settings.settings.inputSource = 'stream'

    const transcription = useTranscription()
    await expect(transcription.start()).rejects.toThrow('FFmpeg 进程启动失败')
    expect(mocks.hubInvokeMock).not.toHaveBeenCalled()
    expect(connectMock).not.toHaveBeenCalled()

    // 成功场景下必须严格遵守：FFmpeg 管道就绪 -> 创建归档会话 -> 签发令牌 -> 连接 WS
    mocks.startAudioExtractionMock.mockImplementationOnce(async () => {
      callOrder.push('startAudioExtraction')
      return {
        id: 'job-order-1',
        stdout: { close: vi.fn() },
        stderr: { close: vi.fn() },
        stop: vi.fn().mockResolvedValue(undefined),
      }
    })
    await transcription.start()
    expect(callOrder).toEqual([
      'startAudioExtraction',
      'hub.StartOrResumeTranscriptSession',
      'hub.IssueBuiltinTranscriptToken',
      'provider.connect',
    ])

    await transcription.dispose()
  })

  it('resumes sequence and timeline offset from StartOrResumeTranscriptSession and advances offset on reconnect', async () => {
    vi.useFakeTimers()
    try {
      const baseTime = new Date('2026-12-12T06:00:00Z').getTime()
      vi.setSystemTime(baseTime + 300_000) // 会话启动 5 分钟后恢复

      let capturedCallbacks:
        | {
            onPartial: (item: { id: string; text: string }) => void
            onFinal: (item: { id: string; text: string; startMs?: number; endMs?: number }) => void
            onError: (err: unknown) => void
          }
        | undefined

      mocks.startMicrophoneCaptureMock.mockResolvedValue({
        deviceId: 'default',
        deviceLabel: '默认麦克风',
        stop: vi.fn().mockResolvedValue(undefined),
      })
      mocks.createProviderMock.mockImplementation((_profile, callbacks, options) => {
        capturedCallbacks = callbacks
        return {
          sampleRate: 24_000,
          connect: async () => {
            await options.resolveBuiltinConnection()
          },
          sendAudio: vi.fn(),
          finish: vi.fn().mockResolvedValue(undefined),
        }
      })

      const resumedSessionId = '77777777-7777-7777-7777-777777777777'
      mocks.hubInvokeMock.mockImplementation(async (method: string) => {
        if (method === 'StartOrResumeTranscriptSession') {
          return {
            Success: true,
            Message: '已续接当前直播转写会话',
            SessionId: resumedSessionId,
            StartedAt: baseTime,
            NextSequence: 42,
            TimeOffsetMs: 300_000,
            Resumed: true,
          }
        }
        if (method === 'IssueBuiltinTranscriptToken') {
          return {
            Success: true,
            Message: 'ok',
            WsUrl: 'wss://asr.vtsuru.suki.club/v1/realtime',
            Token: 'ek_resume',
            ExpiresAt: 1800000000,
          }
        }
        if (method === 'UploadTranscriptSegments') return { Success: true, Message: 'ok' }
        if (method === 'EndTranscriptSession') return { Success: true, Message: 'ok' }
        throw new Error(`unexpected hub method: ${method}`)
      })

      const settings = useTranscriptionSettings()
      await settings.init()
      const transcription = useTranscription()
      await transcription.start()

      // 续接后第一句应从 Sequence=42、StartMs=300_000+1_200 开始
      capturedCallbacks!.onFinal({ id: '0', text: '续接后的第一句', startMs: 1200, endMs: 4200 })
      await transcription.flush(true)

      expect(mocks.hubInvokeMock).toHaveBeenCalledWith('UploadTranscriptSegments', resumedSessionId, [
        {
          Sequence: 42,
          StartMs: 301_200,
          EndMs: 304_200,
          Text: '续接后的第一句',
          Speaker: null,
        },
      ])

      // 模拟运行 10 秒后 WS 断线重连（重连延迟 2 秒），重连后 ASR 时钟与 slice id='0' 均归零
      vi.advanceTimersByTime(10_000)
      capturedCallbacks!.onError(new Error('本站转写服务 连接已断开'))
      await vi.advanceTimersByTimeAsync(2_500)

      capturedCallbacks!.onFinal({ id: '0', text: '重连后的第一句', startMs: 500, endMs: 2500 })
      await transcription.flush(true)

      const uploadCalls = mocks.hubInvokeMock.mock.calls.filter((call) => call[0] === 'UploadTranscriptSegments')
      const lastBatch = uploadCalls[uploadCalls.length - 1][2] as Array<{
        Sequence: number
        StartMs: number
        EndMs: number
        Text: string
      }>
      expect(lastBatch).toHaveLength(1)
      expect(lastBatch[0].Sequence).toBe(43)
      expect(lastBatch[0].Text).toBe('重连后的第一句')
      expect(lastBatch[0].StartMs).toBeGreaterThanOrEqual(312_000)
      expect(lastBatch[0].EndMs).toBe(lastBatch[0].StartMs + 2000)

      await transcription.dispose()
    } finally {
      vi.useRealTimers()
    }
  })

  it('falls back to legacy StartTranscriptSession when server has not exposed StartOrResumeTranscriptSession', async () => {
    mocks.startMicrophoneCaptureMock.mockResolvedValue({
      deviceId: 'default',
      deviceLabel: '默认麦克风',
      stop: vi.fn().mockResolvedValue(undefined),
    })
    mocks.createProviderMock.mockImplementation((_profile, _callbacks, options) => ({
      sampleRate: 24_000,
      connect: async () => {
        await options.resolveBuiltinConnection()
      },
      sendAudio: vi.fn(),
      finish: vi.fn().mockResolvedValue(undefined),
    }))

    const legacySessionId = '88888888-8888-8888-8888-888888888888'
    mocks.hubInvokeMock.mockImplementation(async (method: string) => {
      if (method === 'StartOrResumeTranscriptSession') {
        throw new Error("Failed to invoke 'StartOrResumeTranscriptSession' due to an error on the server. HubException: Method does not exist.")
      }
      if (method === 'StartTranscriptSession') {
        return { Success: true, Message: 'ok', SessionId: legacySessionId }
      }
      if (method === 'IssueBuiltinTranscriptToken') {
        return {
          Success: true,
          Message: 'ok',
          WsUrl: 'wss://asr.vtsuru.suki.club/v1/realtime',
          Token: 'ek_legacy',
          ExpiresAt: 1800000000,
        }
      }
      if (method === 'EndTranscriptSession') return { Success: true, Message: 'ok' }
      throw new Error(`unexpected hub method: ${method}`)
    })

    const settings = useTranscriptionSettings()
    await settings.init()
    const transcription = useTranscription()
    await transcription.start()

    expect(transcription.sessionId).toBe(legacySessionId)
    expect(mocks.hubInvokeMock).toHaveBeenCalledWith('StartOrResumeTranscriptSession', 'vtsuru', 'dual', 'zh', [])
    expect(mocks.hubInvokeMock).toHaveBeenCalledWith('StartTranscriptSession', 'vtsuru', 'dual', 'zh', [])

    await transcription.dispose()
  })
})
