import { computed, type MaybeRefOrGetter, ref, toValue, watch } from 'vue'
import { useRoute } from 'vue-router'

import { getApiUserConfigGet, getApiUserConfigGetUser, postApiUserConfigSet } from '@/api/generated/config/config'
import { firstQueryValue, parsePositiveId } from '@/shared/obs/obsUrl'
import { getRealtimeBus, useRealtimeTopic } from '@/shared/realtime'

import {
  cloneAppearance,
  createDefaultObsListConfig,
  createDefaultObsLotteryConfig,
  createDefaultObsLyricConfig,
  DEFAULT_OBS_PROFILE_ID,
  getObsPresetMeta,
  getObsWidgetConfigName,
  mergeObsListConfig,
  mergeObsLotteryConfig,
  mergeObsLyricConfig,
  normalizeLegacyStyleToPreset,
  type ObsAppearancePresetId,
  type ObsGrowDirection,
  type ObsLayoutVariant,
  type ObsListContentConfig,
  type ObsTextAlign,
  type ObsWidgetConfig,
  type ObsWidgetModuleId,
  type ObsWidgetProfile,
  type ObsWidgetProfileStore,
} from './obsWidgetConfig'

export interface ObsWidgetRuntimeOverrides {
  profile?: string | null
  style?: string | null
  speedMultiplier?: number
  align?: ObsTextAlign
  direction?: ObsGrowDirection
  variant?: ObsLayoutVariant
  borderRadiusOverride?: number
  disableShadow?: boolean
}

export function createModuleDefaultConfig(
  moduleId: ObsWidgetModuleId,
  defaultPresetId: ObsAppearancePresetId = 'glass-dark',
): ObsWidgetConfig<any> {
  switch (moduleId) {
    case 'live-request-lyric':
    case 'music-request-lyric':
      return createDefaultObsLyricConfig(defaultPresetId)
    case 'live-lottery':
      return createDefaultObsLotteryConfig(defaultPresetId)
    default:
      return createDefaultObsListConfig(moduleId, defaultPresetId)
  }
}

export function mergeModuleConfig(
  raw: Partial<ObsWidgetConfig<any>> | undefined | null,
  moduleId: ObsWidgetModuleId,
  fallbackPresetId: ObsAppearancePresetId = 'glass-dark',
): ObsWidgetConfig<any> {
  switch (moduleId) {
    case 'live-request-lyric':
    case 'music-request-lyric':
      return mergeObsLyricConfig(raw, fallbackPresetId)
    case 'live-lottery':
      return mergeObsLotteryConfig(raw, fallbackPresetId)
    default:
      return mergeObsListConfig(raw, moduleId, fallbackPresetId)
  }
}

export interface UseObsWidgetRuntimeConfigOptions<TContent = ObsListContentConfig> {
  moduleId: ObsWidgetModuleId
  userId: MaybeRefOrGetter<string | number | null | undefined>
  defaultPresetId?: ObsAppearancePresetId
  previewConfig?: MaybeRefOrGetter<ObsWidgetConfig<TContent> | undefined>
  overrides?: MaybeRefOrGetter<ObsWidgetRuntimeOverrides | undefined>
}

export function parseObsProfileStore<TContent = ObsListContentConfig>(
  rawJson: string | undefined | null,
  moduleId: ObsWidgetModuleId,
  defaultPresetId: ObsAppearancePresetId = 'glass-dark',
): ObsWidgetProfileStore<TContent> {
  const fallbackStore: ObsWidgetProfileStore<TContent> = {
    version: 1,
    activeProfileId: DEFAULT_OBS_PROFILE_ID,
    profiles: {
      [DEFAULT_OBS_PROFILE_ID]: {
        id: DEFAULT_OBS_PROFILE_ID,
        name: '默认方案',
        config: createModuleDefaultConfig(moduleId, defaultPresetId) as ObsWidgetConfig<TContent>,
      },
    },
  }

  if (!rawJson) return fallbackStore

  try {
    const parsed = JSON.parse(rawJson) as Partial<ObsWidgetProfileStore<Partial<TContent>>>
    if (!parsed || typeof parsed !== 'object' || !parsed.profiles || typeof parsed.profiles !== 'object') {
      return fallbackStore
    }

    const profiles: Record<string, ObsWidgetProfile<TContent>> = {}
    for (const [id, entry] of Object.entries(parsed.profiles)) {
      if (!entry || typeof entry !== 'object') continue
      profiles[id] = {
        id,
        name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : id,
        config: mergeModuleConfig(entry.config, moduleId, defaultPresetId) as ObsWidgetConfig<TContent>,
        updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : undefined,
      }
    }

    if (Object.keys(profiles).length === 0) return fallbackStore
    const activeId =
      parsed.activeProfileId && profiles[parsed.activeProfileId]
        ? parsed.activeProfileId
        : Object.keys(profiles)[0]

    return {
      version: 1,
      activeProfileId: activeId,
      profiles,
    }
  } catch {
    return fallbackStore
  }
}

export function useObsWidgetRuntimeConfig<TContent = ObsListContentConfig>(
  options: UseObsWidgetRuntimeConfigOptions<TContent>,
) {
  const route = useRoute()
  const defaultPreset = options.defaultPresetId ?? 'glass-dark'
  const cloudStore = ref<ObsWidgetProfileStore<TContent>>(
    parseObsProfileStore<TContent>(null, options.moduleId, defaultPreset),
  )
  const hasLoadedCloud = ref(false)
  let fetchSeq = 0

  const targetUid = computed(() => {
    const parsed = parsePositiveId(toValue(options.userId))
    return parsed ? Number(parsed) : 0
  })

  async function fetchCloudConfig() {
    if (toValue(options.previewConfig)) return
    const uid = targetUid.value
    if (uid <= 0) return

    const seq = ++fetchSeq
    try {
      const res = await getApiUserConfigGetUser({
        id: uid,
        name: getObsWidgetConfigName(options.moduleId),
      })
      if (seq !== fetchSeq) return
      if (res.code === 200 && res.data) {
        cloudStore.value = parseObsProfileStore<TContent>(res.data, options.moduleId, defaultPreset)
      }
      hasLoadedCloud.value = true
    } catch {
      if (seq === fetchSeq) {
        hasLoadedCloud.value = true
      }
    }
  }

  watch(
    [targetUid, () => Boolean(toValue(options.previewConfig))],
    ([uid, isPreview]) => {
      if (!isPreview && uid > 0) {
        void fetchCloudConfig()
      }
    },
    { immediate: true },
  )

  const topic = computed(() => {
    if (toValue(options.previewConfig)) return ''
    return targetUid.value > 0 ? `obs:display:widget-config:${targetUid.value}` : ''
  })

  try {
    const { on } = useRealtimeTopic(topic)
    on<{ module?: string }>('WidgetConfigChanged', (payload) => {
      if (!payload?.module || payload.module === options.moduleId) {
        void fetchCloudConfig()
      }
    })
    const bus = getRealtimeBus()
    watch(bus.getReconnectedCount(), () => {
      if (!toValue(options.previewConfig) && targetUid.value > 0) {
        void fetchCloudConfig()
      }
    })
  } catch {
    // 测试环境中若未初始化 realtimeBus 则忽略热推送订阅
  }

  const resolvedConfig = computed<ObsWidgetConfig<TContent>>(() => {
    const preview = toValue(options.previewConfig)
    const ov = toValue(options.overrides) ?? {}
    const store = cloudStore.value

    const queryProfile = firstQueryValue(route.query.profile).trim()
    const profileKey = ov.profile?.trim() || queryProfile || store.activeProfileId
    const baseConfig =
      preview ??
      store.profiles[profileKey]?.config ??
      store.profiles[store.activeProfileId]?.config ??
      (createModuleDefaultConfig(options.moduleId, defaultPreset) as ObsWidgetConfig<TContent>)

    const appearance = cloneAppearance(baseConfig.appearance)
    const content = { ...baseConfig.content }

    const rawStyle = ov.style ?? (!preview ? firstQueryValue(route.query.style || route.query.theme).trim() : '')
    const mappedPreset = normalizeLegacyStyleToPreset(rawStyle)
    if (mappedPreset && mappedPreset !== appearance.presetId) {
      const presetApp = getObsPresetMeta(mappedPreset).appearance
      appearance.presetId = mappedPreset
      appearance.surface = { ...presetApp.surface }
      appearance.itemCard = { ...presetApp.itemCard }
      appearance.typography = {
        ...appearance.typography,
        textColor: presetApp.typography.textColor,
        mutedColor: presetApp.typography.mutedColor,
        accentColor: presetApp.typography.accentColor,
        textShadow: presetApp.typography.textShadow,
        textStrokeWidth: presetApp.typography.textStrokeWidth,
        textStrokeColor: presetApp.typography.textStrokeColor,
      }
    }

    const querySpeed = Number.parseFloat(firstQueryValue(route.query.speed))
    if (ov.speedMultiplier && ov.speedMultiplier > 0) {
      appearance.layout.scrollSpeed = ov.speedMultiplier
    } else if (!preview && Number.isFinite(querySpeed) && querySpeed > 0) {
      appearance.layout.scrollSpeed = querySpeed
    }

    const queryAlign = firstQueryValue(route.query.align).trim() as ObsTextAlign
    if (ov.align) {
      appearance.layout.align = ov.align
    } else if (!preview && (queryAlign === 'left' || queryAlign === 'center' || queryAlign === 'right')) {
      appearance.layout.align = queryAlign
    }

    const queryDir = firstQueryValue(route.query.direction).trim() as ObsGrowDirection
    if (ov.direction) {
      appearance.layout.direction = ov.direction
    } else if (!preview && (queryDir === 'normal' || queryDir === 'reverse')) {
      appearance.layout.direction = queryDir
    }

    const validVariants = new Set<ObsLayoutVariant>([
      'card-list',
      'compact-bar',
      'ticker-row',
      'card',
      'banner',
      'compact',
      'grid',
    ])
    const queryVariant = firstQueryValue(route.query.variant || route.query.mode).trim().toLowerCase() as ObsLayoutVariant
    if (ov.variant) {
      appearance.layout.variant = ov.variant
    } else if (!preview && validVariants.has(queryVariant)) {
      appearance.layout.variant = queryVariant
    }

    if (typeof ov.borderRadiusOverride === 'number' && Number.isFinite(ov.borderRadiusOverride)) {
      appearance.surface.borderRadius = Math.max(0, ov.borderRadiusOverride)
    }
    if (ov.disableShadow) {
      appearance.surface.boxShadow = 'none'
    }

    return { appearance, content }
  })

  return {
    config: resolvedConfig,
    hasLoadedCloud,
    refreshConfig: fetchCloudConfig,
  }
}

export function useObsWidgetProfileManager<TContent = ObsListContentConfig>(
  moduleId: MaybeRefOrGetter<ObsWidgetModuleId>,
  defaultPresetId: ObsAppearancePresetId = 'glass-dark',
) {
  const store = ref<ObsWidgetProfileStore<TContent>>(
    parseObsProfileStore<TContent>(null, toValue(moduleId), defaultPresetId),
  )
  const selectedProfileId = ref(DEFAULT_OBS_PROFILE_ID)
  const draftConfig = ref<ObsWidgetConfig<TContent>>(
    createModuleDefaultConfig(toValue(moduleId), defaultPresetId) as ObsWidgetConfig<TContent>,
  )
  const savedSnapshotJson = ref('')
  const isLoading = ref(false)
  const isSaving = ref(false)

  const currentModule = computed(() => toValue(moduleId))

  const profileList = computed(() => Object.values(store.value.profiles))
  const isDirty = computed(() => JSON.stringify(draftConfig.value) !== savedSnapshotJson.value)

  function selectProfile(profileId: string) {
    const target = store.value.profiles[profileId]
    if (!target) return
    selectedProfileId.value = profileId
    const cloned = mergeModuleConfig(target.config, currentModule.value, defaultPresetId) as ObsWidgetConfig<TContent>
    draftConfig.value = cloned
    savedSnapshotJson.value = JSON.stringify(cloned)
  }

  async function load() {
    isLoading.value = true
    const mod = currentModule.value
    try {
      const res = await getApiUserConfigGet({ name: getObsWidgetConfigName(mod) })
      if (res.code === 200 && res.data) {
        store.value = parseObsProfileStore<TContent>(res.data, mod, defaultPresetId)
      } else {
        store.value = parseObsProfileStore<TContent>(null, mod, defaultPresetId)
      }
    } catch {
      store.value = parseObsProfileStore<TContent>(null, mod, defaultPresetId)
    } finally {
      const targetId = store.value.profiles[store.value.activeProfileId]
        ? store.value.activeProfileId
        : Object.keys(store.value.profiles)[0]
      selectProfile(targetId)
      isLoading.value = false
    }
  }

  async function persistStore(nextStore: ObsWidgetProfileStore<TContent>) {
    isSaving.value = true
    try {
      const json = JSON.stringify(nextStore)
      const res = await postApiUserConfigSet({
        name: getObsWidgetConfigName(currentModule.value),
        json,
        public: true,
      })
      if (res.code !== 200) {
        throw new Error(res.message || '保存 OBS 方案失败')
      }
      store.value = nextStore
      savedSnapshotJson.value = JSON.stringify(draftConfig.value)
    } finally {
      isSaving.value = false
    }
  }

  async function saveCurrentProfile(setAsActive = false) {
    const pid = selectedProfileId.value
    const currentProfile = store.value.profiles[pid]
    if (!currentProfile) return

    const cloned = mergeModuleConfig(
      draftConfig.value,
      currentModule.value,
      defaultPresetId,
    ) as ObsWidgetConfig<TContent>
    const nextStore: ObsWidgetProfileStore<TContent> = {
      version: 1,
      activeProfileId: setAsActive ? pid : store.value.activeProfileId,
      profiles: {
        ...store.value.profiles,
        [pid]: {
          ...currentProfile,
          config: cloned,
          updatedAt: Date.now(),
        },
      },
    }
    draftConfig.value = cloned
    await persistStore(nextStore)
  }

  async function createProfile(name: string, copyFromCurrent = true) {
    const trimmed = name.trim() || `方案 ${profileList.value.length + 1}`
    const slug = `p_${Date.now().toString(36)}`
    const config = copyFromCurrent
      ? (mergeModuleConfig(draftConfig.value, currentModule.value, defaultPresetId) as ObsWidgetConfig<TContent>)
      : (createModuleDefaultConfig(currentModule.value, defaultPresetId) as ObsWidgetConfig<TContent>)

    const nextStore: ObsWidgetProfileStore<TContent> = {
      version: 1,
      activeProfileId: store.value.activeProfileId,
      profiles: {
        ...store.value.profiles,
        [slug]: {
          id: slug,
          name: trimmed,
          config,
          updatedAt: Date.now(),
        },
      },
    }
    await persistStore(nextStore)
    selectProfile(slug)
  }

  async function deleteProfile(profileId: string) {
    if (profileList.value.length <= 1 || !store.value.profiles[profileId]) return
    const nextProfiles = { ...store.value.profiles }
    delete nextProfiles[profileId]
    const fallbackId = Object.keys(nextProfiles)[0]
    const nextActive = store.value.activeProfileId === profileId ? fallbackId : store.value.activeProfileId
    const nextStore: ObsWidgetProfileStore<TContent> = {
      version: 1,
      activeProfileId: nextActive,
      profiles: nextProfiles,
    }
    await persistStore(nextStore)
    if (selectedProfileId.value === profileId) {
      selectProfile(nextActive)
    }
  }

  async function setActiveProfile(profileId: string) {
    if (!store.value.profiles[profileId]) return
    const nextStore: ObsWidgetProfileStore<TContent> = {
      ...store.value,
      activeProfileId: profileId,
    }
    await persistStore(nextStore)
  }

  function applyPreset(presetId: ObsAppearancePresetId) {
    const meta = getObsPresetMeta(presetId)
    const nextApp = cloneAppearance(meta.appearance)
    nextApp.layout.variant = draftConfig.value.appearance.layout.variant
    nextApp.layout.align = draftConfig.value.appearance.layout.align
    nextApp.layout.direction = draftConfig.value.appearance.layout.direction
    nextApp.layout.density = draftConfig.value.appearance.layout.density
    nextApp.layout.maxItems = draftConfig.value.appearance.layout.maxItems
    nextApp.layout.scrollMode = draftConfig.value.appearance.layout.scrollMode
    nextApp.layout.scrollSpeed = draftConfig.value.appearance.layout.scrollSpeed
    nextApp.layout.hideWhenEmpty = draftConfig.value.appearance.layout.hideWhenEmpty
    draftConfig.value = {
      ...draftConfig.value,
      appearance: nextApp,
    }
  }

  function resetDraft() {
    selectProfile(selectedProfileId.value)
  }

  watch(currentModule, () => {
    void load()
  }, { immediate: true })

  return {
    store,
    profileList,
    selectedProfileId,
    draftConfig,
    isDirty,
    isLoading,
    isSaving,
    load,
    selectProfile,
    saveCurrentProfile,
    createProfile,
    deleteProfile,
    setActiveProfile,
    applyPreset,
    resetDraft,
  }
}
