export interface RpcDanmakuPayload {
  type?: number
  msg?: string
  num?: number
  price?: number
  time?: number
  uId?: number
  ouId?: string
  uName?: string
  uFace?: string
  guardLevel?: number
  medalLevel?: number
  medalName?: string
  [key: string]: unknown
}

export const RPC_PORT = 29304
export const RPC_HEALTH_URL = `http://127.0.0.1:${RPC_PORT}/health`
export const RPC_WS_URL = `ws://127.0.0.1:${RPC_PORT}/rpc`
export const RPC_MIN_CLIENT_VERSION = '0.1.9'

export const WRITE_ALLOWED_HOSTS = new Set([
  'vtsuru.suki.club',
  'vtsuru.live',
  'localhost',
  '127.0.0.1',
  'tauri.localhost',
])

export type DanmakuEventName =
  | 'danmaku'
  | 'gift'
  | 'sc'
  | 'guard'
  | 'enter'
  | 'scDel'
  | 'follow'
  | 'like'

export const DANMAKU_EVENT_NAMES: readonly DanmakuEventName[] = [
  'danmaku',
  'gift',
  'sc',
  'guard',
  'enter',
  'scDel',
  'follow',
  'like',
]

export interface RpcHealth {
  name: string
  version: string
  rpc: boolean
  apiLevel?: number
  features?: string[]
}

export interface SendResult {
  code: number
  message?: string
}

export interface RpcObsStatus {
  connected: boolean
  address: string
  scenes: string[]
  currentScene: string
  baseWidth: number
  baseHeight: number
  streaming?: boolean
  recording?: boolean
  recordPaused?: boolean
  virtualCamActive?: boolean
  replayBufferActive?: boolean
  fps?: number
  kbps?: number
}

export interface RpcObsSceneItemRef {
  sceneItemId: number
  sourceName: string
  inputKind: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  enabled: boolean
}

export interface RpcObsSceneItemsResult {
  sceneName: string
  baseWidth: number
  baseHeight: number
  items: RpcObsSceneItemRef[]
}

export interface RpcObsUpsertBrowserSourceParams {
  sceneName: string
  sourceName: string
  url: string
  width: number
  height: number
}

export interface RpcObsUpsertBrowserSourceResult {
  ok: boolean
  created?: boolean
  sceneItemId?: number
  message?: string
}

export interface RpcObsSourceScreenshotParams {
  sourceName: string
  width?: number
  height?: number
}

export interface RpcObsSourceScreenshotResult {
  ok: boolean
  imageData?: string
  message?: string
}

export type RpcObsSceneLayoutItem =
  | {
      kind: 'browser-slot'
      sourceName: string
      url: string
      width: number
      height: number
    }
  | {
      kind: 'obs-source'
      sourceName: string
      visible: boolean
      applyTransform: boolean
      x: number
      y: number
      width: number
      height: number
      rotation: number
      crop?: {
        top: number
        right: number
        bottom: number
        left: number
      }
    }

export interface RpcObsSyncSceneLayoutParams {
  sceneName: string
  canvasWidth: number
  canvasHeight: number
  items: RpcObsSceneLayoutItem[]
  unusedBrowserSlots?: Array<{
    sourceName: string
    url: string
    width: number
    height: number
  }>
}

export interface RpcObsSyncSceneLayoutResult {
  ok: boolean
  message?: string
  warnings?: string[]
  syncedCount?: number
}

export interface RpcObsFilterCapabilities {
  filterKinds: string[]
  hasShaderFilter: boolean
  hasCompositeBlur: boolean
  canStageLocalAssets: boolean
}

export interface RpcObsManagedFilterItem {
  filterName: string
  filterKind: string
  enabled: boolean
  settings: Record<string, unknown>
}

export interface RpcObsSyncFiltersParams {
  sourceName: string
  managedPrefix?: string
  filters: RpcObsManagedFilterItem[]
}

export interface RpcObsSyncFiltersResult {
  ok: boolean
  message?: string
  appliedCount?: number
  warnings?: string[]
}

export interface RpcObsStageFilterAssetParams {
  fileName: string
  content?: string
  url?: string
}

export interface RpcObsStageFilterAssetResult {
  ok: boolean
  localPath?: string
  message?: string
}

export interface RpcVtsStatus {
  connected: boolean
  modelName: string | null
  presets: Array<{ id: string; name: string }>
  expressions: Array<{ file: string; name: string; active: boolean }>
  hotkeys: Array<{ hotkeyID: string; name: string; type: string }>
  macros: Array<{ id: string; name: string }>
  obsLinkEnabled: boolean
}

export interface RpcVtsSceneActionParams {
  presetId?: string
  expressionFile?: string
  expressionActive?: boolean
  hotkeyId?: string
  macroId?: string
}

export interface RpcCapabilitiesResult {
  version: string
  apiLevel: number
  os: string
  arch: string
  features: string[]
  internalActions: string[]
}

export interface RpcHttpRequest {
  url: string
  method?: string
  headers?: Record<string, string>
  query?: Record<string, string | number | boolean | null | undefined>
  bodyText?: string
  bodyBase64?: string
  bodyJson?: unknown
  bodyForm?: Record<string, string | number | boolean | null | undefined>
  timeoutMs?: number
  responseType?: 'text' | 'json' | 'base64'
  authProfile?: 'none' | 'bili-main'
  useWbi?: boolean
  includeCsrf?: boolean
}

export interface RpcHttpResponse {
  status: number
  ok: boolean
  finalUrl: string
  headers: Record<string, string>
  bodyText?: string
  bodyBase64?: string
  json?: unknown
}

export interface RpcStreamProxyRequest {
  url?: string
  headers?: Record<string, string>
  contentTypeHint?: string
  biliDash?: {
    bvid?: string
    aid?: number
    cid?: number
    qn?: number
  }
}

export interface RpcStreamProxyResult {
  url: string
  expiresAt: number
}

export interface RpcLocalFileEntry {
  fileId: string
  dirRoot: string
  relativePath: string
  fileName: string
  ext: string
  size: number
  fingerprint: string
}

export interface RpcFsResolveQuery {
  scope?: string
  fileId?: string
  relativePath?: string
  fingerprint?: string
  fileName?: string
}

export interface ServerFunctions {
  hello: () => Promise<{ version: string; accountId?: number; uid?: number }>
  danmakuSubscribe: (events: DanmakuEventName[]) => Promise<{ ok: true }>
  danmakuUnsubscribe: () => Promise<{ ok: true }>
  danmakuSend: (roomId: number, message: string) => Promise<SendResult>
  messageSend: (userId: number, message: string) => Promise<SendResult>
  obsGetStatus: () => Promise<RpcObsStatus>
  obsSwitchScene: (sceneName: string) => Promise<{ ok: boolean; message?: string }>
  obsGetSceneItems: (sceneName?: string) => Promise<RpcObsSceneItemsResult>
  obsUpsertBrowserSource: (
    params: RpcObsUpsertBrowserSourceParams,
  ) => Promise<RpcObsUpsertBrowserSourceResult>
  obsGetSourceScreenshot: (
    params: RpcObsSourceScreenshotParams,
  ) => Promise<RpcObsSourceScreenshotResult>
  obsSyncSceneLayout: (params: RpcObsSyncSceneLayoutParams) => Promise<RpcObsSyncSceneLayoutResult>
  obsGetFilterCapabilities: () => Promise<RpcObsFilterCapabilities>
  obsSyncSourceFilters: (params: RpcObsSyncFiltersParams) => Promise<RpcObsSyncFiltersResult>
  obsStageFilterAsset: (
    params: RpcObsStageFilterAssetParams,
  ) => Promise<RpcObsStageFilterAssetResult>
  obsSaveReplayBuffer: () => Promise<{ ok: boolean; savedPath?: string; message: string }>
  obsToggleStream: (streaming: boolean) => Promise<{ ok: boolean; message?: string }>
  obsToggleRecord: (recording: boolean) => Promise<{ ok: boolean; message?: string }>
  obsPauseRecord: (paused: boolean) => Promise<{ ok: boolean; message?: string }>
  obsToggleVirtualCam: (active: boolean) => Promise<{ ok: boolean; message?: string }>
  obsToggleSource: (
    sceneName: string,
    sourceName: string,
    visible: boolean,
  ) => Promise<{ ok: boolean; message?: string }>
  obsToggleReplayBuffer: (active: boolean) => Promise<{ ok: boolean; message?: string }>
  obsSubscribeEvents: () => Promise<{ ok: true }>
  obsUnsubscribeEvents: () => Promise<{ ok: true }>
  vtsGetStatus: () => Promise<RpcVtsStatus>
  vtsRunSceneAction: (params: RpcVtsSceneActionParams) => Promise<{ ok: boolean; message?: string }>
  vtsLoadModel: (modelId: string) => Promise<{ ok: boolean; message?: string }>
  vtsTintModel: (params: {
    colorHex?: string
    rainbow?: boolean
    reset?: boolean
    nameContains?: string[]
  }) => Promise<{ ok: boolean; message?: string }>
  vtsDropItem: (params: {
    fileName: string
    x?: number
    size?: number
    randomX?: boolean
  }) => Promise<{ ok: boolean; message?: string }>
  vtsInjectParameters: (params: {
    values: Array<{ id: string; value: number; weight?: number }>
    mode?: 'add' | 'set'
  }) => Promise<{ ok: boolean; message?: string }>
  vtsSubscribeEvents: () => Promise<{ ok: true }>
  vtsUnsubscribeEvents: () => Promise<{ ok: true }>
  ttsSpeak: (text: string) => Promise<{ ok: boolean; message?: string }>
  roomUpdateTitle?: (roomId: number, title: string) => Promise<{ ok: boolean; message?: string }>
  roomBanUser?: (
    roomId: number,
    uid: number,
    hour?: number,
  ) => Promise<{ ok: boolean; message?: string }>
  roomUnbanUser?: (roomId: number, uid: number) => Promise<{ ok: boolean; message?: string }>
  getCapabilities: () => Promise<RpcCapabilitiesResult>
  httpRequest: (req: RpcHttpRequest) => Promise<RpcHttpResponse>
  createStreamProxy: (req: RpcStreamProxyRequest) => Promise<RpcStreamProxyResult>
  fsGetAuthorizedDirs: (scope?: string) => Promise<string[]>
  fsPickAndAuthorizeDir: (scope?: string) => Promise<string | null>
  fsRemoveAuthorizedDir: (dir: string, scope?: string) => Promise<string[]>
  fsScanAuthorizedDirs: (scope?: string, extensions?: string[]) => Promise<RpcLocalFileEntry[]>
  fsResolveFileUrl: (query: RpcFsResolveQuery) => Promise<string | null>
  invokeInternal: <TResult = unknown>(action: string, payload?: unknown) => Promise<TResult>
}

export interface ClientFunctions {
  onDanmakuEvent: (eventName: DanmakuEventName, data: RpcDanmakuPayload) => void
  onObsSceneChanged?: (sceneName: string) => void
  onObsStatusChanged?: (status: RpcObsStatus) => void
  onVtsStatusChanged?: (status: RpcVtsStatus) => void
}

export const CLIENT_EVENT_NAMES = [
  'onDanmakuEvent',
  'onObsSceneChanged',
  'onObsStatusChanged',
  'onVtsStatusChanged',
] as const
