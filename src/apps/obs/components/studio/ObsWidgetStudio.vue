<script setup lang="ts">
import { Check, Copy, Eye, Plus, RotateCcw, Save, Star, Trash2 } from 'lucide-vue-next'
import { computed, onUnmounted, provide, ref } from 'vue'
import { toast } from 'vue-sonner'

import type { ObsDisplayFeedback } from '@/apps/obs/components/shared/obsDisplay'
import { getSampleObsFeedback } from '@/apps/obs/components/shared/useObsListFeedback'
import {
  type ObsListContentConfig,
  type ObsWidgetConfig,
  type ObsWidgetModuleId,
} from '@/apps/obs/core/obsWidgetConfig'
import type { ObsNotificationSource } from '@/domains/danmaku/useOBSNotification'
import { OBS_WIDGET_SURFACE_STYLE_KEY, useObsWidgetProfileManager } from '@/apps/obs/core/useObsWidgetConfig'
import StudioBranchMenu from '@/domains/content-studio/components/StudioBranchMenu.vue'
import StudioHistoryDiffModal from '@/domains/content-studio/components/StudioHistoryDiffModal.vue'
import { CURRENT_HOST } from '@/shared/config'
import { buildObsSourceUrl } from '@/shared/obs/obsUrl'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { copyToClipboard, getUserErrorMessage } from '@/shared/utils'

import ObsAppearanceEditor from './ObsAppearanceEditor.vue'
import ObsListContentEditor from './ObsListContentEditor.vue'

export interface StudioFrameOption {
  key: string
  label: string
  class: string
}

export type StudioPreviewBg = 'checker' | 'dark' | 'light' | 'game-dark' | 'game-light'

const DEFAULT_FRAME_OPTIONS: StudioFrameOption[] = [
  { key: 'card', label: '竖卡 380×540', class: 'w-[380px] h-[540px]' },
  { key: 'compact', label: '紧凑 340×240', class: 'w-[340px] h-[240px]' },
  { key: 'banner', label: '横条 680×88', class: 'w-[680px] h-[88px]' },
]

const props = withDefaults(
  defineProps<{
    moduleId: ObsWidgetModuleId
    obsPath: string
    userId?: number
    title?: string
    recommendedSize?: string
    extraParams?: Record<string, string | undefined>
    frameOptions?: StudioFrameOption[]
    defaultFrame?: string
    variantOptions?: { value: string; label: string }[]
    hideListLayoutControls?: boolean
  }>(),
  {
    title: 'OBS 组件外观预览与配置',
    recommendedSize: '推荐尺寸：竖卡 380×540 / 横条 680×88',
    hideListLayoutControls: false,
  },
)

const {
  store,
  profileList,
  selectedProfileId,
  draftConfig,
  customCss,
  studioRepo,
  applyLoadedEntry,
  isDirty,
  isSaving,
  selectProfile,
  saveCurrentProfile,
  createProfile,
  deleteProfile,
  setActiveProfile,
  applyPreset,
  resetDraft,
} = useObsWidgetProfileManager(() => props.moduleId)

const historyModalOpen = ref(false)
provide(OBS_WIDGET_SURFACE_STYLE_KEY, {
  moduleId: () => props.moduleId,
  customCss,
  assets: ref([]),
})

async function handleSwitchBranch(refName: string) {
  const entry = await studioRepo.switchBranch(refName)
  if (entry) applyLoadedEntry(entry)
}

async function handleCreateBranch(name: string, commitId?: string) {
  const entry = await studioRepo.createBranch(name, commitId ? { commitId } : undefined)
  if (entry) applyLoadedEntry(entry)
}

async function handleDeleteBranch(name: string) {
  const entry = await studioRepo.deleteBranch(name)
  if (entry) applyLoadedEntry(entry)
}

async function handleRestoreCommit(commitId: string) {
  const entry = await studioRepo.restoreCommit(commitId)
  if (entry) applyLoadedEntry(entry)
}

const resolvedFrameOptions = computed(() => props.frameOptions ?? DEFAULT_FRAME_OPTIONS)

const previewBg = ref<StudioPreviewBg>('checker')
const frameSize = ref<string>(props.defaultFrame ?? resolvedFrameOptions.value[0]?.key ?? 'card')
const dataSourceMode = ref<'demo' | 'live'>('demo')
const useDemoData = computed(() => dataSourceMode.value === 'demo')
const activeTab = ref('layout')

const creatingProfile = ref(false)
const newProfileName = ref('')
const previewFeedback = ref<ObsDisplayFeedback | null>(null)
let previewFeedbackTimer: ReturnType<typeof setTimeout> | null = null

function triggerPreviewFeedback(tone: 'danger' | 'success' = 'danger') {
  if (props.moduleId !== 'live-request' && props.moduleId !== 'music-request' && props.moduleId !== 'queue') {
    return
  }
  if (previewFeedbackTimer) clearTimeout(previewFeedbackTimer)
  previewFeedback.value = getSampleObsFeedback(props.moduleId as ObsNotificationSource, tone)
  previewFeedbackTimer = setTimeout(() => {
    previewFeedback.value = null
    previewFeedbackTimer = null
  }, 5000)
}

onUnmounted(() => {
  if (previewFeedbackTimer) clearTimeout(previewFeedbackTimer)
})

const bgOptions: { key: StudioPreviewBg; label: string }[] = [
  { key: 'checker', label: '透明网格' },
  { key: 'dark', label: '纯黑' },
  { key: 'light', label: '浅灰' },
  { key: 'game-dark', label: '暗色画面' },
  { key: 'game-light', label: '亮色画面' },
]

const currentFrameClass = computed(
  () => resolvedFrameOptions.value.find((f) => f.key === frameSize.value)?.class ?? resolvedFrameOptions.value[0].class,
)

const isCurrentActiveProfile = computed(() => store.value.activeProfileId === selectedProfileId.value)

const obsUrl = computed(() => {
  const params: Record<string, string> = {}
  // 仅当前已激活默认方案保持短链；切换到其他方案（含切回 default）均显式附带 ?profile=
  if (!isCurrentActiveProfile.value) {
    params.profile = selectedProfileId.value
  }
  if (props.extraParams) {
    for (const [key, value] of Object.entries(props.extraParams)) {
      if (value !== undefined && value !== '') {
        params[key] = value
      }
    }
  }
  return buildObsSourceUrl({
    path: props.obsPath,
    host: CURRENT_HOST,
    credential: 'public-id',
    userId: props.userId,
    params,
  })
})

async function handleSave(activate = false) {
  try {
    await saveCurrentProfile(activate)
    toast.success(activate ? '已保存并设为默认方案，OBS 将自动更新' : '已保存并同步到 OBS')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '保存失败'))
  }
}

async function handleCreateProfile() {
  if (!newProfileName.value.trim()) {
    toast.warning('请输入方案名称')
    return
  }
  try {
    await createProfile(newProfileName.value, true)
    newProfileName.value = ''
    creatingProfile.value = false
    toast.success('已创建新方案')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '创建方案失败'))
  }
}

async function handleDeleteProfile() {
  try {
    await deleteProfile(selectedProfileId.value)
    toast.success('方案已删除')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '删除失败'))
  }
}

async function handleSetActive() {
  try {
    await setActiveProfile(selectedProfileId.value)
    toast.success('已切换为主默认方案')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '切换失败'))
  }
}

async function copyObsLink() {
  if (!obsUrl.value) {
    toast.warning('尚未登录或未生成有效链接')
    return
  }
  await copyToClipboard(obsUrl.value, '已复制 OBS 源链接')
}
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
    <!-- 左侧 7 列：实时预览舞台 -->
    <Card class="lg:col-span-7 flex flex-col">
      <CardHeader class="p-3.5 pb-2.5">
        <div class="flex-between gap-2 flex-wrap">
          <div class="flex items-center gap-2 min-w-0">
            <Eye class="size-4 text-muted-foreground shrink-0" />
            <CardTitle class="text-xs font-semibold truncate">{{ title }}</CardTitle>
            <Badge
              v-if="isDirty"
              variant="secondary"
              class="text-[11px]"
            >
              未保存修改
            </Badge>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <slot name="toolbar" />
            <ToggleGroup
              v-model="dataSourceMode"
              type="single"
              size="xs"
            >
              <ToggleGroupItem value="demo">示例数据</ToggleGroupItem>
              <ToggleGroupItem value="live">实时数据</ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>

        <div class="flex-between gap-2 flex-wrap pt-2">
          <ToggleGroup
            v-model="previewBg"
            type="single"
            size="xs"
          >
            <ToggleGroupItem
              v-for="bg in bgOptions"
              :key="bg.key"
              :value="bg.key"
            >
              {{ bg.label }}
            </ToggleGroupItem>
          </ToggleGroup>

          <ToggleGroup
            v-model="frameSize"
            type="single"
            size="xs"
          >
            <ToggleGroupItem
              v-for="f in resolvedFrameOptions"
              :key="f.key"
              :value="f.key"
            >
              {{ f.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </CardHeader>

      <CardContent class="p-4 pt-2 flex flex-col gap-3">
        <div
          class="relative rounded-lg border border-border p-4 flex-center min-h-[580px] overflow-auto transition-colors"
          :class="{
            'bg-zinc-950': previewBg === 'dark',
            'bg-zinc-200': previewBg === 'light',
            'bg-[repeating-conic-gradient(#80808020_0%_25%,transparent_0%_50%)] bg-[length:16px_16px]':
              previewBg === 'checker',
            'bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900': previewBg === 'game-dark',
            'bg-gradient-to-br from-sky-200 via-rose-100 to-amber-100': previewBg === 'game-light',
          }"
        >
          <div
            class="max-w-full shrink-0"
            :class="currentFrameClass"
          >
            <slot
              :config="draftConfig as ObsWidgetConfig<any>"
              :demo-mode="useDemoData"
              :preview-bg="previewBg"
              :preview-feedback="previewFeedback"
            />
          </div>
        </div>

        <div class="flex-between gap-3 flex-wrap pt-1 border-t border-border/60">
          <span class="text-xs text-muted-foreground">{{ recommendedSize }}</span>
          <div class="flex items-center gap-2">
            <Button
              variant="outline"
              @click="copyObsLink"
            >
              <Copy class="size-3.5 mr-1.5" />
              复制 OBS 源链接
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- 右侧 5 列：方案管理 + 精细外观与内容自定义 -->
    <div class="lg:col-span-5 space-y-3">
      <Card>
        <CardHeader class="p-3.5 pb-2.5 space-y-2.5">
          <!-- Profile 管理行 -->
          <div class="flex items-center gap-1.5">
            <Select
              :model-value="selectedProfileId"
              @update:model-value="(v) => selectProfile(String(v))"
            >
              <SelectTrigger class="flex-1 min-w-0">
                <SelectValue placeholder="选择外观方案" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="p in profileList"
                  :key="p.id"
                  :value="p.id"
                >
                  {{ p.name }}{{ p.id === store.activeProfileId ? ' (默认)' : '' }}
                </SelectItem>
              </SelectContent>
            </Select>

            <SimpleTooltip content="新建方案">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="新建方案"
                @click="creatingProfile = !creatingProfile"
              >
                <Plus class="size-3.5" />
              </Button>
            </SimpleTooltip>

            <SimpleTooltip :content="isCurrentActiveProfile ? '当前已是默认方案' : '设为默认方案'">
              <Button
                :variant="isCurrentActiveProfile ? 'secondary' : 'outline'"
                size="icon-sm"
                :disabled="isCurrentActiveProfile || isSaving"
                aria-label="设为默认方案"
                @click="handleSetActive"
              >
                <Star
                  class="size-3.5"
                  :class="isCurrentActiveProfile ? 'fill-amber-400 text-amber-400' : ''"
                />
              </Button>
            </SimpleTooltip>

            <Popconfirm
              v-if="profileList.length > 1"
              title="删除此外观方案？"
              description="删除后无法恢复"
              @confirm="handleDeleteProfile"
            >
              <template #trigger>
                <span class="inline-flex">
                  <SimpleTooltip content="删除当前方案">
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label="删除当前方案"
                    >
                      <Trash2 class="size-3.5 text-destructive" />
                    </Button>
                  </SimpleTooltip>
                </span>
              </template>
            </Popconfirm>
          </div>

          <div
            v-if="creatingProfile"
            class="flex items-center gap-1.5"
          >
            <Input
              v-model="newProfileName"
              placeholder="输入方案名称，如：游戏纯文字"
              class="flex-1"
              @keyup.enter="handleCreateProfile"
            />
            <Button
              :disabled="isSaving"
              @click="handleCreateProfile"
            >
              <Check class="size-3.5 mr-1" />
              创建
            </Button>
          </div>

          <!-- 保存操作条 -->
          <div class="flex items-center gap-2">
            <StudioBranchMenu
              :active-ref="studioRepo.activeRef.value"
              :active-commit-id="studioRepo.activeCommitId.value"
              :published-commit-id="studioRepo.publishedCommitId.value"
              :refs="studioRepo.refs.value"
              :is-dirty="isDirty"
              :disabled="isSaving"
              @switch="handleSwitchBranch"
              @create="(name) => handleCreateBranch(name)"
              @delete="handleDeleteBranch"
              @preview="(refName) => studioRepo.openPreview({ refName })"
              @open-history="historyModalOpen = true"
            />
            <Button
              class="flex-1"
              :disabled="!isDirty || isSaving"
              @click="handleSave(false)"
            >
              <Save class="size-3.5 mr-1.5" />
              {{ isSaving ? '保存中...' : '保存并同步到 OBS' }}
            </Button>
            <SimpleTooltip content="撤销未保存修改">
              <Button
                variant="outline"
                size="icon-sm"
                :disabled="!isDirty || isSaving"
                aria-label="撤销修改"
                @click="resetDraft"
              >
                <RotateCcw class="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
        </CardHeader>

        <CardContent class="p-3.5 pt-0">
          <Tabs v-model="activeTab">
            <TabsList class="w-full grid grid-cols-4 mb-3">
              <TabsTrigger value="layout">预设排版</TabsTrigger>
              <TabsTrigger value="style">背景字体</TabsTrigger>
              <TabsTrigger value="content">显示内容</TabsTrigger>
              <TabsTrigger value="css">自定义 CSS</TabsTrigger>
            </TabsList>

            <ScrollArea class="h-[490px] pr-2 [&_[data-reka-scroll-area-viewport]>div]:!block">
              <TabsContent
                value="layout"
                class="mt-0"
              >
                <ObsAppearanceEditor
                  v-model="draftConfig.appearance"
                  section="layout"
                  :variant-options="variantOptions"
                  :hide-list-controls="hideListLayoutControls"
                  @apply-preset="applyPreset"
                />
              </TabsContent>

              <TabsContent
                value="style"
                class="mt-0"
              >
                <ObsAppearanceEditor
                  v-model="draftConfig.appearance"
                  section="style"
                  :variant-options="variantOptions"
                  :hide-list-controls="hideListLayoutControls"
                  @apply-preset="applyPreset"
                />
              </TabsContent>

              <TabsContent
                value="content"
                class="mt-0"
              >
                <slot
                  name="content"
                  :config="draftConfig as ObsWidgetConfig<any>"
                >
                  <ObsListContentEditor
                    v-model="draftConfig.content as ObsListContentConfig"
                    :module-id="moduleId"
                    @preview-feedback="triggerPreviewFeedback"
                  />
                </slot>
              </TabsContent>

              <TabsContent
                value="css"
                class="mt-0 space-y-3"
              >
                <FormField
                  label="自定义 CSS"
                  description="仅作用于当前组件，可直接覆盖 --obs-bg、--obs-fg、--obs-radius 等样式变量。"
                >
                  <Textarea
                    v-model="customCss"
                    rows="16"
                    class="font-mono text-xs"
                    placeholder=":root { --obs-radius: 20px; }"
                  />
                </FormField>
              </TabsContent>
            </ScrollArea>
          </Tabs>
        </CardContent>
      </Card>

      <StudioHistoryDiffModal
        v-model:show="historyModalOpen"
        repo-type="obs_widgets"
        repo-key="default"
        :active-ref="studioRepo.activeRef.value"
        :published-commit-id="studioRepo.publishedCommitId.value"
        :is-dirty="isDirty"
        title="OBS 组件版本历史"
        @restore="handleRestoreCommit"
        @publish="(commitId) => studioRepo.publishCommit(commitId)"
        @checkout="({ name, commitId }) => handleCreateBranch(name, commitId)"
        @preview="(commitId) => studioRepo.openPreview({ commitId })"
      />

      <slot name="extra" />
    </div>
  </div>
</template>
