import type { RpcVtsSceneActionParams, RpcVtsStatus } from '@vtsuru/platform/rpc'
import type { ApiClient as VtsApiClient } from 'vtubestudio'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { desktopKvGet, desktopKvSet } from '../tauri/storage'
import { desktopAuthStore } from './desktopAuthStore'
import { subscribeObsSceneChanged } from './obsStore'

export interface VtsInstanceConfig {
  id: string
  name: string
  wsUrl: string
  authToken?: string
}

export interface VtsPreset {
  id: string
  name: string
  positionX: number
  positionY: number
  size: number
  rotation: number
  timeInSeconds: number
}

interface VtsMacroStep {
  id: string
  type:
    | 'hotkey'
    | 'expression'
    | 'clearExpressions'
    | 'preset'
    | 'wait'
    | 'injectParam'
    | 'colorTint'
    | 'postProcessing'
  label?: string
  hotkeyId?: string
  expressionFile?: string
  expressionActive?: boolean
  presetId?: string
  waitMs?: number
  paramId?: string
  paramValue?: number
  colorHex?: string
  postPreset?: string
}

export interface VtsMacro {
  id: string
  name: string
  steps: VtsMacroStep[]
}

export interface VtsDeckTile {
  id: string
  group: string
  title: string
  color?: string
  shortcut?: string
  action: RpcVtsSceneActionParams
}

export interface VtsObsLinkConfig {
  enabled: boolean
  debounceMs: number
  sceneToPresetId: Record<string, string>
}

export interface VtsOpRecord {
  id: string
  kind: string
  detail: string
  ok: boolean
  durationMs: number
  timestamp: number
  payload?: unknown
}

interface VtsHotkeyItem {
  hotkeyID: string
  name: string
  type: string
  file?: string
}

interface VtsExpressionItem {
  file: string
  name: string
  active: boolean
}

interface VtsModelItem {
  modelID: string
  modelName: string
  modelLoaded: boolean
}

interface VtsParamItem {
  name: string
  value: number
  min: number
  max: number
  defaultValue: number
}

const INSTANCES_KEY = 'vts.instances'
const PRESETS_KEY = 'vts.presets'
const MACROS_KEY = 'vts.macros'
const DECK_KEY = 'vts.deck'
const OBS_LINK_KEY = 'vts.obsLink'
const PANIC_KEY = 'vts.panic'
const HISTORY_KEY = 'vts.history'

interface VtsStoreState {
  instances: VtsInstanceConfig[]
  activeInstanceId: string
  connecting: boolean
  connected: boolean
  lastError: string
  faceFound: boolean
  fps: number
  lastRttMs: number
  currentModelId: string | null
  currentModelName: string | null
  currentModelTransform: { positionX: number; positionY: number; size: number; rotation: number }
  availableModels: VtsModelItem[]
  hotkeys: VtsHotkeyItem[]
  expressions: VtsExpressionItem[]
  inputParameters: VtsParamItem[]
  items: Array<{ fileName: string; loadedCount: number; instanceID?: string }>
  presets: VtsPreset[]
  macros: VtsMacro[]
  deckTiles: VtsDeckTile[]
  obsLink: VtsObsLinkConfig
  panic: { calibrateHotkeyId: string; resetPhysicsHotkeyId: string }
  runningMacroId: string | null
  macroProgress: number
  heldParams: Record<string, { value: number; weight: number }>
  history: VtsOpRecord[]
  init: () => Promise<void>
  connect: (instanceId?: string) => Promise<boolean>
  disconnect: () => void
  saveInstances: (instances: VtsInstanceConfig[], activeId?: string) => Promise<void>
  refreshMetadata: () => Promise<void>
  loadModel: (modelId: string) => Promise<{ ok: boolean; message?: string }>
  triggerHotkey: (hotkeyId: string) => Promise<{ ok: boolean; message?: string }>
  setExpression: (
    expressionFile: string,
    active: boolean,
  ) => Promise<{ ok: boolean; message?: string }>
  clearExpressions: () => Promise<void>
  moveModel: (
    transform: Partial<{
      positionX: number
      positionY: number
      size: number
      rotation: number
      timeInSeconds: number
    }>,
  ) => Promise<void>
  savePreset: (preset: VtsPreset) => Promise<void>
  deletePreset: (id: string) => Promise<void>
  applyPreset: (presetId: string) => Promise<{ ok: boolean; message?: string }>
  saveMacro: (macro: VtsMacro) => Promise<void>
  deleteMacro: (id: string) => Promise<void>
  runMacro: (macroId: string) => Promise<{ ok: boolean; message?: string }>
  stopMacro: () => void
  saveDeckTiles: (tiles: VtsDeckTile[]) => Promise<void>
  runDeckTile: (tileId: string) => Promise<void>
  updateObsLink: (patch: Partial<VtsObsLinkConfig>) => Promise<void>
  updatePanic: (
    patch: Partial<{ calibrateHotkeyId: string; resetPhysicsHotkeyId: string }>,
  ) => Promise<void>
  panicCalibrate: () => Promise<void>
  panicResetPhysics: () => Promise<void>
  tintModel: (params: {
    colorHex?: string
    rainbow?: boolean
    reset?: boolean
    nameContains?: string[]
  }) => Promise<{ ok: boolean; message?: string }>
  dropItem: (params: {
    fileName: string
    x?: number
    size?: number
    randomX?: boolean
  }) => Promise<{ ok: boolean; message?: string }>
  injectParameters: (
    values: Array<{ id: string; value: number; weight?: number }>,
    mode?: 'add' | 'set',
  ) => Promise<{ ok: boolean; message?: string }>
  toggleParamHold: (paramId: string, value: number) => void
  runSceneAction: (params: RpcVtsSceneActionParams) => Promise<{ ok: boolean; message?: string }>
  getStatusSnapshot: () => RpcVtsStatus
}

let vtsClient: VtsApiClient | null = null
let macroAbort: AbortController | null = null
let holdTimer: ReturnType<typeof setInterval> | null = null
let obsLinkTimer: ReturnType<typeof setTimeout> | null = null
let unsubObsLink: (() => void) | null = null

const vtsStatusListeners = new Set<(status: RpcVtsStatus) => void>()

export function subscribeVtsStatusChanged(fn: (status: RpcVtsStatus) => void): () => void {
  vtsStatusListeners.add(fn)
  return () => vtsStatusListeners.delete(fn)
}

function notifyVtsStatus() {
  const snap = vtsStore.getState().getStatusSnapshot()
  for (const fn of vtsStatusListeners) fn(snap)
}

async function appendHistory(
  kind: string,
  detail: string,
  ok: boolean,
  durationMs: number,
  payload?: unknown,
) {
  const entry: VtsOpRecord = {
    id: `vop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    detail,
    ok,
    durationMs,
    timestamp: Date.now(),
    payload,
  }
  const next = [entry, ...vtsStore.getState().history].slice(0, 200)
  vtsStore.setState({ history: next })
  await desktopKvSet(HISTORY_KEY, next)
}

export const vtsStore = createStore<VtsStoreState>((set, get) => ({
  instances: [{ id: 'default', name: '本机 VTS 默认实例', wsUrl: 'ws://127.0.0.1:8001' }],
  activeInstanceId: 'default',
  connecting: false,
  connected: false,
  lastError: '',
  faceFound: false,
  fps: 60,
  lastRttMs: 0,
  currentModelId: null,
  currentModelName: null,
  currentModelTransform: { positionX: 0, positionY: -0.1, size: -25, rotation: 0 },
  availableModels: [],
  hotkeys: [],
  expressions: [],
  inputParameters: [],
  items: [],
  presets: [
    {
      id: 'preset-center',
      name: '正中标准机位',
      positionX: 0,
      positionY: -0.1,
      size: -25,
      rotation: 0,
      timeInSeconds: 0.35,
    },
    {
      id: 'preset-corner',
      name: '右下角歌回位',
      positionX: 0.55,
      positionY: -0.4,
      size: -55,
      rotation: 0,
      timeInSeconds: 0.4,
    },
  ],
  macros: [
    {
      id: 'macro-greet',
      name: '开场挥手致意',
      steps: [
        { id: 's1', type: 'hotkey', label: '挥手', hotkeyId: 'wave_greeting' },
        { id: 's2', type: 'wait', label: '等待', waitMs: 1200 },
        { id: 's3', type: 'clearExpressions', label: '复原表情' },
      ],
    },
  ],
  deckTiles: [
    { id: 'tile-1', group: '常用', title: '挥手致意', action: { hotkeyId: 'wave_greeting' } },
    { id: 'tile-2', group: '机位', title: '标准居中', action: { presetId: 'preset-center' } },
    { id: 'tile-3', group: '机位', title: '右下角歌回', action: { presetId: 'preset-corner' } },
  ],
  obsLink: { enabled: false, debounceMs: 300, sceneToPresetId: {} },
  panic: { calibrateHotkeyId: '', resetPhysicsHotkeyId: '' },
  runningMacroId: null,
  macroProgress: 0,
  heldParams: {},
  history: [],

  async init() {
    const [instances, presets, macros, deckTiles, obsLink, panic, history] = await Promise.all([
      desktopKvGet<VtsInstanceConfig[]>(INSTANCES_KEY),
      desktopKvGet<VtsPreset[]>(PRESETS_KEY),
      desktopKvGet<VtsMacro[]>(MACROS_KEY),
      desktopKvGet<VtsDeckTile[]>(DECK_KEY),
      desktopKvGet<VtsObsLinkConfig>(OBS_LINK_KEY),
      desktopKvGet<{ calibrateHotkeyId: string; resetPhysicsHotkeyId: string }>(PANIC_KEY),
      desktopKvGet<VtsOpRecord[]>(HISTORY_KEY),
    ])
    set((s) => ({
      instances: instances && instances.length > 0 ? instances : s.instances,
      presets: presets ?? s.presets,
      macros: macros ?? s.macros,
      deckTiles: deckTiles ?? s.deckTiles,
      obsLink: obsLink ?? s.obsLink,
      panic: panic ?? s.panic,
      history: history ?? [],
    }))

    if (!unsubObsLink) {
      unsubObsLink = subscribeObsSceneChanged((sceneName) => {
        const cfg = get().obsLink
        if (!cfg.enabled) return
        const presetId = cfg.sceneToPresetId[sceneName]
        if (!presetId) return
        if (obsLinkTimer) clearTimeout(obsLinkTimer)
        obsLinkTimer = setTimeout(() => {
          void get().applyPreset(presetId)
        }, cfg.debounceMs || 300)
      })
    }

    if (desktopAuthStore.getState().isDemoMode) {
      set({
        connected: true,
        faceFound: true,
        fps: 60,
        lastRttMs: 3,
        currentModelId: 'demo-star-model',
        currentModelName: '星汐 v2.0 Live2D',
        availableModels: [
          { modelID: 'demo-star-model', modelName: '星汐 v2.0 Live2D', modelLoaded: true },
        ],
        hotkeys: [
          { hotkeyID: 'wave_greeting', name: '挥手打招呼', type: 'TriggerAnimation' },
          { hotkeyID: 'heart_eyes', name: '星星眼', type: 'ToggleExpression' },
        ],
        expressions: [
          { file: 'singing.exp3.json', name: '唱歌', active: false },
          { file: 'blush.exp3.json', name: '害羞', active: false },
        ],
        inputParameters: [
          { name: 'FaceAngleX', value: 0, min: -30, max: 30, defaultValue: 0 },
          { name: 'MouthOpen', value: 0.2, min: 0, max: 1, defaultValue: 0 },
        ],
      })
    }
  },

  async saveInstances(instances, activeId) {
    set((s) => ({
      instances,
      activeInstanceId: activeId ?? s.activeInstanceId,
    }))
    await desktopKvSet(INSTANCES_KEY, instances)
  },

  async connect(instanceId) {
    const targetId = instanceId ?? get().activeInstanceId
    const inst = get().instances.find((i) => i.id === targetId) ?? get().instances[0]
    if (!inst) return false

    if (desktopAuthStore.getState().isDemoMode) {
      set({ connected: true, connecting: false, lastError: '' })
      notifyVtsStatus()
      return true
    }

    get().disconnect()
    set({ connecting: true, lastError: '', activeInstanceId: inst.id })
    try {
      const { ApiClient } = await import('vtubestudio')
      let savedToken = inst.authToken
      const client = new ApiClient({
        url: inst.wsUrl,
        pluginName: 'VTsuru Client',
        pluginDeveloper: 'VTsuru',
        authTokenGetter: () => savedToken ?? null,
        authTokenSetter: async (token) => {
          savedToken = token
          const next = get().instances.map((i) =>
            i.id === inst.id ? { ...i, authToken: token } : i,
          )
          await get().saveInstances(next, inst.id)
        },
      })

      vtsClient = client
      // vtubestudio ApiClient 构造后会自动连接并触发 connect 事件
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('连接 VTube Studio 超时')), 6000)
        client.on('connect', () => {
          clearTimeout(timeout)
          resolve()
        })
        client.on('error', (err) => {
          clearTimeout(timeout)
          reject(err instanceof Error ? err : new Error('VTS 连接错误'))
        })
      })

      set({ connected: true, connecting: false, lastError: '' })
      await get().refreshMetadata()
      notifyVtsStatus()
      return true
    } catch (err) {
      vtsClient = null
      const msg = err instanceof Error ? err.message : '连接 VTube Studio 失败'
      set({ connected: false, connecting: false, lastError: msg })
      notifyVtsStatus()
      return false
    }
  },

  disconnect() {
    if (holdTimer) {
      clearInterval(holdTimer)
      holdTimer = null
    }
    const client = vtsClient as unknown as { disconnect?: () => void } | null
    vtsClient = null
    client?.disconnect?.()
    set({ connected: false, connecting: false })
    notifyVtsStatus()
  },

  async refreshMetadata() {
    if (!vtsClient) return
    const t0 = performance.now()
    const [curModel, modelsRes, hotkeysRes, exprRes, paramsRes, statsRes] = await Promise.all([
      vtsClient.currentModel().catch(() => null),
      vtsClient.availableModels().catch(() => null),
      vtsClient.hotkeysInCurrentModel({}).catch(() => null),
      vtsClient.expressionState({ details: false }).catch(() => null),
      vtsClient.inputParameterList().catch(() => null),
      vtsClient.statistics().catch(() => null),
    ])

    set({
      lastRttMs: Math.round(performance.now() - t0),
      fps: statsRes?.framerate ?? 60,
      currentModelId: curModel?.modelID ?? null,
      currentModelName: curModel?.modelName ?? null,
      currentModelTransform: curModel?.modelPosition
        ? {
            positionX: curModel.modelPosition.positionX,
            positionY: curModel.modelPosition.positionY,
            size: curModel.modelPosition.size,
            rotation: curModel.modelPosition.rotation,
          }
        : get().currentModelTransform,
      availableModels:
        modelsRes?.availableModels?.map((m) => ({
          modelID: m.modelID,
          modelName: m.modelName,
          modelLoaded: m.modelLoaded,
        })) ?? [],
      hotkeys:
        hotkeysRes?.availableHotkeys?.map((h) => ({
          hotkeyID: h.hotkeyID,
          name: h.name,
          type: String(h.type),
          file: h.file,
        })) ?? [],
      expressions:
        exprRes?.expressions?.map((e) => ({
          file: e.file,
          name: e.name,
          active: e.active,
        })) ?? [],
      inputParameters:
        paramsRes?.defaultParameters?.map((p) => ({
          name: p.name,
          value: p.value,
          min: p.min,
          max: p.max,
          defaultValue: p.defaultValue,
        })) ?? [],
    })
    notifyVtsStatus()
  },

  async loadModel(modelId) {
    const t0 = performance.now()
    if (desktopAuthStore.getState().isDemoMode) {
      set({ currentModelId: modelId })
      await appendHistory('loadModel', modelId, true, 5, { modelId })
      return { ok: true }
    }
    if (!vtsClient) return { ok: false, message: 'VTS 未连接' }
    await vtsClient.modelLoad({ modelID: modelId })
    await get().refreshMetadata()
    await appendHistory('loadModel', modelId, true, Math.round(performance.now() - t0), { modelId })
    return { ok: true }
  },

  async triggerHotkey(hotkeyId) {
    const t0 = performance.now()
    if (desktopAuthStore.getState().isDemoMode) {
      await appendHistory('triggerHotkey', hotkeyId, true, 4, { hotkeyId })
      return { ok: true }
    }
    if (!vtsClient) return { ok: false, message: 'VTS 未连接' }
    await vtsClient.hotkeyTrigger({ hotkeyID: hotkeyId })
    await appendHistory('triggerHotkey', hotkeyId, true, Math.round(performance.now() - t0), {
      hotkeyId,
    })
    return { ok: true }
  },

  async setExpression(expressionFile, active) {
    const t0 = performance.now()
    if (desktopAuthStore.getState().isDemoMode) {
      set((s) => ({
        expressions: s.expressions.map((e) => (e.file === expressionFile ? { ...e, active } : e)),
      }))
      await appendHistory('setExpression', `${expressionFile}=${active}`, true, 4, {
        expressionFile,
        active,
      })
      return { ok: true }
    }
    if (!vtsClient) return { ok: false, message: 'VTS 未连接' }
    await vtsClient.expressionActivation({ expressionFile, active })
    set((s) => ({
      expressions: s.expressions.map((e) => (e.file === expressionFile ? { ...e, active } : e)),
    }))
    await appendHistory(
      'setExpression',
      `${expressionFile}=${active}`,
      true,
      Math.round(performance.now() - t0),
      { expressionFile, active },
    )
    notifyVtsStatus()
    return { ok: true }
  },

  async clearExpressions() {
    const actives = get().expressions.filter((e) => e.active)
    for (const expr of actives) {
      await get().setExpression(expr.file, false)
    }
  },

  async moveModel(transform) {
    const merged = { ...get().currentModelTransform, ...transform }
    set({ currentModelTransform: merged })
    if (!vtsClient) return
    await vtsClient.moveModel({
      timeInSeconds: transform.timeInSeconds ?? 0.3,
      valuesAreRelativeToModel: false,
      positionX: merged.positionX,
      positionY: merged.positionY,
      size: merged.size,
      rotation: merged.rotation,
    })
  },

  async savePreset(preset) {
    const exists = get().presets.some((p) => p.id === preset.id)
    const next = exists
      ? get().presets.map((p) => (p.id === preset.id ? preset : p))
      : [...get().presets, preset]
    set({ presets: next })
    await desktopKvSet(PRESETS_KEY, next)
    notifyVtsStatus()
  },

  async deletePreset(id) {
    const next = get().presets.filter((p) => p.id !== id)
    set({ presets: next })
    await desktopKvSet(PRESETS_KEY, next)
    notifyVtsStatus()
  },

  async applyPreset(presetId) {
    const preset = get().presets.find((p) => p.id === presetId)
    if (!preset) return { ok: false, message: '预设不存在' }
    await get().moveModel(preset)
    await appendHistory('applyPreset', preset.name, true, 12, { presetId })
    return { ok: true }
  },

  async saveMacro(macro) {
    const exists = get().macros.some((m) => m.id === macro.id)
    const next = exists
      ? get().macros.map((m) => (m.id === macro.id ? macro : m))
      : [...get().macros, macro]
    set({ macros: next })
    await desktopKvSet(MACROS_KEY, next)
    notifyVtsStatus()
  },

  async deleteMacro(id) {
    const next = get().macros.filter((m) => m.id !== id)
    set({ macros: next })
    await desktopKvSet(MACROS_KEY, next)
    notifyVtsStatus()
  },

  async runMacro(macroId) {
    const macro = get().macros.find((m) => m.id === macroId)
    if (!macro) return { ok: false, message: '宏不存在' }
    get().stopMacro()
    macroAbort = new AbortController()
    const signal = macroAbort.signal
    set({ runningMacroId: macroId, macroProgress: 0 })
    try {
      for (let i = 0; i < macro.steps.length; i += 1) {
        if (signal.aborted) break
        const step = macro.steps[i]
        if (!step) continue
        set({ macroProgress: Math.round(((i + 1) / Math.max(1, macro.steps.length)) * 100) })
        if (step.type === 'hotkey' && step.hotkeyId) {
          await get().triggerHotkey(step.hotkeyId)
        } else if (step.type === 'expression' && step.expressionFile) {
          await get().setExpression(step.expressionFile, step.expressionActive !== false)
        } else if (step.type === 'clearExpressions') {
          await get().clearExpressions()
        } else if (step.type === 'preset' && step.presetId) {
          await get().applyPreset(step.presetId)
        } else if (step.type === 'wait') {
          await new Promise((r) => setTimeout(r, step.waitMs ?? 500))
        } else if (step.type === 'injectParam' && step.paramId) {
          await get().injectParameters([{ id: step.paramId, value: step.paramValue ?? 0 }])
        } else if (step.type === 'colorTint') {
          await get().tintModel({ colorHex: step.colorHex })
        }
      }
      await appendHistory('runMacro', macro.name, true, 20, { macroId })
      return { ok: true }
    } finally {
      macroAbort = null
      set({ runningMacroId: null, macroProgress: 0 })
    }
  },

  stopMacro() {
    macroAbort?.abort()
    macroAbort = null
    set({ runningMacroId: null, macroProgress: 0 })
  },

  async saveDeckTiles(tiles) {
    set({ deckTiles: tiles })
    await desktopKvSet(DECK_KEY, tiles)
  },

  async runDeckTile(tileId) {
    const tile = get().deckTiles.find((t) => t.id === tileId)
    if (!tile) return
    await get().runSceneAction(tile.action)
  },

  async updateObsLink(patch) {
    const next = { ...get().obsLink, ...patch }
    set({ obsLink: next })
    await desktopKvSet(OBS_LINK_KEY, next)
    notifyVtsStatus()
  },

  async updatePanic(patch) {
    const next = { ...get().panic, ...patch }
    set({ panic: next })
    await desktopKvSet(PANIC_KEY, next)
  },

  async panicCalibrate() {
    const id = get().panic.calibrateHotkeyId
    if (id) await get().triggerHotkey(id)
  },

  async panicResetPhysics() {
    const id = get().panic.resetPhysicsHotkeyId
    if (id) {
      await get().triggerHotkey(id)
      return
    }
    if (vtsClient) {
      await vtsClient.setCurrentModelPhysics({
        strengthOverrides: [],
        windOverrides: [],
      })
    }
  },

  async tintModel(params) {
    if (desktopAuthStore.getState().isDemoMode) {
      await appendHistory(
        'tintModel',
        params.colorHex || (params.reset ? 'reset' : 'rainbow'),
        true,
        5,
      )
      return { ok: true }
    }
    if (!vtsClient) return { ok: false, message: 'VTS 未连接' }
    const clean = (params.colorHex || '#FFFFFF').replace('#', '')
    const r = params.reset ? 255 : Number.parseInt(clean.slice(0, 2), 16) || 255
    const g = params.reset ? 255 : Number.parseInt(clean.slice(2, 4), 16) || 255
    const b = params.reset ? 255 : Number.parseInt(clean.slice(4, 6), 16) || 255
    await vtsClient.colorTint({
      colorTint: { colorR: r, colorG: g, colorB: b, colorA: 255, mixWithSceneLightingColor: 1 },
      artMeshMatcher: {
        tintAll: !params.nameContains?.length,
        nameContains: params.nameContains,
        tagExact: params.rainbow ? ['jeb_'] : undefined,
      },
    })
    return { ok: true }
  },

  async dropItem(params) {
    if (desktopAuthStore.getState().isDemoMode) {
      await appendHistory('dropItem', params.fileName, true, 5)
      return { ok: true }
    }
    if (!vtsClient) return { ok: false, message: 'VTS 未连接' }
    const x = params.randomX ? Math.random() * 1.4 - 0.7 : (params.x ?? 0)
    const loaded = await vtsClient.itemLoad({
      fileName: params.fileName,
      positionX: x,
      positionY: 1.1,
      size: params.size ?? 0.3,
      fadeTime: 0.15,
    })
    if (loaded.instanceID) {
      void vtsClient.itemMove({
        itemsToMove: [
          {
            itemInstanceID: loaded.instanceID,
            timeInSeconds: 1.2,
            positionX: x,
            positionY: -1.1,
            fadeMode: 'easeOut',
          },
        ],
      })
      setTimeout(() => {
        if (!loaded.instanceID) return
        void vtsClient
          ?.itemUnload({
            instanceIDs: [loaded.instanceID],
            fileNames: [],
            unloadAllInScene: false,
            unloadAllLoadedByThisPlugin: false,
            allowUnloadingItemsLoadedByUserOrOtherPlugins: false,
          })
          .catch(() => {})
      }, 3000)
    }
    return { ok: true }
  },

  async injectParameters(values, mode = 'set') {
    if (desktopAuthStore.getState().isDemoMode) {
      set((s) => ({
        inputParameters: s.inputParameters.map((p) => {
          const hit = values.find((v) => v.id === p.name)
          return hit ? { ...p, value: mode === 'add' ? p.value + hit.value : hit.value } : p
        }),
      }))
      return { ok: true }
    }
    if (!vtsClient) return { ok: false, message: 'VTS 未连接' }
    await vtsClient.injectParameterData({
      mode,
      parameterValues: values.map((v) => ({ id: v.id, value: v.value, weight: v.weight ?? 1 })),
    })
    return { ok: true }
  },

  toggleParamHold(paramId, value) {
    const next = { ...get().heldParams }
    if (next[paramId]) {
      delete next[paramId]
    } else {
      next[paramId] = { value, weight: 1 }
    }
    set({ heldParams: next })
    const keys = Object.keys(next)
    if (keys.length === 0 && holdTimer) {
      clearInterval(holdTimer)
      holdTimer = null
    } else if (keys.length > 0 && !holdTimer) {
      holdTimer = setInterval(() => {
        const current = Object.entries(get().heldParams).map(([id, cfg]) => ({
          id,
          value: cfg.value,
          weight: cfg.weight,
        }))
        if (current.length > 0) {
          void get().injectParameters(current, 'set')
        }
      }, 120)
    }
  },

  async runSceneAction(params) {
    if (params.presetId) return get().applyPreset(params.presetId)
    if (params.expressionFile)
      return get().setExpression(params.expressionFile, params.expressionActive ?? true)
    if (params.hotkeyId) return get().triggerHotkey(params.hotkeyId)
    if (params.macroId) return get().runMacro(params.macroId)
    return { ok: false, message: '未指定有效 VTS 动作' }
  },

  getStatusSnapshot() {
    const s = get()
    return {
      connected: s.connected,
      modelName: s.currentModelName,
      presets: s.presets.map((p) => ({ id: p.id, name: p.name })),
      expressions: s.expressions.map((e) => ({ file: e.file, name: e.name, active: e.active })),
      hotkeys: s.hotkeys.map((h) => ({ hotkeyID: h.hotkeyID, name: h.name, type: h.type })),
      macros: s.macros.map((m) => ({ id: m.id, name: m.name })),
      obsLinkEnabled: s.obsLink.enabled,
    }
  },
}))

export function useVtsStore<T>(selector: (state: VtsStoreState) => T): T {
  return useStore(vtsStore, selector)
}
