import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import type { NotificationSoundPreset } from '../tauri/notifications'
import { desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'

type CloseWindowAction = 'minimize-to-tray' | 'exit'

interface DesktopNotificationSettings {
  enableNotification: boolean
  onlyWhenHidden: boolean
  enableSound: boolean
  soundPreset: NotificationSoundPreset
  soundVolume: number
  questionBox: boolean
  goodsBuy: boolean
  danmaku: boolean
  messageFailed: boolean
  liveDanmakuFailed: boolean
  cookieInvalid: boolean
  liveStatus: boolean
  update: boolean
}

export interface DesktopBackupSettings {
  directory: string
  scheduleEnabled: boolean
  presetHours: 6 | 12 | 24 | 72 | 0
  customHours: number | null
  keepCount: number
  includeSensitiveCredentials: boolean
  lastBackupAt?: number
  lastBackupFile?: string
}

export interface DesktopClientSettings {
  closeWindowAction: CloseWindowAction
  autostart: boolean
  bootAsMinimized: boolean
  watchdogAutoReload: boolean
  devDisableDanmakuClient: boolean
  autoStartFetcher: boolean
  fetcherType: 'openlive' | 'direct'
  fallbackToOpenLive: boolean
  danmakuInterval: number
  pmInterval: number
  hideIncomeAmount: boolean
  themeMode: 'system' | 'light' | 'dark'
  sidebarCollapsed: boolean
  notification: DesktopNotificationSettings
  backup: DesktopBackupSettings
}

const DEFAULT_DESKTOP_SETTINGS: DesktopClientSettings = {
  closeWindowAction: 'minimize-to-tray',
  autostart: false,
  bootAsMinimized: false,
  watchdogAutoReload: true,
  devDisableDanmakuClient: false,
  autoStartFetcher: true,
  fetcherType: 'openlive',
  fallbackToOpenLive: true,
  danmakuInterval: 1500,
  pmInterval: 2500,
  hideIncomeAmount: false,
  themeMode: 'system',
  sidebarCollapsed: false,
  notification: {
    enableNotification: true,
    onlyWhenHidden: false,
    enableSound: true,
    soundPreset: 'chime',
    soundVolume: 0.6,
    questionBox: true,
    goodsBuy: true,
    danmaku: false,
    messageFailed: true,
    liveDanmakuFailed: true,
    cookieInvalid: true,
    liveStatus: true,
    update: true,
  },
  backup: {
    directory: '',
    scheduleEnabled: false,
    presetHours: 24,
    customHours: null,
    keepCount: 10,
    includeSensitiveCredentials: false,
  },
}

const SETTINGS_KV_KEY = 'settings'

type StoredSettings = Partial<DesktopClientSettings> & {
  useDanmakuClientType?: DesktopClientSettings['fetcherType']
  enableEventFetcher?: boolean
  dev_disableDanmakuClient?: boolean
}

function mergeSettings(raw: StoredSettings | null): DesktopClientSettings {
  if (!raw) return DEFAULT_DESKTOP_SETTINGS
  return {
    ...DEFAULT_DESKTOP_SETTINGS,
    fetcherType:
      raw.fetcherType ?? raw.useDanmakuClientType ?? DEFAULT_DESKTOP_SETTINGS.fetcherType,
    autoStartFetcher:
      raw.autoStartFetcher ?? raw.enableEventFetcher ?? DEFAULT_DESKTOP_SETTINGS.autoStartFetcher,
    devDisableDanmakuClient:
      raw.devDisableDanmakuClient ??
      raw.dev_disableDanmakuClient ??
      DEFAULT_DESKTOP_SETTINGS.devDisableDanmakuClient,
    ...raw,
    notification: {
      ...DEFAULT_DESKTOP_SETTINGS.notification,
      ...raw.notification,
    },
    backup: {
      ...DEFAULT_DESKTOP_SETTINGS.backup,
      ...raw.backup,
    },
  }
}

interface SettingsState {
  settings: DesktopClientSettings
  loaded: boolean
  init: () => Promise<void>
  updateSettings: (
    patch:
      | Partial<DesktopClientSettings>
      | ((prev: DesktopClientSettings) => DesktopClientSettings),
  ) => Promise<void>
  updateNotification: (patch: Partial<DesktopNotificationSettings>) => Promise<void>
  updateBackup: (patch: Partial<DesktopBackupSettings>) => Promise<void>
  resetSettings: () => Promise<void>
}

export const settingsStore = createStore<SettingsState>((set, get) => ({
  settings: DEFAULT_DESKTOP_SETTINGS,
  loaded: false,

  async init() {
    const saved = await readPreviousDesktopKv<StoredSettings>(SETTINGS_KV_KEY)
    const merged = mergeSettings(saved)
    set({ settings: merged, loaded: true })
  },

  async updateSettings(patch) {
    const next =
      typeof patch === 'function'
        ? patch(get().settings)
        : mergeSettings({ ...get().settings, ...patch })
    set({ settings: next })
    await desktopKvSet(SETTINGS_KV_KEY, next)
  },

  async updateNotification(patch) {
    await get().updateSettings((prev) => ({
      ...prev,
      notification: { ...prev.notification, ...patch },
    }))
  },

  async updateBackup(patch) {
    await get().updateSettings((prev) => ({
      ...prev,
      backup: { ...prev.backup, ...patch },
    }))
  },

  async resetSettings() {
    set({ settings: DEFAULT_DESKTOP_SETTINGS })
    await desktopKvSet(SETTINGS_KV_KEY, DEFAULT_DESKTOP_SETTINGS)
  },
}))

export function useDesktopSettings<T>(selector: (state: SettingsState) => T): T {
  return useStore(settingsStore, selector)
}
