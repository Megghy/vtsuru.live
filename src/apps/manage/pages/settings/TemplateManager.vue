<script setup lang="ts">
import {
  ChevronDown as ChevronDown20Regular,
  PanelLeftClose as PanelLeftContract20Filled,
  PanelLeftOpen as PanelLeftExpand20Filled,
} from 'lucide-vue-next'
import { useElementBounding, useWindowSize } from '@vueuse/core'
import { computed, onMounted, ref, shallowRef, watch } from 'vue'

import { downloadConfigDirect, SaveTemplateSettings, useAccount } from '@/api/account'
import DynamicForm from '@/apps/manage/components/DynamicForm.vue'
import { fetchUserPagesSettingsByUserId } from '@/domains/user-page/api'
import { getUserPageThemeCssVars } from '@/domains/user-page/background'
import { mergeThemeWithSiteTemplate, resolveSiteTemplateId } from '@/domains/user-page/site-templates/registry'
import { resolvePageThemeIsDark } from '@/domains/user-page/theme'
import { resolveGlobalUserPageTheme } from '@/domains/user-page/themeConfig'
import type { UserPagesSettings } from '@/domains/user-page/types'
import nana7miPlaceholder from '@/assets/images/schedule/nana7mi-placeholder.webp'
import { useRouteQueryParam } from '@/shared/composables/useRouteQueryParam'
import { FETCH_API } from '@/shared/config'
import type { TemplateCapability } from '@/domains/templates/templateCapabilities'
import { CapabilityCategories, groupCapabilities } from '@/domains/templates/templateCapabilities'
import type { TemplateMapType } from '@/domains/templates/templates'
import { ScheduleTemplateMap, SongListTemplateMap } from '@/domains/templates/templates'
import type { ConfigItemDefinition } from '@/shared/types/VTsuruConfigTypes'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { Spin } from '@/shared/ui/spin'
import { Tag } from '@/shared/ui/tag'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip'
import { formatUserError, isDarkMode, useMessage } from '@/shared/utils'

import '@/domains/song-list/templates/songListTheme.css'
import { schedulePreviewData, songListPreviewData } from './templatePreviewData'

const props = defineProps<{
  fixedPage?: 'schedule' | 'songlist'
  fillHeight?: boolean
}>()

interface TemplateOption {
  label: string
  value: string
  capabilities: readonly TemplateCapability[]
}

interface TemplateGroup {
  TemplateMap: TemplateMapType
  Options: TemplateOption[]
  Data: unknown
}

const accountInfo = useAccount()
const message = useMessage()
const userPageSettings = ref<UserPagesSettings | null>(null)

const isSaving = ref(false)
const isFormSaving = ref(false)
const configCollapsed = ref(false)

const shouldFillHeight = computed(() => props.fillHeight ?? Boolean(props.fixedPage))

// 独立页面模式下工作区占满视口剩余高度
const workspaceRef = ref<HTMLElement>()
const { top: workspaceTop } = useElementBounding(workspaceRef, { windowScroll: false })
const { height: windowHeight } = useWindowSize()
const BOTTOM_GAP = 56
const workspaceHeight = computed(() => {
  if (shouldFillHeight.value) return undefined
  const height = windowHeight.value - workspaceTop.value - BOTTOM_GAP
  return height > 320 ? `${height}px` : '320px'
})

// 预览头部展示用的 B站用户信息
const biliUserInfo = ref()
onMounted(async () => {
  if (!accountInfo.value?.biliId) return
  try {
    const response = await fetch(
      `${FETCH_API}https://workers.vrp.moe/api/bilibili/user-info/${accountInfo.value.biliId}`,
    )
    const data = await response.json()
    if (data.code === 0) biliUserInfo.value = data.card
  } catch (err) {
    console.error('获取B站用户数据失败:', err)
  }
})

onMounted(async () => {
  if (!accountInfo.value?.id) return
  try {
    userPageSettings.value = await fetchUserPagesSettingsByUserId(accountInfo.value.id)
  } catch (err) {
    console.error('加载展示页主题失败:', err)
    message.warning('个人主页主题加载失败，当前预览使用默认主题')
  }
})

const previewTheme = computed(() =>
  mergeThemeWithSiteTemplate(
    resolveSiteTemplateId(userPageSettings.value?.siteTemplate),
    resolveGlobalUserPageTheme(userPageSettings.value) as Record<string, unknown>,
  ),
)

const previewThemeMode = computed(() => {
  const mode = previewTheme.value.pageThemeMode
  return mode === 'light' || mode === 'dark' ? mode : 'auto'
})

const previewIsDark = computed(() => resolvePageThemeIsDark(previewThemeMode.value, isDarkMode.value))
const previewThemeVars = computed(() => getUserPageThemeCssVars(previewTheme.value, previewIsDark.value))

function toOptions(map: TemplateMapType): TemplateOption[] {
  return Object.entries(map)
    .filter(([value]) => value !== '')
    .map(([value, v]) => ({
      label: v.name,
      value,
      capabilities: v.capabilities ?? [],
    }))
}

const groups: Record<'schedule' | 'songlist', TemplateGroup> = {
  schedule: {
    TemplateMap: ScheduleTemplateMap,
    Options: toOptions(ScheduleTemplateMap),
    Data: schedulePreviewData,
  },
  songlist: {
    TemplateMap: SongListTemplateMap,
    Options: toOptions(SongListTemplateMap),
    Data: songListPreviewData,
  },
}

const selectedTemplateKey = ref<Record<'schedule' | 'songlist', string>>({
  schedule: accountInfo.value?.settings?.scheduleTemplate || 'default',
  songlist: accountInfo.value?.settings?.songListTemplate || 'traditional',
})

watch(
  () => [accountInfo.value?.settings?.scheduleTemplate, accountInfo.value?.settings?.songListTemplate] as const,
  ([scheduleTpl, songListTpl]) => {
    selectedTemplateKey.value = {
      schedule: scheduleTpl || 'default',
      songlist: songListTpl || 'traditional',
    }
  },
  { immediate: true },
)

const pageOptions = [
  { label: '日程表', value: 'schedule' },
  { label: '歌单', value: 'songlist' },
]

const routePage = props.fixedPage ? ref(props.fixedPage) : useRouteQueryParam('template', 'songlist', { transform: String })

watch(
  routePage,
  (v) => {
    if (!props.fixedPage && v !== 'schedule' && v !== 'songlist') {
      routePage.value = 'songlist'
    }
  },
  { immediate: true },
)

const pageKey = computed<'schedule' | 'songlist'>(() =>
  props.fixedPage ?? (routePage.value === 'schedule' ? 'schedule' : 'songlist'),
)
const group = computed(() => groups[pageKey.value])

const selectedKey = computed({
  get: () => selectedTemplateKey.value[pageKey.value],
  set: (v) => (selectedTemplateKey.value[pageKey.value] = v),
})

const activeSavedKey = computed(() => {
  if (pageKey.value === 'songlist') {
    return accountInfo.value?.settings?.songListTemplate || 'traditional'
  }
  return accountInfo.value?.settings?.scheduleTemplate || 'default'
})
const isCurrentApplied = computed(() => selectedKey.value === activeSavedKey.value)

const currentTemplate = computed(() => group.value.TemplateMap[selectedKey.value])
const previewComponent = computed(() => currentTemplate.value?.component)
const settingName = computed(() => currentTemplate.value?.settingName)
const capabilityGroups = computed(() => groupCapabilities(currentTemplate.value?.capabilities))
const capabilityExpanded = ref(false)
const capabilityCount = computed(() => currentTemplate.value?.capabilities?.length ?? 0)

const capabilityFilter = ref<TemplateCapability[]>([])
watch(pageKey, () => {
  capabilityFilter.value = []
})

const filteredTemplateOptions = computed<TemplateOption[]>(() => {
  const need = capabilityFilter.value
  if (!need.length) return group.value.Options
  return group.value.Options.filter((opt) => need.every((cap) => opt.capabilities.includes(cap)))
})

interface PreviewTemplateInstance {
  Config?: ConfigItemDefinition[]
  DefaultConfig?: Record<string, unknown>
}

interface FormContext {
  name: string
  schema: ConfigItemDefinition[]
}

const previewRef = shallowRef<PreviewTemplateInstance>()
const formContext = shallowRef<FormContext>()
const configDataCache = ref<Record<string, Record<string, unknown>>>({})
const configSchema = computed(() =>
  formContext.value?.name === settingName.value ? formContext.value.schema : undefined,
)
const currentConfigData = computed(() => (settingName.value ? configDataCache.value[settingName.value] : undefined))

function parseConfigData(data: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(data)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('模板配置格式无效')
  return parsed as Record<string, unknown>
}

async function loadConfig(name: string, defaults: Record<string, unknown>) {
  if (name in configDataCache.value) return

  try {
    const response = await downloadConfigDirect(name)
    if (response.code === 200) {
      configDataCache.value[name] = { ...defaults, ...parseConfigData(response.data) }
    } else if (response.code === 404) {
      configDataCache.value[name] = { ...defaults }
    } else {
      message.error(formatUserError('获取模板配置失败', response.message))
    }
  } catch (err) {
    message.error(formatUserError('获取模板配置失败', err))
  }
}

function onPreviewMounted() {
  const name = settingName.value
  const instance = previewRef.value
  if (!name || !instance?.Config) return

  formContext.value = { name, schema: instance.Config }
  void loadConfig(name, instance.DefaultConfig ?? {})
}

watch(
  settingName,
  () => {
    previewRef.value = undefined
    formContext.value = undefined
  },
  { flush: 'sync' },
)

async function setAsDisplayTemplate() {
  if (!accountInfo.value) return
  isSaving.value = true
  try {
    const payload =
      pageKey.value === 'songlist'
        ? { songListTemplate: selectedKey.value }
        : { scheduleTemplate: selectedKey.value === 'default' ? '' : selectedKey.value }
    const ok = await SaveTemplateSettings(payload)
    if (ok) {
      message.success('已设为展示模板')
    }
  } catch (err) {
    message.error(formatUserError('保存失败', err))
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <Spin
    :show="isSaving"
    class="relative flex flex-col gap-3"
    :class="{ 'h-full min-h-0 flex-1': shouldFillHeight }"
  >
    <div class="flex flex-wrap items-center gap-3 shrink-0">
      <div
        v-if="!fixedPage"
        class="flex items-center gap-2"
      >
        <span class="text-xs text-muted-foreground">页面</span>
        <div class="w-28">
          <Select
            v-model="routePage"
            :disabled="isFormSaving"
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in pageOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <span class="text-xs text-muted-foreground">模板</span>
        <div class="min-w-[200px]">
          <Select
            v-model="selectedKey"
            :disabled="isFormSaving"
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in filteredTemplateOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }} {{ opt.capabilities?.length ? `(${opt.capabilities.length} 项能力)` : '' }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Button
        :disabled="isSaving || isCurrentApplied"
        @click="setAsDisplayTemplate"
      >
        {{ isCurrentApplied ? '当前正在使用' : '设为展示模板' }}
      </Button>

      <Badge
        v-if="isCurrentApplied"
        variant="secondary"
        size="xs"
      >
        已生效
      </Badge>

      <Button
        v-if="settingName"
        variant="outline"
        @click="configCollapsed = !configCollapsed"
      >
        <component
          :is="configCollapsed ? PanelLeftExpand20Filled : PanelLeftContract20Filled"
          class="size-3.5 mr-1"
        />
        {{ configCollapsed ? '展开配置' : '折叠配置' }}
      </Button>
    </div>

    <!-- 当前模板能力标签 -->
    <div
      v-if="capabilityGroups.length"
      class="py-2 px-3 rounded-lg bg-muted border border-border shrink-0"
    >
      <Button
        variant="ghost"
        class="w-full h-auto p-0 justify-start gap-1.5"
        @click="capabilityExpanded = !capabilityExpanded"
      >
        <component
          :is="ChevronDown20Regular"
          class="size-3.5 text-muted-foreground transition-transform duration-150"
          :class="{ 'rotate-180': capabilityExpanded }"
        />
        <span class="text-xs font-semibold text-foreground">模板能力</span>
        <span class="text-[11px] text-muted-foreground">
          共 {{ capabilityCount }} 项{{ capabilityExpanded ? '' : ' · 点击展开' }}
        </span>
      </Button>
      <div
        v-show="capabilityExpanded"
        class="flex flex-wrap gap-3.5 mt-2.5"
      >
        <div
          v-for="g in capabilityGroups"
          :key="g.category"
          class="flex items-center flex-wrap gap-1.5 pr-3.5 border-r border-border last:border-r-0"
        >
          <span
            class="inline-flex items-center gap-1 text-xs font-semibold"
            :style="{ color: CapabilityCategories[g.category].color }"
          >
            <component
              :is="CapabilityCategories[g.category].icon"
              class="size-3.5"
            />
            {{ CapabilityCategories[g.category].name }}
          </span>
          <TooltipProvider
            v-for="cap in g.items"
            :key="cap.id"
          >
            <Tooltip>
              <TooltipTrigger as-child>
                <Tag
                  variant="outline"
                  class="text-[11px] h-5 px-1.5 flex items-center gap-1"
                >
                  <component
                    :is="CapabilityCategories[g.category].icon"
                    class="size-3"
                  />
                  {{ cap.name }}
                </Tag>
              </TooltipTrigger>
              <TooltipContent>
                {{ cap.description }}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
    </div>

    <Separator class="shrink-0" />

    <div
      ref="workspaceRef"
      class="flex flex-col md:flex-row gap-4 items-stretch overflow-y-auto md:overflow-hidden"
      :class="{ 'flex-1 min-h-0': shouldFillHeight }"
      :style="workspaceHeight ? { height: workspaceHeight } : undefined"
    >
      <!-- 左: 配置表单 -->
      <Transition name="fade">
        <div
          v-if="settingName && !configCollapsed"
          class="w-full md:w-80 max-md:h-64 shrink-0 rounded-lg border border-border bg-card overflow-hidden"
        >
          <div
            v-if="!configSchema || !currentConfigData"
            class="min-h-[200px] flex-center"
          >
            <Spin />
          </div>
          <DynamicForm
            v-else
            :key="settingName"
            :name="settingName"
            :config-data="currentConfigData"
            :config="configSchema"
            fill-height
            @saving-change="isFormSaving = $event"
          />
        </div>
      </Transition>

      <!-- 右: 实时预览 -->
      <div class="flex-1 min-w-0 max-md:min-h-80 rounded-lg border border-border overflow-hidden bg-card flex flex-col">
        <Transition name="fade">
          <div
            v-if="previewComponent"
            :key="selectedKey"
            class="flex-1 overflow-y-auto scrollbar-thin relative bg-background text-foreground"
            :class="{
              'song-list-surface': pageKey === 'songlist',
              'schedule-template-surface': pageKey === 'schedule',
            }"
            :style="previewThemeVars"
          >
            <TooltipProvider>
              <Suspense>
                <component
                  :is="previewComponent"
                  ref="previewRef"
                  :user-info="accountInfo"
                  :bili-info="biliUserInfo"
                  :data="group.Data"
                  :config="currentConfigData"
                  :preview-portrait="
                    pageKey === 'schedule' && ['pinky', 'liveposter'].includes(selectedKey)
                      ? nana7miPlaceholder
                      : undefined
                  "
                  @vue:mounted="onPreviewMounted"
                />
              </Suspense>
            </TooltipProvider>
          </div>
        </Transition>
      </div>
    </div>
  </Spin>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
