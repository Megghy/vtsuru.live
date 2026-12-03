import { toast } from '@vtsuru/ui'
import JSZip from 'jszip'
import superjson from 'superjson'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { createOwnedShortcuts } from '../tauri/ownedShortcuts'
import {
  isTauriRuntime,
  safeInvoke,
  strictInvoke,
  type ClientDiagnosticsInfo,
  type ManagedToolSnapshot,
} from '../tauri/runtime'
import { desktopKvGet, desktopKvSet, exportDesktopKvEntries } from '../tauri/storage'
import { desktopAuthStore } from './desktopAuthStore'
import { desktopMusicPlayer } from './musicPlayerStore'
import { obsStore } from './obsStore'
import { overlayWindowStore } from './overlayWindowStore'
import { runAudienceQueueShortcut, runSongQueueShortcut } from './queueShortcuts'
import { settingsStore } from './settingsStore'
import { speechStore } from './speechAndMediaStore'
import { vtsStore } from './vtsStore'

export type ShortcutActionId =
  | 'obs_switch_scene'
  | 'obs_scene_switch'
  | 'obs_toggle_mute'
  | 'obs_save_replay'
  | 'obs_toggle_stream'
  | 'vts_preset'
  | 'vts_hotkey'
  | 'vts_macro'
  | 'vts_reset_physics'
  | 'vts_calibrate'
  | 'danmaku_window_toggle'
  | 'danmaku_window_toggle_interactive'
  | 'gift_window_toggle'
  | 'gift_window_toggle_interactive'
  | 'tts_skip_current'
  | 'tts_toggle_pause'
  | 'song_request_finish_and_next'
  | 'song_request_start_next'
  | 'music_request_toggle_play'
  | 'music_request_next'
  | 'queue_finish_and_next_batch'
  | 'queue_next_batch'

export interface ClientShortcutItem {
  id: string
  action: ShortcutActionId
  accelerator: string
  param?: string
  enabled: boolean
}

export const SHORTCUT_ACTION_META: ReadonlyArray<{
  action: ShortcutActionId
  group: 'OBS' | 'VTS' | '浮窗' | 'TTS' | '点歌' | '排队'
  label: string
  needsParam?: boolean
  paramPlaceholder?: string
}> = [
  {
    action: 'obs_switch_scene',
    group: 'OBS',
    label: '切换 OBS 场景',
    needsParam: true,
    paramPlaceholder: '场景名称',
  },
  {
    action: 'obs_scene_switch',
    group: 'OBS',
    label: '切换云端 OBS 子场景',
    needsParam: true,
    paramPlaceholder: 'projectId:sceneId',
  },
  {
    action: 'obs_toggle_mute',
    group: 'OBS',
    label: '静音/取消静音音轨',
    needsParam: true,
    paramPlaceholder: '音轨名称',
  },
  { action: 'obs_save_replay', group: 'OBS', label: '保存 OBS 回放缓存' },
  { action: 'obs_toggle_stream', group: 'OBS', label: '切换 OBS 推流' },
  {
    action: 'vts_preset',
    group: 'VTS',
    label: '应用 VTS 机位预设',
    needsParam: true,
    paramPlaceholder: '预设 ID',
  },
  {
    action: 'vts_hotkey',
    group: 'VTS',
    label: '触发 VTS 热键',
    needsParam: true,
    paramPlaceholder: '热键 ID',
  },
  {
    action: 'vts_macro',
    group: 'VTS',
    label: '执行 VTS 组合宏',
    needsParam: true,
    paramPlaceholder: '宏 ID',
  },
  { action: 'vts_reset_physics', group: 'VTS', label: '重置 VTS 模型物理' },
  { action: 'vts_calibrate', group: 'VTS', label: '校准 VTS 面捕' },
  { action: 'danmaku_window_toggle', group: '浮窗', label: '开关弹幕浮窗' },
  { action: 'danmaku_window_toggle_interactive', group: '浮窗', label: '切换弹幕浮窗穿透' },
  { action: 'gift_window_toggle', group: '浮窗', label: '开关礼物排行浮窗' },
  { action: 'gift_window_toggle_interactive', group: '浮窗', label: '切换礼物浮窗穿透' },
  { action: 'tts_skip_current', group: 'TTS', label: '跳过当前 TTS 朗读' },
  { action: 'tts_toggle_pause', group: 'TTS', label: '暂停/继续 TTS 朗读' },
  { action: 'song_request_finish_and_next', group: '点歌', label: '完成点播并切下一首' },
  { action: 'song_request_start_next', group: '点歌', label: '开始点播下一首' },
  { action: 'music_request_toggle_play', group: '点歌', label: '音乐机播放/暂停' },
  { action: 'music_request_next', group: '点歌', label: '音乐机下一首' },
  { action: 'queue_finish_and_next_batch', group: '排队', label: '完成当前批并叫下一批' },
  { action: 'queue_next_batch', group: '排队', label: '叫号下一批观众' },
]

export function reportShortcutError(error: unknown): void {
  toast.error(`快捷键执行失败：${error instanceof Error ? error.message : String(error)}`)
}

export interface LiveRoutineConfig {
  launchVts: boolean
  launchObs: boolean
  obsProfile: string
  obsSceneCollection: string
  obsStartScene: string
  obsStopScene: string
  obsEnableReplayBuffer: boolean
  obsStopStreamOnEnd: boolean
  vtsStartPresetId: string
  vtsStopPresetId: string
  openDanmakuWindow: boolean
  openGiftWindow: boolean
  startTranscription: boolean
}

const DEFAULT_ROUTINE: LiveRoutineConfig = {
  launchVts: true,
  launchObs: true,
  obsProfile: '',
  obsSceneCollection: '',
  obsStartScene: '',
  obsStopScene: '',
  obsEnableReplayBuffer: true,
  obsStopStreamOnEnd: true,
  vtsStartPresetId: '',
  vtsStopPresetId: '',
  openDanmakuWindow: true,
  openGiftWindow: false,
  startTranscription: false,
}

const SHORTCUTS_KEY = 'client.globalShortcuts'
const ROUTINE_KEY = 'client.liveRoutineConfig'

interface OpsState {
  toolsSnapshot: ManagedToolSnapshot
  customObsPath: string
  customVtsPath: string
  shortcuts: ClientShortcutItem[]
  routineConfig: LiveRoutineConfig
  routineRunning: boolean
  routineLogs: string[]
  diagnostics: ClientDiagnosticsInfo | null
  init: () => Promise<void>
  refreshManagedTools: () => Promise<void>
  launchTool: (tool: 'obs' | 'vts') => Promise<void>
  stopTool: (tool: 'obs' | 'vts') => Promise<void>
  openToolDir: (
    target:
      | 'obs_config'
      | 'obs_plugins'
      | 'vts_root'
      | 'vts_models'
      | 'vts_items'
      | 'vts_config'
      | 'vts_backgrounds',
  ) => Promise<void>
  configureObsWs: (port: number, password: string) => Promise<void>
  saveShortcuts: (items: ClientShortcutItem[]) => Promise<void>
  executeShortcutAction: (action: ShortcutActionId, param?: string) => Promise<void>
  updateRoutineConfig: (patch: Partial<LiveRoutineConfig>) => Promise<void>
  executeStartRoutine: () => Promise<void>
  executeStopRoutine: () => Promise<void>
  refreshDiagnostics: () => Promise<void>
  exportBackupZip: () => Promise<Blob>
  importBackupZip: (file: File) => Promise<{ importedKeys: number }>
  exportDiagnosticsZip: () => Promise<Blob>
}

const opsShortcuts = createOwnedShortcuts()

export const opsStore = createStore<OpsState>((set, get) => ({
  toolsSnapshot: {},
  customObsPath: '',
  customVtsPath: '',
  shortcuts: [],
  routineConfig: DEFAULT_ROUTINE,
  routineRunning: false,
  routineLogs: [],
  diagnostics: null,

  async init() {
    const [shortcuts, routine] = await Promise.all([
      desktopKvGet<ClientShortcutItem[]>(SHORTCUTS_KEY),
      desktopKvGet<Partial<LiveRoutineConfig>>(ROUTINE_KEY),
    ])
    set({ shortcuts: shortcuts ?? [], routineConfig: { ...DEFAULT_ROUTINE, ...routine } })
    await get().refreshManagedTools()
    await get().saveShortcuts(get().shortcuts)
  },

  async refreshManagedTools() {
    if (desktopAuthStore.getState().isDemoMode) {
      set({
        toolsSnapshot: {
          obs: {
            installed: true,
            running: obsStore.getState().connected,
            wsEnabled: true,
            wsPort: 4455,
            hasSpoutPlugin: true,
            hasNdiPlugin: false,
          },
          vts: {
            installed: true,
            running: vtsStore.getState().connected,
            steamInstalled: true,
            apiEnabled: true,
            apiPort: 8001,
          },
        },
      })
      return
    }
    const snap = await safeInvoke<ManagedToolSnapshot>('get_managed_tools_status', {
      customObsPath: get().customObsPath || null,
      customVtsPath: get().customVtsPath || null,
    })
    if (snap) set({ toolsSnapshot: snap })
  },

  async launchTool(tool) {
    if (!isTauriRuntime()) {
      toast.info(`浏览器预览模式已模拟启动 ${tool.toUpperCase()}`)
      return
    }
    await strictInvoke('launch_managed_tool', {
      request: {
        tool,
        launchMode: tool === 'vts' ? 'steam' : 'direct',
        customPath: tool === 'obs' ? get().customObsPath || null : get().customVtsPath || null,
        args: tool === 'obs' ? ['--minimize-to-tray', '--disable-shutdown-check'] : [],
      },
    })
    setTimeout(() => void get().refreshManagedTools(), 1200)
  },

  async stopTool(tool) {
    if (!isTauriRuntime()) return
    await strictInvoke('stop_managed_tool', { tool })
    setTimeout(() => void get().refreshManagedTools(), 800)
  },

  async openToolDir(target) {
    if (!isTauriRuntime()) {
      toast.info('打开本地目录仅限桌面客户端')
      return
    }
    await strictInvoke('open_managed_tool_dir', {
      target,
      customPath: target.startsWith('obs')
        ? get().customObsPath || null
        : get().customVtsPath || null,
    })
  },

  async configureObsWs(port, password) {
    if (isTauriRuntime()) {
      await strictInvoke('configure_obs_websocket', {
        request: {
          enabled: true,
          port,
          authRequired: Boolean(password),
          password,
        },
      })
    }
    await obsStore.getState().setCredentials(`ws://127.0.0.1:${port}`, password)
    await get().refreshManagedTools()
    toast.success('OBS WebSocket 配置已同步')
  },

  async saveShortcuts(items) {
    set({ shortcuts: items })
    await desktopKvSet(SHORTCUTS_KEY, items)
    if (!isTauriRuntime()) return
    const bindings = items.flatMap((item) => {
      const shortcut = item.accelerator.trim()
      if (!item.enabled || !shortcut) return []
      return [
        {
          shortcut,
          handler: ({ state }: { state: string }) => {
            if (state === 'Pressed') {
              void get().executeShortcutAction(item.action, item.param).catch(reportShortcutError)
            }
          },
        },
      ]
    })
    try {
      const failures = await opsShortcuts.replace(bindings, false)
      if (failures.length) reportShortcutError(new Error(failures.join('；')))
    } catch (error) {
      reportShortcutError(error)
    }
  },

  async executeShortcutAction(action, param) {
    switch (action) {
      case 'obs_switch_scene':
        if (param) await obsStore.getState().switchScene(param)
        break
      case 'obs_scene_switch': {
        if (param && param.includes(':')) {
          const [pid, sid] = param.split(':')
          await obsStore.getState().switchCloudSubScene(Number(pid), sid!)
        }
        break
      }
      case 'obs_toggle_mute':
        if (param) await obsStore.getState().setInputMute(param)
        break
      case 'obs_save_replay':
        await obsStore.getState().saveReplayBuffer()
        break
      case 'obs_toggle_stream':
        await obsStore.getState().toggleStream()
        break
      case 'vts_preset':
        if (param) await vtsStore.getState().applyPreset(param)
        break
      case 'vts_hotkey':
        if (param) await vtsStore.getState().triggerHotkey(param)
        break
      case 'vts_macro':
        if (param) await vtsStore.getState().runMacro(param)
        break
      case 'vts_reset_physics':
        await vtsStore.getState().panicResetPhysics()
        break
      case 'vts_calibrate':
        await vtsStore.getState().panicCalibrate()
        break
      case 'danmaku_window_toggle':
        await overlayWindowStore.getState().toggleWindow('danmaku')
        break
      case 'danmaku_window_toggle_interactive':
        await overlayWindowStore.getState().toggleInteractive('danmaku')
        break
      case 'gift_window_toggle':
        await overlayWindowStore.getState().toggleWindow('gift')
        break
      case 'gift_window_toggle_interactive':
        await overlayWindowStore.getState().toggleInteractive('gift')
        break
      case 'tts_skip_current':
        speechStore.getState().skipCurrent()
        break
      case 'tts_toggle_pause':
        speechStore.getState().togglePause()
        break
      case 'song_request_start_next':
        await runSongQueueShortcut('start')
        break
      case 'song_request_finish_and_next':
        await runSongQueueShortcut('finish-and-next')
        break
      case 'queue_next_batch':
        await runAudienceQueueShortcut('next')
        break
      case 'queue_finish_and_next_batch':
        await runAudienceQueueShortcut('finish-and-next')
        break
      case 'music_request_toggle_play':
        await desktopMusicPlayer.getState().toggle()
        break
      case 'music_request_next':
        await desktopMusicPlayer.getState().next()
        break
    }
  },

  async updateRoutineConfig(patch) {
    const next = { ...get().routineConfig, ...patch }
    set({ routineConfig: next })
    await desktopKvSet(ROUTINE_KEY, next)
  },

  async executeStartRoutine() {
    if (get().routineRunning) return
    const cfg = get().routineConfig
    const pushLog = (line: string) => set((s) => ({ routineLogs: [...s.routineLogs, line] }))
    set({ routineRunning: true, routineLogs: [] })
    try {
      if (cfg.launchVts) {
        pushLog('1. 检查并启动 VTube Studio...')
        await get().launchTool('vts')
      }
      if (cfg.launchObs) {
        pushLog('2. 检查并启动 OBS Studio...')
        await get().launchTool('obs')
      }
      if ((cfg.launchVts || cfg.launchObs) && isTauriRuntime()) {
        await new Promise((r) => setTimeout(r, 1200))
      }
      pushLog('3. 连接本地 OBS WebSocket...')
      const obsOk = await obsStore.getState().connect()
      if (obsOk) {
        if (cfg.obsProfile) {
          pushLog(`4. 切换 OBS Profile: ${cfg.obsProfile}`)
          await obsStore.getState().switchProfile(cfg.obsProfile)
        }
        if (cfg.obsSceneCollection) {
          pushLog(`5. 切换 OBS 场景集合: ${cfg.obsSceneCollection}`)
          await obsStore.getState().switchSceneCollection(cfg.obsSceneCollection)
        }
        if (cfg.obsStartScene) {
          pushLog(`6. 切换至开播场景: ${cfg.obsStartScene}`)
          await obsStore.getState().switchScene(cfg.obsStartScene)
        }
        if (cfg.obsEnableReplayBuffer) {
          pushLog('7. 开启 OBS 回放缓冲区...')
          await obsStore.getState().toggleReplayBuffer(true)
        }
      }
      pushLog('8. 连接 VTube Studio 与应用开播机位...')
      const vtsOk = await vtsStore.getState().connect()
      if (vtsOk && cfg.vtsStartPresetId) {
        await vtsStore.getState().applyPreset(cfg.vtsStartPresetId)
      }
      if (cfg.openDanmakuWindow) {
        pushLog('9. 打开桌面弹幕悬浮窗...')
        await overlayWindowStore.getState().openWindow('danmaku')
      }
      if (cfg.openGiftWindow) {
        pushLog('10. 打开礼物感谢榜悬浮窗...')
        await overlayWindowStore.getState().openWindow('gift')
      }
      pushLog('开播一键准备流程已全部执行完毕')
      toast.success('一键开播编排完成')
    } finally {
      set({ routineRunning: false })
    }
  },

  async executeStopRoutine() {
    const cfg = get().routineConfig
    const pushLog = (line: string) => set((s) => ({ routineLogs: [...s.routineLogs, line] }))
    set({ routineRunning: true, routineLogs: [] })
    try {
      if (obsStore.getState().connected) {
        if (cfg.obsStopScene) {
          pushLog(`1. 切换 OBS 下播场景: ${cfg.obsStopScene}`)
          await obsStore.getState().switchScene(cfg.obsStopScene)
        }
        if (cfg.obsStopStreamOnEnd) {
          pushLog('2. 停止 OBS 推流与回放缓存...')
          await obsStore.getState().toggleStream(false)
          await obsStore.getState().toggleReplayBuffer(false)
        }
      }
      if (vtsStore.getState().connected) {
        pushLog('3. 重置 VTS 表情与下播机位...')
        await vtsStore.getState().clearExpressions()
        await vtsStore.getState().tintModel({ reset: true })
        if (cfg.vtsStopPresetId) {
          await vtsStore.getState().applyPreset(cfg.vtsStopPresetId)
        }
      }
      pushLog('4. 关闭桌面悬浮窗...')
      await overlayWindowStore.getState().closeWindow('danmaku')
      await overlayWindowStore.getState().closeWindow('gift')
      pushLog('下播收尾流程执行完成')
      toast.success('下播收尾编排完成')
    } finally {
      set({ routineRunning: false })
    }
  },

  async refreshDiagnostics() {
    if (!isTauriRuntime()) {
      set({
        diagnostics: {
          version: '2.0.0-web',
          os: navigator.platform,
          arch: 'x86_64',
          autostartLaunch: false,
          rpc: { running: false, port: 29304, connections: 0 },
          ffmpeg: { available: false },
          logFiles: ['web-preview.log'],
        },
      })
      return
    }
    const info = await safeInvoke<ClientDiagnosticsInfo>('get_diagnostics_info')
    if (info) set({ diagnostics: info })
  },

  async exportBackupZip() {
    const entries = await exportDesktopKvEntries()
    const includeSensitive = settingsStore.getState().settings.backup.includeSensitiveCredentials
    const sanitizedEntries: Record<string, unknown> = {}

    for (const [k, v] of Object.entries(entries)) {
      if (!includeSensitive) {
        if (
          k.startsWith('user.bilibili.') ||
          k === 'webfetcher.rtmpInfo' ||
          /cookie|token|password|secret|credential/i.test(k)
        ) {
          continue
        }
      }
      sanitizedEntries[k] = v
    }

    const zip = new JSZip()
    zip.file(
      'manifest.json',
      JSON.stringify(
        {
          schemaVersion: 1,
          app: 'vtsuru-client',
          encoding: 'superjson',
          includesSensitiveCredentials: includeSensitive,
          createdAt: Date.now(),
        },
        null,
        2,
      ),
    )
    zip.file('tauri-store.json', superjson.stringify(sanitizedEntries))
    return zip.generateAsync({ type: 'blob' })
  },

  async importBackupZip(file) {
    const zip = await JSZip.loadAsync(file)
    const storeFile = zip.file('tauri-store.json')
    if (!storeFile) {
      throw new Error('备份压缩包缺少 tauri-store.json')
    }
    const text = await storeFile.async('string')
    const parsed = superjson.parse<Record<string, unknown>>(text)
    let count = 0
    for (const [k, v] of Object.entries(parsed)) {
      await desktopKvSet(k, v)
      count += 1
    }
    await settingsStore.getState().init()
    await get().init()
    return { importedKeys: count }
  },

  async exportDiagnosticsZip() {
    await get().refreshDiagnostics()
    const logs = isTauriRuntime()
      ? await strictInvoke<Array<{ name: string; content: string }>>('read_diagnostic_logs', {
          maxBytesPerFile: 1048576,
        })
      : [{ name: 'preview.log', content: 'VTsuru Desktop Browser Preview Runtime' }]

    const zip = new JSZip()
    zip.file(
      'diagnostics.json',
      JSON.stringify(
        {
          diagnostics: get().diagnostics,
          obsConnected: obsStore.getState().connected,
          vtsConnected: vtsStore.getState().connected,
          exportedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    )
    const logsDir = zip.folder('logs')
    for (const { name, content } of logs) {
      logsDir?.file(name, content)
    }
    return zip.generateAsync({ type: 'blob' })
  },
}))

export function useOpsStore<T>(selector: (state: OpsState) => T): T {
  return useStore(opsStore, selector)
}
