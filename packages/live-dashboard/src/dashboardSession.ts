import { createStore } from 'zustand/vanilla'

import { createCardGridStore } from './cardGrid'
import { createNextDemoEvent, createSeedDemoEvents } from './demoStream'
import {
  ALL_PANEL_IDS,
  DEFAULT_DASHBOARD_SETTINGS,
  type DashboardSettings,
  type PanelId,
  type DashboardEvent,
  type DashboardMarker,
  type UserNote,
} from './types'

export const SETTINGS_STORAGE_KEY = 'vtsuru:live-dashboard:settings:v2'

function loadStoredSettings(): DashboardSettings {
  if (typeof localStorage === 'undefined') return DEFAULT_DASHBOARD_SETTINGS
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_DASHBOARD_SETTINGS
    const parsed = JSON.parse(raw) as Partial<DashboardSettings>
    return {
      ...DEFAULT_DASHBOARD_SETTINGS,
      ...parsed,
      activePanels: Array.isArray(parsed.activePanels)
        ? parsed.activePanels.filter((id): id is PanelId => ALL_PANEL_IDS.includes(id))
        : DEFAULT_DASHBOARD_SETTINGS.activePanels,
      panelOrder: Array.isArray(parsed.panelOrder)
        ? [
            ...parsed.panelOrder.filter((id): id is PanelId => ALL_PANEL_IDS.includes(id)),
            ...ALL_PANEL_IDS.filter((id) => !parsed.panelOrder?.includes(id)),
          ]
        : DEFAULT_DASHBOARD_SETTINGS.panelOrder,
      panelSizesByPreset:
        parsed.panelSizesByPreset && typeof parsed.panelSizesByPreset === 'object'
          ? parsed.panelSizesByPreset
          : {},
      blockedUids: Array.isArray(parsed.blockedUids) ? parsed.blockedUids : [],
    }
  } catch {
    return DEFAULT_DASHBOARD_SETTINGS
  }
}

type EventOverrides = Record<string, { read?: boolean; highlighted?: boolean }>
type Update<T> = (value: T) => T

interface DashboardSession {
  settings: DashboardSettings
  localEvents: DashboardEvent[]
  dbEvents: DashboardEvent[]
  eventStateOverrides: EventOverrides
  markers: DashboardMarker[]
  userNotesMap: Map<string, UserNote>
  historyLoadedEvents: DashboardEvent[] | null
  cardGrid: ReturnType<typeof createCardGridStore>
  setSettings: (update: Update<DashboardSettings>) => void
  appendLocal: (event: DashboardEvent) => void
  appendDemo: () => void
  restore: (events: DashboardEvent[], markers: DashboardMarker[], notes: UserNote[]) => void
  updateDbEvents: (update: Update<DashboardEvent[]>) => void
  setEventStateOverrides: (update: Update<EventOverrides>) => void
  setMarkers: (update: Update<DashboardMarker[]>) => void
  setUserNotesMap: (update: Update<Map<string, UserNote>>) => void
  setHistoryLoadedEvents: (events: DashboardEvent[] | null) => void
  clearHistory: () => void
}

export function createDashboardSession(
  initialEvents: DashboardEvent[] | undefined,
  seedDemo: boolean,
) {
  const initialSettings = loadStoredSettings()
  let demoSeq = 100
  return createStore<DashboardSession>((set) => ({
    settings: initialSettings,
    localEvents: initialEvents ?? (seedDemo ? createSeedDemoEvents() : []),
    dbEvents: [],
    eventStateOverrides: {},
    markers: [],
    userNotesMap: new Map(),
    historyLoadedEvents: null,
    cardGrid: createCardGridStore(initialSettings.cardSize),
    setSettings: (update) =>
      set((state) => {
        const settings = update(state.settings)
        return settings === state.settings ? state : { settings }
      }),
    appendLocal: (event) => set(({ localEvents }) => ({ localEvents: [...localEvents, event] })),
    appendDemo: () =>
      set(({ localEvents }) => ({
        localEvents: [...localEvents.slice(-1499), createNextDemoEvent(demoSeq++)],
      })),
    restore: (dbEvents, markers, notes) =>
      set({ dbEvents, markers, userNotesMap: new Map(notes.map((note) => [note.userKey, note])) }),
    updateDbEvents: (update) => set(({ dbEvents }) => ({ dbEvents: update(dbEvents) })),
    setEventStateOverrides: (update) =>
      set(({ eventStateOverrides }) => ({ eventStateOverrides: update(eventStateOverrides) })),
    setMarkers: (update) => set(({ markers }) => ({ markers: update(markers) })),
    setUserNotesMap: (update) =>
      set(({ userNotesMap }) => ({ userNotesMap: update(userNotesMap) })),
    setHistoryLoadedEvents: (historyLoadedEvents) => set({ historyLoadedEvents }),
    clearHistory: () => set({ dbEvents: [], historyLoadedEvents: null }),
  }))
}
