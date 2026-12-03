import type { RpcVtsSceneActionParams, RpcVtsStatus } from '@vtsuru/platform/rpc'
import type { ApiClient as VtsApiClient } from 'vtubestudio'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { desktopKvGet, desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'
import { desktopAuthStore } from './desktopAuthStore'
import { subscribeObsSceneChanged } from './obsStore'
import type { VtsHotkeyCustomization } from './vtsHotkeyCustomizations'
import { runVtsMacroStep } from './vtsMacroRuntime'
import { migrateVtsMacros, type VtsMacro } from './vtsMacros'
import {
  defaultVtsParamSlots,
  inactiveVtsParamSlots,
  injectVtsParamSlots,
  type VtsParamSlot,
} from './vtsParamSlots'
import { runVueDeckAction, type VueDeckAction } from './vtsProfileDeck'
import { importVtsProfileFile, parseVtsProfileFile } from './vtsProfileFile'
import {
  currentProfileKey,
  findVtsProfile,
  persistVtsProfileSelection,
  profileFields,
  profilesKey,
  snapshotVtsProfile,
  uniqueVtsProfileName,
  type VtsProfile,
} from './vtsProfiles'
import { moveVtsModel, runVtsStagePreview, type VtsTransform } from './vtsStagePreview'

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

type VtsAccessory = {
  id: string
  name: string
  itemInstanceID: string
  visible: boolean
  fileName?: string
}
type VtsPrank = {
  id: string
  name: string
  fileName: string
  hotkeyID?: string
  dropX?: number
  dropSize?: number
  randomX?: boolean
}

export interface VtsDeckTile {
  id: string
  group: string
  title: string
  color?: string
  shortcut?: string
  action:
    | RpcVtsSceneActionParams
    | VueDeckAction
    | { postProcessing: { enabled: boolean; preset?: string } }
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

export interface VtsHotkeyItem {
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
const {
  hotkeyCustomizations: HOTKEY_CUSTOM_KEY,
  paramSlots: PARAM_SLOTS_KEY,
  presets: PRESETS_KEY,
  macros: MACROS_KEY,
  accessories: ACCESSORIES_KEY,
  pranks: PRANKS_KEY,
  deckTiles: DECK_KEY,
  obsLink: OBS_LINK_KEY,
  panic: PANIC_KEY,
} = profileFields
const HISTORY_KEY = 'vts.history'

type VtsPostProcessing = Pick<
  Awaited<ReturnType<VtsApiClient['postProcessingList']>>,
  | 'postProcessingSupported'
  | 'postProcessingActive'
  | 'canSendPostProcessingUpdateRequestRightNow'
  | 'presetIsActive'
  | 'activePreset'
  | 'postProcessingPresets'
>

const demoPostProcessing: VtsPostProcessing = {
  postProcessingSupported: true,
  postProcessingActive: false,
  canSendPostProcessingUpdateRequestRightNow: true,
  presetIsActive: false,
  activePreset: '',
  postProcessingPresets: ['暖色柔光', '冷色电影'],
}

type VtsPhysics = Awaited<ReturnType<VtsApiClient['getCurrentModelPhysics']>>
type VtsPhysicsOverride = {
  groupId: string
  strength: number
  wind: number
  setBaseValue: boolean
  overrideSeconds: number
}

const demoPhysics: VtsPhysics = {
  modelLoaded: true,
  modelName: '星汐 v2.0 Live2D',
  modelID: 'demo-star-model',
  modelHasPhysics: true,
  physicsSwitchedOn: true,
  usingLegacyPhysics: false,
  physicsFPSSetting: 60,
  baseStrength: 50,
  baseWind: 0,
  apiPhysicsOverrideActive: false,
  apiPhysicsOverridePluginName: '',
  physicsGroups: [{ groupID: 'hair', groupName: '头发', strengthMultiplier: 1, windMultiplier: 1 }],
}

type VtsArtMeshList = Awaited<ReturnType<VtsApiClient['artMeshList']>>
type VtsTintMatcher = Pick<
  Parameters<VtsApiClient['colorTint']>[0]['artMeshMatcher'],
  'nameExact' | 'nameContains' | 'tagExact'
>

export interface VtsStoreState {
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
  artMeshes: VtsArtMeshList | null
  physics: VtsPhysics | null
  postProcessing: VtsPostProcessing | null
  currentModelTransform: { positionX: number; positionY: number; size: number; rotation: number }
  availableModels: VtsModelItem[]
  hotkeys: VtsHotkeyItem[]
  hotkeyCustomizations: VtsHotkeyCustomization[]
  saveHotkeyCustomization: (id: string, value?: VtsHotkeyCustomization) => Promise<void>
  expressions: VtsExpressionItem[]
  inputParameters: VtsParamItem[]
  items: Array<{ fileName: string; loadedCount: number; instanceID?: string }>
  presets: VtsPreset[]
  macros: VtsMacro[]
  accessories: VtsAccessory[]
  pranks: VtsPrank[]
  deckTiles: VtsDeckTile[]
  profiles: VtsProfile[]
  currentProfileId: string | null
  obsLink: VtsObsLinkConfig
  panic: { calibrateHotkeyId: string; resetPhysicsHotkeyId: string }
  runningMacroId: string | null
  macroProgress: number
  paramSlots: VtsParamSlot[]
  heldSlotIds: string[]
  saveParamSlot: (slot: VtsParamSlot) => Promise<void>
  deleteParamSlot: (id: string) => Promise<void>
  stopParamHolds: () => void
  history: VtsOpRecord[]
  init: () => Promise<void>
  createProfile: (name: string) => Promise<void>
  importProfile: (value: unknown) => Promise<void>
  saveProfile: (profile: VtsProfile) => Promise<void>
  captureProfile: (id: string) => Promise<void>
  applyProfile: (id: string) => Promise<void>
  deleteProfile: (id: string) => Promise<void>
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
  setAccessoryVisible: (id: string, visible: boolean) => Promise<void>
  runPrank: (id: string) => Promise<{ ok: boolean; message?: string }>
  refreshPostProcessing: () => Promise<void>
  addPostProcessingTile: (preset?: string) => Promise<void>
  setPostProcessing: (enabled: boolean, preset?: string, fadeTime?: number) => Promise<void>
  saveDeckTiles: (tiles: VtsDeckTile[]) => Promise<void>
  runDeckTile: (tileId: string) => Promise<void>
  updateObsLink: (patch: Partial<VtsObsLinkConfig>) => Promise<void>
  updatePanic: (
    patch: Partial<{ calibrateHotkeyId: string; resetPhysicsHotkeyId: string }>,
  ) => Promise<void>
  panicCalibrate: () => Promise<void>
  panicResetPhysics: () => Promise<void>
  refreshModelPhysics: () => Promise<void>
  setModelPhysics: (override: VtsPhysicsOverride) => Promise<void>
  resetModelPhysics: () => Promise<void>
  selectArtMeshes: (selected: string[]) => Promise<string[] | null>
  tintModel: (params: {
    colorHex?: string
    rainbow?: boolean
    reset?: boolean
    matcher?: VtsTintMatcher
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
  toggleParamHold: (slotId: string) => void
  runSceneAction: (params: RpcVtsSceneActionParams) => Promise<{ ok: boolean; message?: string }>
  getStatusSnapshot: () => RpcVtsStatus
}

let vtsClient: VtsApiClient | null = null
let modelPreview: { abort: () => void; done: Promise<void> } | undefined
let outlineCleanup = Promise.resolve()

type VtsModelOutline = Parameters<
  Parameters<VtsApiClient['events']['modelOutline']['subscribe']>[0]
>[0]

export function observeVtsOutline(
  onOutline: (outline: VtsModelOutline) => void,
  signal: AbortSignal,
) {
  const client = vtsClient
  if (!client) return Promise.resolve()
  const subscription = outlineCleanup.then(async () => {
    if (signal.aborted || client !== vtsClient) return
    const events = client.events.modelOutline
    await events.subscribe(
      (outline) => {
        if (!signal.aborted && client === vtsClient) onOutline(outline)
      },
      { draw: false },
    )
    if (!signal.aborted) {
      await new Promise<void>((resolve) =>
        signal.addEventListener('abort', () => resolve(), { once: true }),
      )
    }
    if (client === vtsClient) await events.unsubscribe()
  })
  outlineCleanup = subscription.catch(() => {})
  return subscription
}

export function previewVtsStage(readDraft: () => VtsTransform, signal: AbortSignal) {
  const client = vtsClient
  const modelId = vtsStore.getState().currentModelId
  if (!client || !modelId) return Promise.resolve()
  const controller = new AbortController()
  const stopped = AbortSignal.any([signal, controller.signal])
  const isCurrent = () => client === vtsClient && modelId === vtsStore.getState().currentModelId
  const previous = modelPreview
  previous?.abort()
  const done = (previous?.done.catch(() => {}) ?? Promise.resolve()).then(() =>
    runVtsStagePreview(client, modelId, readDraft, isCurrent, stopped),
  )
  const session = { abort: () => controller.abort(), done }
  modelPreview = session
  return done.finally(() => {
    if (modelPreview === session) modelPreview = undefined
  })
}
let applyingProfile: Promise<void> = Promise.resolve()
let macroAbort: AbortController | null = null
let holdSession: AbortController | undefined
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
  artMeshes: null,
  physics: null,
  postProcessing: null,
  currentModelTransform: { positionX: 0, positionY: -0.1, size: -25, rotation: 0 },
  availableModels: [],
  hotkeys: [],
  hotkeyCustomizations: [],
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
  accessories: [],
  pranks: [],
  deckTiles: [
    { id: 'tile-1', group: '常用', title: '挥手致意', action: { hotkeyId: 'wave_greeting' } },
    { id: 'tile-2', group: '机位', title: '标准居中', action: { presetId: 'preset-center' } },
    { id: 'tile-3', group: '机位', title: '右下角歌回', action: { presetId: 'preset-corner' } },
  ],
  obsLink: { enabled: false, debounceMs: 300, sceneToPresetId: {} },
  panic: { calibrateHotkeyId: '', resetPhysicsHotkeyId: '' },
  profiles: [],
  currentProfileId: null,
  runningMacroId: null,
  macroProgress: 0,
  paramSlots: defaultVtsParamSlots,
  heldSlotIds: [],
  history: [],

  async init() {
    const [
      instances,
      hotkeyCustomizations,
      paramSlots,
      presets,
      macros,
      accessories,
      pranks,
      deckTiles,
      obsLink,
      panic,
      history,
      profiles,
      currentProfileId,
    ] = await Promise.all([
      desktopKvGet<VtsInstanceConfig[]>(INSTANCES_KEY),
      readPreviousDesktopKv<VtsHotkeyCustomization[]>(HOTKEY_CUSTOM_KEY),
      readPreviousDesktopKv<VtsParamSlot[]>(PARAM_SLOTS_KEY),
      readPreviousDesktopKv<VtsPreset[]>(PRESETS_KEY),
      readPreviousDesktopKv<Parameters<typeof migrateVtsMacros>[0]>(MACROS_KEY),
      readPreviousDesktopKv<VtsAccessory[]>(ACCESSORIES_KEY),
      readPreviousDesktopKv<VtsPrank[]>(PRANKS_KEY),
      desktopKvGet<VtsDeckTile[]>(DECK_KEY),
      desktopKvGet<VtsObsLinkConfig>(OBS_LINK_KEY),
      desktopKvGet<{ calibrateHotkeyId: string; resetPhysicsHotkeyId: string }>(PANIC_KEY),
      desktopKvGet<VtsOpRecord[]>(HISTORY_KEY),
      desktopKvGet<VtsProfile[]>(profilesKey),
      desktopKvGet<string>(currentProfileKey),
    ])
    set((s) => ({
      instances: instances && instances.length > 0 ? instances : s.instances,
      hotkeyCustomizations: hotkeyCustomizations ?? [],
      paramSlots: paramSlots ? inactiveVtsParamSlots(paramSlots) : s.paramSlots,
      presets: presets ?? s.presets,
      macros: macros ? migrateVtsMacros(macros) : s.macros,
      accessories: accessories ?? [],
      pranks: pranks ?? [],
      deckTiles: deckTiles ?? s.deckTiles,
      obsLink: obsLink ?? s.obsLink,
      panic: panic ?? s.panic,
      history: history ?? [],
      profiles:
        profiles?.map((profile) => ({
          ...profile,
          data: {
            ...profile.data,
            hotkeyCustomizations: profile.data.hotkeyCustomizations ?? [],
            paramSlots: inactiveVtsParamSlots(profile.data.paramSlots ?? defaultVtsParamSlots),
          },
        })) ?? [],
      currentProfileId: profiles?.some(({ id }) => id === currentProfileId)
        ? currentProfileId
        : null,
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
        artMeshes: {
          modelLoaded: true,
          artMeshNames: ['HairFront', 'HairBack', 'EyeLeft', 'EyeRight'],
          artMeshTags: ['Hair', 'Eyes'],
          artMeshGroups: [],
          numberOfArtMeshNames: 4,
          numberOfArtMeshTags: 2,
          numberOfArtMeshGroups: 0,
        },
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

  async createProfile(name) {
    const state = get()
    const baseName = name.trim() || '新配置方案'
    const profile: VtsProfile = {
      id: crypto.randomUUID(),
      name: uniqueVtsProfileName(state.profiles, baseName),
      modelId: state.currentModelId ?? undefined,
      modelName: state.currentModelName ?? undefined,
      autoApplyOnModelLoad: false,
      data: snapshotVtsProfile(state),
    }
    await state.saveProfile(profile)
  },

  async importProfile(value) {
    const file = parseVtsProfileFile(value)
    const state = get()
    const name = uniqueVtsProfileName(state.profiles, file.name)
    await state.saveProfile(importVtsProfileFile(file, crypto.randomUUID(), name, state.deckTiles))
  },

  async saveProfile(profile) {
    const { profiles } = get()
    const next = profiles.some(({ id }) => id === profile.id)
      ? profiles.map((item) => (item.id === profile.id ? profile : item))
      : [profile, ...profiles]
    await desktopKvSet(profilesKey, next)
    set({ profiles: next })
  },

  async captureProfile(id) {
    const state = get()
    const profile = findVtsProfile(state.profiles, id)
    await state.saveProfile({ ...profile, data: snapshotVtsProfile(state) })
  },

  applyProfile(id) {
    const operation = applyingProfile.then(async () => {
      const state = get()
      const profile = findVtsProfile(state.profiles, id)
      await persistVtsProfileSelection(profile)
      state.stopMacro()
      state.stopParamHolds()
      set({ ...profile.data, currentProfileId: id })
      notifyVtsStatus()
    })
    applyingProfile = operation.catch(() => {})
    return operation
  },

  async deleteProfile(id) {
    const { profiles, currentProfileId } = get()
    const next = profiles.filter((profile) => profile.id !== id)
    await desktopKvSet(profilesKey, next)
    set({ profiles: next, currentProfileId: currentProfileId === id ? null : currentProfileId })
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
      client.on('disconnect', () => {
        if (client === vtsClient) get().stopParamHolds()
      })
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
      void client.events.modelLoaded
        .subscribe(() => {
          if (client === vtsClient) void get().refreshMetadata()
        }, {})
        .catch((error: unknown) => {
          if (client === vtsClient) set({ lastError: `监听 VTS 模型加载失败：${String(error)}` })
        })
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
    modelPreview?.abort()
    get().stopMacro()
    get().stopParamHolds()
    const client = vtsClient as unknown as { disconnect?: () => void } | null
    vtsClient = null
    client?.disconnect?.()
    set({
      connected: false,
      connecting: false,
      artMeshes: null,
      physics: null,
      postProcessing: null,
    })
    notifyVtsStatus()
  },

  async refreshMetadata() {
    const client = vtsClient
    if (!client) return
    const t0 = performance.now()
    const [curModel, modelsRes, hotkeysRes, exprRes, paramsRes, statsRes, artMeshes] =
      await Promise.all([
        client.currentModel().catch(() => null),
        client.availableModels().catch(() => null),
        client.hotkeysInCurrentModel({}).catch(() => null),
        client.expressionState({ details: false }).catch(() => null),
        client.inputParameterList().catch(() => null),
        client.statistics().catch(() => null),
        client.artMeshList().catch(() => null),
      ])
    if (client !== vtsClient) return

    const previousModelId = get().currentModelId
    const currentModelId = curModel?.modelLoaded ? curModel.modelID : null
    if (currentModelId !== previousModelId) get().stopParamHolds()
    set({
      lastRttMs: Math.round(performance.now() - t0),
      fps: statsRes?.framerate ?? 60,
      currentModelId,
      currentModelName: curModel?.modelName ?? null,
      artMeshes,
      physics: get().physics?.modelID === curModel?.modelID ? get().physics : null,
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
      inputParameters: [
        ...(paramsRes?.defaultParameters ?? []),
        ...(paramsRes?.customParameters ?? []),
      ].map((p) => ({
        name: p.name,
        value: p.value,
        min: p.min,
        max: p.max,
        defaultValue: p.defaultValue,
      })),
    })
    notifyVtsStatus()
    if (currentModelId && currentModelId !== previousModelId) {
      const profile = get().profiles.find(
        (item) => item.modelId === currentModelId && item.autoApplyOnModelLoad,
      )
      if (profile) {
        await get()
          .applyProfile(profile.id)
          .catch((error: unknown) => {
            set({ lastError: `自动应用「${profile.name}」失败：${String(error)}` })
          })
      }
    }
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

  async saveHotkeyCustomization(id, value) {
    const remaining = get().hotkeyCustomizations.filter((item) => item.hotkeyID !== id)
    const next = value ? [...remaining, { ...value, hotkeyID: id }] : remaining
    await desktopKvSet(HOTKEY_CUSTOM_KEY, next)
    set({ hotkeyCustomizations: next })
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
      const result = await get().setExpression(expr.file, false)
      if (!result.ok) throw new Error(result.message)
    }
  },

  async moveModel(transform) {
    const preview = modelPreview
    if (preview) {
      preview.abort()
      await preview.done.catch(() => {})
    }
    const merged = { ...get().currentModelTransform, ...transform }
    set({ currentModelTransform: merged })
    if (vtsClient) await moveVtsModel(vtsClient, merged, transform.timeInSeconds ?? 0.3)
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
    if (!vtsClient && !desktopAuthStore.getState().isDemoMode)
      return { ok: false, message: 'VTS 未连接' }
    await get().moveModel(preset)
    await appendHistory('applyPreset', preset.name, true, 12, { presetId })
    return { ok: true }
  },

  async saveMacro(macro) {
    const exists = get().macros.some((m) => m.id === macro.id)
    const next = exists
      ? get().macros.map((m) => (m.id === macro.id ? macro : m))
      : [...get().macros, macro]
    await desktopKvSet(MACROS_KEY, next)
    set({ macros: next })
    notifyVtsStatus()
  },

  async deleteMacro(id) {
    const next = get().macros.filter((m) => m.id !== id)
    await desktopKvSet(MACROS_KEY, next)
    set({ macros: next })
    notifyVtsStatus()
  },

  async runMacro(macroId) {
    const macro = get().macros.find((m) => m.id === macroId)
    if (!macro) return { ok: false, message: '宏不存在' }
    if (!macro.steps.length) return { ok: false, message: '宏没有步骤' }
    if (!get().connected) return { ok: false, message: 'VTS 未连接' }
    if (macroAbort) return { ok: false, message: '已有宏正在执行' }
    const controller = new AbortController()
    macroAbort = controller
    const { signal } = controller
    const start = performance.now()
    let stepIndex = 0
    set({ runningMacroId: macroId, macroProgress: 0 })
    try {
      for (const step of macro.steps) {
        stepIndex++
        await runVtsMacroStep(step, get(), signal)
        signal.throwIfAborted()
        set({ macroProgress: Math.round((stepIndex / macro.steps.length) * 100) })
      }
      await appendHistory('runMacro', macro.name, true, Math.round(performance.now() - start), {
        macroId,
      })
      return { ok: true }
    } catch (error) {
      const message = signal.aborted
        ? '宏已中止'
        : `第 ${stepIndex} 步：${error instanceof Error ? error.message : String(error)}`
      controller.abort()
      await appendHistory(
        'runMacro',
        `${macro.name}：${message}`,
        false,
        Math.round(performance.now() - start),
        { macroId, stepIndex },
      )
      return { ok: false, message }
    } finally {
      if (macroAbort === controller) {
        macroAbort = null
        set({ runningMacroId: null, macroProgress: 0 })
      }
    }
  },

  stopMacro() {
    macroAbort?.abort()
    macroAbort = null
    set({ runningMacroId: null, macroProgress: 0 })
  },

  async refreshPostProcessing() {
    if (desktopAuthStore.getState().isDemoMode) {
      set({ postProcessing: get().postProcessing ?? demoPostProcessing })
      return
    }
    const client = vtsClient
    if (!client) throw new Error('VTS 未连接')
    const postProcessing = await client.postProcessingList({ fillPostProcessingPresetsArray: true })
    if (client === vtsClient) set({ postProcessing })
  },

  async setPostProcessing(enabled, preset, fadeTime = 0.3) {
    const current = get().postProcessing
    if (desktopAuthStore.getState().isDemoMode) {
      const previous = current ?? demoPostProcessing
      const activePreset = enabled ? (preset ?? previous.activePreset) : ''
      set({
        postProcessing: {
          ...previous,
          postProcessingActive: enabled,
          presetIsActive: Boolean(activePreset),
          activePreset,
        },
      })
    } else {
      const client = vtsClient
      if (!client) throw new Error('VTS 未连接')
      const status = await client.postProcessingUpdate({
        postProcessingOn: enabled,
        setPostProcessingPreset: Boolean(enabled && preset),
        presetToSet: enabled ? preset : undefined,
        postProcessingFadeTime: fadeTime,
      })
      const previous = get().postProcessing
      if (client === vtsClient && previous) set({ postProcessing: { ...previous, ...status } })
    }
    await appendHistory('postProcessing', enabled ? preset || '开启滤镜' : '关闭滤镜', true, 0)
  },

  async addPostProcessingTile(preset) {
    const tiles = get().deckTiles
    const enabled = preset !== undefined
    if (
      tiles.some(
        ({ action }) => 'postProcessing' in action && action.postProcessing.preset === preset,
      )
    )
      return
    await get().saveDeckTiles([
      ...tiles,
      {
        id: crypto.randomUUID(),
        group: '视觉',
        title: preset ?? '关闭滤镜',
        action: { postProcessing: { enabled, preset } },
      },
    ])
  },

  async setAccessoryVisible(id, visible) {
    const binding = get().accessories.find((item) => item.id === id)
    if (!binding?.itemInstanceID) throw new Error('找不到配饰绑定')
    if (!desktopAuthStore.getState().isDemoMode) {
      if (!vtsClient) throw new Error('VTS 未连接')
      const request = { itemInstanceID: binding.itemInstanceID, opacity: visible ? 1 : 0 }
      await vtsClient.itemAnimationControl(
        request as Parameters<VtsApiClient['itemAnimationControl']>[0],
      )
    }
    const next = get().accessories.map((item) => (item.id === id ? { ...item, visible } : item))
    await desktopKvSet(ACCESSORIES_KEY, next)
    set({ accessories: next })
  },

  async runPrank(id) {
    const prank = get().pranks.find((item) => item.id === id)
    if (!prank) return { ok: false, message: '找不到整活绑定' }
    if (prank.hotkeyID) return get().triggerHotkey(prank.hotkeyID)
    if (!prank.fileName) return { ok: false, message: '整活未绑定道具文件或热键' }
    return get().dropItem({
      fileName: prank.fileName,
      x: prank.dropX,
      size: prank.dropSize,
      randomX: prank.randomX,
    })
  },

  async saveDeckTiles(tiles) {
    set({ deckTiles: tiles })
    await desktopKvSet(DECK_KEY, tiles)
  },

  async runDeckTile(tileId) {
    const tile = get().deckTiles.find((t) => t.id === tileId)
    if (!tile) return
    if ('postProcessing' in tile.action) {
      const { enabled, preset } = tile.action.postProcessing
      await get().setPostProcessing(enabled, preset)
      return
    }
    const state = get()
    const result =
      'vueDeck' in tile.action
        ? await runVueDeckAction(tile, tile.action.vueDeck, state)
        : await state.runSceneAction(tile.action)
    if (result && !result.ok) throw new Error(result.message ?? '操作执行失败')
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
    if (get().connected) await get().resetModelPhysics()
  },

  async refreshModelPhysics() {
    if (desktopAuthStore.getState().isDemoMode) {
      set({ physics: get().physics ?? demoPhysics })
      return
    }
    const client = vtsClient
    if (!client) throw new Error('VTS 未连接')
    const { currentModelId } = get()
    const physics = await client.getCurrentModelPhysics()
    if (client !== vtsClient || currentModelId !== get().currentModelId) return
    set({ physics })
  },

  async setModelPhysics({ groupId, strength, wind, setBaseValue, overrideSeconds }) {
    if (desktopAuthStore.getState().isDemoMode) {
      const physics = get().physics ?? demoPhysics
      set({
        physics: {
          ...physics,
          baseStrength: setBaseValue && !groupId ? strength : physics.baseStrength,
          baseWind: setBaseValue && !groupId ? wind : physics.baseWind,
        },
      })
      return
    }
    const client = vtsClient
    if (!client) throw new Error('VTS 未连接')
    const entry = { id: groupId, setBaseValue, overrideSeconds }
    await client.setCurrentModelPhysics({
      strengthOverrides: [{ ...entry, value: strength }],
      windOverrides: [{ ...entry, value: wind }],
    })
  },

  async resetModelPhysics() {
    await get().setModelPhysics({
      groupId: '',
      strength: 0,
      wind: 0,
      setBaseValue: false,
      overrideSeconds: 0.5,
    })
  },

  async selectArtMeshes(selected) {
    if (desktopAuthStore.getState().isDemoMode) return null
    const client = vtsClient
    if (!client) throw new Error('VTS 未连接')
    const { currentModelId } = get()
    const result = await client.artMeshSelection(
      {
        requestedArtMeshCount: 0,
        activeArtMeshes: selected,
        textOverride: '选择要染色的模型部位',
        helpOverride: '完成后确认，所选部位会同步至 VTsuru',
      },
      { timeout: 120_000 },
    )
    if (client !== vtsClient || get().currentModelId !== currentModelId) return null
    return result.success ? result.activeArtMeshes : null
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
    if (!params.reset && !params.rainbow && !/^[0-9a-f]{6}$/i.test(clean))
      return { ok: false, message: '颜色须为六位十六进制值' }
    const rgb = params.reset || params.rainbow ? 0xffffff : Number.parseInt(clean, 16)
    const { matcher } = params
    const response = await vtsClient.colorTint({
      colorTint: {
        colorR: (rgb >> 16) & 255,
        colorG: (rgb >> 8) & 255,
        colorB: rgb & 255,
        colorA: 255,
        ...(params.rainbow ? { jeb_: true as const } : {}),
      },
      artMeshMatcher: {
        tintAll: matcher === undefined,
        ...matcher,
      },
    })
    return response.matchedArtMeshes > 0
      ? { ok: true }
      : { ok: false, message: '没有匹配的模型部位' }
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

  async saveParamSlot(slot) {
    const { paramSlots } = get()
    const saved = { ...slot, hold: false }
    const next = paramSlots.some(({ id }) => id === slot.id)
      ? paramSlots.map((item) => (item.id === slot.id ? saved : item))
      : [...paramSlots, saved]
    await desktopKvSet(PARAM_SLOTS_KEY, next)
    set({ paramSlots: next })
  },

  async deleteParamSlot(id) {
    const { paramSlots, heldSlotIds } = get()
    if (heldSlotIds.includes(id)) get().toggleParamHold(id)
    const next = paramSlots.filter((slot) => slot.id !== id)
    await desktopKvSet(PARAM_SLOTS_KEY, next)
    set({ paramSlots: next })
  },

  stopParamHolds() {
    holdSession?.abort()
    holdSession = undefined
    set({ heldSlotIds: [] })
  },

  toggleParamHold(id) {
    const state = get()
    if (!state.connected) return
    const ids = state.heldSlotIds.includes(id)
      ? state.heldSlotIds.filter((item) => item !== id)
      : [...state.heldSlotIds, id]
    if (ids.length === 0) return state.stopParamHolds()
    set({ heldSlotIds: ids })
    if (holdSession) return
    const session = new AbortController()
    holdSession = session
    async function tick() {
      if (session.signal.aborted) return
      const { paramSlots, heldSlotIds, injectParameters } = get()
      try {
        await injectVtsParamSlots(
          paramSlots.filter((slot) => heldSlotIds.includes(slot.id)),
          injectParameters,
          session.signal,
        )
      } catch (error) {
        if (session.signal.aborted) return
        get().stopParamHolds()
        set({ lastError: `保持 VTS 参数失败：${String(error)}` })
        return
      }
      if (!session.signal.aborted) setTimeout(() => void tick(), 120)
    }
    void tick()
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
