<script setup lang="ts">
import { computed, inject, toValue } from 'vue'
import type { CSSProperties } from 'vue'

import type { ObsWidgetAppearance, ObsWidgetModuleId } from '@/apps/obs/core/obsWidgetConfig'
import { OBS_WIDGET_SURFACE_STYLE_KEY } from '@/apps/obs/core/useObsWidgetConfig'
import { useObsTypography } from '@/apps/obs/core/useObsTypography'
import type { CustomHtmlAsset } from '@/domains/user-page/block/customHtmlContract'
import { useLayeredThemeVars, useScopedUserCustomCss } from '@/domains/user-page/runtime/customCss'

const props = withDefaults(
  defineProps<{
    appearance: ObsWidgetAppearance
    hidden?: boolean
    moduleId?: ObsWidgetModuleId
    customCss?: string
    assets?: CustomHtmlAsset[]
  }>(),
  {
    hidden: false,
    moduleId: undefined,
    customCss: '',
    assets: () => [],
  },
)

const injectedStyle = inject(OBS_WIDGET_SURFACE_STYLE_KEY, null)
const effectiveModuleId = computed(() => props.moduleId ?? (injectedStyle ? toValue(injectedStyle.moduleId) : undefined))
const effectiveCustomCss = computed(() => (props.customCss?.trim() ? props.customCss : (injectedStyle?.customCss.value ?? '')))
const effectiveAssets = computed(() => (props.assets?.length ? props.assets : (injectedStyle?.assets.value ?? [])))

const { cssVars } = useObsTypography(() => props.appearance)
const scopeId = `obs-${Math.random().toString(36).slice(2, 10)}`
const scopeSelector = `[data-vtsuru-widget-scope="${scopeId}"]`

useLayeredThemeVars(scopeSelector, cssVars, 'vtsuruWidgetThemeDefaults')

useScopedUserCustomCss(
  scopeSelector,
  () => (effectiveCustomCss.value.trim() ? [{ label: effectiveModuleId.value ?? 'obs-widget', css: effectiveCustomCss.value }] : []),
  {
    assets: () => effectiveAssets.value,
    datasetKey: 'vtsuruUserCustomCss',
  },
)

const assetVars = computed<CSSProperties>(() => {
  const vars: Record<string, string> = {}
  for (const item of effectiveAssets.value) {
    if (item?.key && item.file?.path) {
      vars[`--vtsuru-asset-${item.key}`] = `url("${item.file.path.replaceAll('"', '\\"')}")`
    }
  }
  return vars
})

const isBare = computed(() => props.appearance.surface.mode === 'bare')
const alignClass = computed(() => {
  switch (props.appearance.layout.align) {
    case 'center':
      return 'text-center items-center'
    case 'right':
      return 'text-right items-end'
    default:
      return 'text-left items-start'
  }
})
</script>

<template>
  <div
    class="obs-surface-shell size-full box-border overflow-hidden transition-opacity duration-200 flex flex-col"
    :class="[
      alignClass,
      hidden ? 'opacity-0 pointer-events-none' : 'opacity-100',
      isBare ? 'obs-surface-bare' : 'obs-surface-framed',
    ]"
    :style="assetVars"
    :data-vtsuru-widget-scope="scopeId"
    :data-vtsuru-widget="effectiveModuleId"
    data-vtsuru-part="root"
    :data-surface-mode="appearance.surface.mode"
    :data-badge-style="appearance.surface.badgeStyle"
    :data-align="appearance.layout.align"
    :data-density="appearance.layout.density"
  >
    <slot />
  </div>
</template>

<style scoped>
.obs-surface-shell {
  font-family: var(--obs-font-family);
  font-size: var(--obs-font-size);
  font-weight: var(--obs-font-weight);
  line-height: var(--obs-line-height);
  color: var(--obs-fg);
  text-shadow: var(--obs-text-shadow);
  background-color: var(--obs-bg);
  backdrop-filter: blur(var(--obs-blur));
  -webkit-backdrop-filter: blur(var(--obs-blur));
  border-width: var(--obs-border-width);
  border-style: solid;
  border-color: var(--obs-border-color);
  border-radius: var(--obs-radius);
  padding: var(--obs-padding);
  box-shadow: var(--obs-shadow);
  font-variant-numeric: tabular-nums;
}
</style>
