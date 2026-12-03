import { getDefaultRealtimeBus, unwrapOk } from '@vtsuru/api'
import { getApiObsStoreSyncGetState } from '@vtsuru/api/generated/obs-store'
import { resolveObsSyncChannel } from '@vtsuru/danmaku/engines'
import { createPngtuberMembership, type PngtuberRoom } from '@vtsuru/obs-controls/pngtuber-room'
import { createAudioGate, parseObsStoreData } from '@vtsuru/shared'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { isTauriRuntime } from '../tauri/runtime'
import { desktopAuthStore } from './desktopAuthStore'
import { captureMicrophone, captureObsVolume } from './pngtuberCapture'
import { createPngtuberShortcuts, type ExpressionShortcut } from './pngtuberShortcuts'

type DriverInputs = {
  channel: string
  audioMode: 'microphone' | 'obs'
  deviceId: string
  obsInput: string
}
type Source = 'client' | 'obs'
type Expression = { id: string; name: string }
interface DriverState extends DriverInputs {
  phase: 'idle' | 'starting' | 'running'
  volume: number
  speaking: boolean
  muted: boolean
  away: boolean
  activeExpression: string
  expressions: Expression[]
  error: string
  room?: PngtuberRoom
  joinRoom: (room: PngtuberRoom, passcode: string) => Promise<void>
  leaveRoom: () => Promise<void>
  setConfig: (patch: Partial<DriverInputs>) => void
  init: () => Promise<void>
  start: () => Promise<void>
  stop: () => Promise<void>
  toggleMute: () => Promise<void>
  toggleAway: () => Promise<void>
  switchExpression: (id: string, durationMs?: number) => Promise<void>
}

const demoExpressions = [
  { id: 'idle', name: '待机默认' },
  { id: 'happy', name: '开心眯眼' },
  { id: 'sing', name: '歌唱状态' },
  { id: 'afk', name: '暂离挂机' },
]
const idleSample = { volume: 0, speaking: false }

function parseExpression(value: unknown): (Expression & ExpressionShortcut)[] {
  const config = parseObsStoreData(value)
  if (typeof config?.id !== 'string' || typeof config.name !== 'string') return []
  const { id, name, hotkey, hotkeyMode, durationMs } = config
  return [
    {
      id,
      name,
      hotkey: typeof hotkey === 'string' ? hotkey.trim() : '',
      hotkeyMode: hotkeyMode === 'hold' || hotkeyMode === 'timed' ? hotkeyMode : 'toggle',
      durationMs: typeof durationMs === 'number' ? durationMs : 5000,
    },
  ]
}

async function loadModel(userId: number, channel: string) {
  const data = unwrapOk(
    await getApiObsStoreSyncGetState({ component: 'pngtuber', channel, id: userId }),
  ).data
  const root = parseObsStoreData(data)
  const config = parseObsStoreData(root?.config ?? root?.settings) ?? root ?? {}
  const number = (key: string, fallback: number) =>
    typeof config[key] === 'number' ? config[key] : fallback
  const threshold = number('threshold', 15)
  const expressions = Array.isArray(config.expressions)
    ? config.expressions.flatMap(parseExpression)
    : []
  return {
    config,
    expressions,
    activeExpression:
      typeof config.defaultExpressionId === 'string'
        ? config.defaultExpressionId
        : (expressions[0]?.id ?? ''),
    inputMode: config.inputMode,
    threshold: threshold > 0 && threshold <= 1 ? threshold * 100 : threshold,
    closeThreshold: number('closeThreshold', 10),
    attackDelay: number('attackDelay', 40),
    releaseDelay: number('releaseDelay', 220),
    gain: Math.max(0.5, Math.min(3, number('gain', 1))),
    noiseSuppression: config.noiseSuppression === true,
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function publishBoth(tasks: Promise<void>[]) {
  const results = await Promise.allSettled(tasks)
  for (const result of results) {
    if (result.status === 'rejected') throw result.reason
  }
}

export const pngtuberStore = createStore<DriverState>((set, get) => {
  let capture: AbortController | undefined
  let driver:
    | {
        topic: string
        source: Source
        owner: number
        config: Record<string, unknown>
        expression: () => string
        shortcuts?: ReturnType<typeof createPngtuberShortcuts>
      }
    | undefined
  let pendingAudio: Promise<void> | undefined
  let release = Promise.resolve()
  let revision = 0
  let membership: ReturnType<typeof createPngtuberMembership> | undefined
  let roomRevision = 0

  function report(error: unknown) {
    set({ error: errorMessage(error) })
  }

  function publishAudio(topic: string, source: Source, volume: number, isSpeaking: boolean) {
    const sample = { volume, isSpeaking }
    return publishBoth([
      getDefaultRealtimeBus().publish(topic, 'audio', { ...sample, source }),
      ...(membership ? [membership.publish('audio', sample)] : []),
    ])
  }

  function publishControl(topic: string, patch: Record<string, unknown>) {
    return publishBoth([
      getDefaultRealtimeBus().publish(topic, 'control', patch),
      ...(membership ? [membership.publish('control', patch)] : []),
    ])
  }

  function syncRoomState() {
    const { muted, away } = get()
    return (
      membership?.publish('control', { muted, away, expressionId: driver?.expression() ?? '' }) ??
      Promise.resolve()
    )
  }

  desktopAuthStore.subscribe((state, previous) => {
    if (state.account?.id !== previous.account?.id || state.isDemoMode !== previous.isDemoMode)
      void get().leaveRoom().catch(report)
  })

  async function control(patch: {
    muted?: boolean
    away?: boolean
    expressionId?: string
    durationMs?: number
  }) {
    const { isDemoMode } = desktopAuthStore.getState()
    if (isDemoMode) {
      const { muted, away, expressionId } = patch
      if (muted !== undefined) set({ muted })
      if (away !== undefined) set({ away })
      if (expressionId !== undefined) set({ activeExpression: expressionId })
      return
    }
    if (
      !driver ||
      driver.owner !== desktopAuthStore.getState().account?.id ||
      get().phase !== 'running'
    ) {
      throw new Error('请先启动立绘驱动')
    }
    await publishControl(driver.topic, patch)
  }

  async function runCapture(session: AbortController, inputs: DriverInputs) {
    const { account, isDemoMode } = desktopAuthStore.getState()
    if (isDemoMode) {
      set({ phase: 'running', expressions: demoExpressions, activeExpression: 'idle' })
      return
    }
    if (!account) throw new Error('请先登录')
    const source = inputs.audioMode === 'obs' ? 'obs' : 'client'
    const model = await loadModel(account.id, inputs.channel)
    if (session.signal.aborted || account.id !== desktopAuthStore.getState().account?.id) return
    if (model.inputMode !== source) {
      throw new Error(
        `请在模型设置中将输入模式设为「${source === 'obs' ? 'OBS 音轨' : '桌面客户端'}」`,
      )
    }
    const topic = `pngtuber:channel:${account.id}:${inputs.channel}`
    const bus = getDefaultRealtimeBus()
    const gate = createAudioGate()
    let expressionId = ''
    const unsubscribe = bus.subscribe(topic, 'state', (payload) => {
      const state = parseObsStoreData(payload)
      if (!state || session.signal.aborted) return
      if (typeof state.expressionId === 'string') {
        expressionId = state.expressionId
        set({ activeExpression: expressionId || model.activeExpression })
      }
      if (typeof state.muted === 'boolean') set({ muted: state.muted })
      if (typeof state.away === 'boolean') set({ away: state.away })
      if (state.muted === true || state.away === true) {
        gate.reset()
        set(idleSample)
      }
    })
    session.signal.addEventListener('abort', unsubscribe, { once: true })
    const ownsAccount = () => account.id === desktopAuthStore.getState().account?.id
    const shortcuts = isTauriRuntime()
      ? createPngtuberShortcuts({
          current: () => expressionId,
          enabled: () => !session.signal.aborted && get().phase === 'running',
          async control(expressionId, durationMs) {
            if (ownsAccount()) await publishControl(topic, { expressionId, durationMs })
          },
          onError: (error) => set({ error: errorMessage(error) }),
        })
      : undefined
    driver = {
      topic,
      source,
      owner: account.id,
      config: model.config,
      expression: () => expressionId,
      shortcuts,
    }
    set({ expressions: model.expressions, activeExpression: model.activeExpression })
    await membership?.updateConfig(model.config)
    if (session.signal.aborted) return
    pendingAudio = publishAudio(topic, source, 0, false).finally(() => {
      pendingAudio = undefined
    })
    await pendingAudio
    if (session.signal.aborted) return
    await syncRoomState()
    if (session.signal.aborted) return

    const onSample = (level: number) => {
      const state = get()
      if (state.muted || state.away) return
      const volume = Math.min(100, Math.round(level * model.gain))
      const speaking = gate.sample(volume, performance.now(), model)
      set({ volume, speaking })
      if (pendingAudio) return
      pendingAudio = publishAudio(topic, source, volume, speaking)
        .then(() => {
          if (state.error) set({ error: '' })
        })
        .catch((error) => set({ error: errorMessage(error) }))
        .finally(() => {
          pendingAudio = undefined
        })
    }
    if (inputs.audioMode === 'obs') captureObsVolume(inputs.obsInput, session.signal, onSample)
    else {
      await captureMicrophone(
        inputs.deviceId,
        model.noiseSuppression,
        session.signal,
        onSample,
        () => {
          void get()
            .stop()
            .finally(() => set({ error: '麦克风已断开' }))
        },
      )
    }
    if (session.signal.aborted) return
    await shortcuts?.register(model.expressions)
    if (!session.signal.aborted) set({ phase: 'running' })
  }

  return {
    channel: 'default',
    audioMode: 'microphone',
    deviceId: 'default',
    obsInput: '',
    phase: 'idle',
    ...idleSample,
    muted: false,
    away: false,
    activeExpression: '',
    expressions: [],
    error: '',
    async joinRoom(room, passcode) {
      const { account, isDemoMode } = desktopAuthStore.getState()
      if (!account) throw new Error('请先登录')
      const request = ++roomRevision
      const channel = resolveObsSyncChannel(get().channel)
      const config = isDemoMode
        ? {}
        : (driver?.config ?? (await loadModel(account.id, channel)).config)
      if (request !== roomRevision) return
      const session = (membership ??= createPngtuberMembership({
        userId: account.id,
        demo: isDemoMode,
        onRoom: (room) => set({ room }),
        onError: report,
        onRejoin: syncRoomState,
      }))
      await session.updateConfig(config)
      if (request !== roomRevision) return
      await session.join(room, passcode)
      if (request === roomRevision && driver) await syncRoomState()
    },
    async leaveRoom() {
      ++roomRevision
      const session = membership
      membership = undefined
      await session?.leave()
    },
    setConfig(patch) {
      if (get().phase === 'idle') set(patch)
    },
    async init() {
      const { account, isDemoMode } = desktopAuthStore.getState()
      const channel = resolveObsSyncChannel(get().channel)
      const request = ++revision
      if (isDemoMode) {
        set({ expressions: demoExpressions, activeExpression: 'idle' })
      } else if (account && get().phase === 'idle') {
        try {
          const model = await loadModel(account.id, channel)
          if (
            request === revision &&
            get().phase === 'idle' &&
            account.id === desktopAuthStore.getState().account?.id
          ) {
            set({
              expressions: model.expressions,
              activeExpression: model.activeExpression,
              error: '',
            })
          }
        } catch (error) {
          if (request === revision && get().phase === 'idle') set({ error: errorMessage(error) })
        }
      }
    },
    async start() {
      if (get().phase !== 'idle') return
      const channel = resolveObsSyncChannel(get().channel)
      const inputs = { ...get(), channel }
      const session = new AbortController()
      capture = session
      const unsubscribe = desktopAuthStore.subscribe((state, previous) => {
        if (state.account?.id !== previous.account?.id || state.isDemoMode !== previous.isDemoMode)
          void get().stop()
      })
      session.signal.addEventListener('abort', unsubscribe, { once: true })
      set({ phase: 'starting', channel, error: '' })
      try {
        await release
        if (!session.signal.aborted) await runCapture(session, inputs)
      } catch (error) {
        if (session.signal.aborted) return
        await get().stop()
        set({ error: errorMessage(error) })
      }
    },
    async stop() {
      capture?.abort()
      capture = undefined
      const previous = driver
      driver = undefined
      set({ phase: 'idle', ...idleSample, muted: false, away: false })
      if (previous) {
        release = Promise.allSettled([pendingAudio, previous.shortcuts?.dispose()])
          .then(async ([, cleanup]) => {
            if (desktopAuthStore.getState().account?.id === previous.owner)
              await publishAudio(previous.topic, previous.source, 0, false)
            if (cleanup.status === 'rejected') throw cleanup.reason
          })
          .catch((error) => set({ error: errorMessage(error) }))
      }
      await release
    },
    async toggleMute() {
      await control({ muted: !get().muted })
    },
    async toggleAway() {
      await control({ away: !get().away })
    },
    async switchExpression(id, durationMs = 0) {
      if (!get().expressions.some((expression) => expression.id === id))
        throw new Error('当前模型没有此表情')
      await control({ expressionId: id, durationMs })
    },
  }
})

export function usePngtuberStore<T>(select: (state: DriverState) => T): T {
  return useStore(pngtuberStore, select)
}
