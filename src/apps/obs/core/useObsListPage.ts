import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { useAccount } from '@/api/account'
import { firstQueryValue, parsePositiveId } from '@/shared/obs/obsUrl'

import type {
  ObsAppearancePresetId,
  ObsListContentConfig,
  ObsWidgetConfig,
  ObsWidgetModuleId,
} from './obsWidgetConfig'
import { type ObsWidgetRuntimeOverrides, useObsWidgetRuntimeConfig } from './useObsWidgetConfig'

export interface ObsListPageBaseProps {
  id?: number
  active?: boolean
  visible?: boolean
  speedMultiplier?: number
  themeStyle?: string
  profile?: string
  previewConfig?: ObsWidgetConfig<ObsListContentConfig>
  borderRadiusOverride?: number
  disableShadow?: boolean
  demoMode?: boolean
}

export function useObsListPage(
  moduleId: ObsWidgetModuleId,
  props: ObsListPageBaseProps,
  defaultPresetId: ObsAppearancePresetId = 'glass-dark',
) {
  const route = useRoute()
  const account = useAccount()

  const currentId = computed<string>(() => {
    const value = props.id ?? firstQueryValue(route.query.id)
    return value === undefined || value === null ? '' : String(value)
  })

  const targetUserId = computed(
    () => parsePositiveId(currentId.value) || (account.value.id > 0 ? String(account.value.id) : ''),
  )

  const overrides = computed<ObsWidgetRuntimeOverrides>(() => ({
    profile: props.profile,
    style: props.themeStyle,
    speedMultiplier: props.speedMultiplier,
    borderRadiusOverride: props.borderRadiusOverride,
    disableShadow: props.disableShadow,
  }))

  const { config, refreshConfig } = useObsWidgetRuntimeConfig({
    moduleId,
    userId: targetUserId,
    defaultPresetId,
    previewConfig: () => props.previewConfig,
    overrides,
  })

  // 独立 OBS 浏览器源（未通过父组件传入 props.id 且非预览模式）才响应 hideWhenEmpty 自动隐身
  const allowAutoHide = computed(() => props.id === undefined && !props.previewConfig && !props.demoMode)

  return {
    route,
    account,
    currentId,
    targetUserId,
    config,
    allowAutoHide,
    refreshConfig,
  }
}
