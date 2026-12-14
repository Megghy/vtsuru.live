<script setup lang="ts">
import { RefreshCw } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'

import type { ActionStep, TriggerType } from '@/apps/client/store/autoAction/types'
import { ActionType } from '@/apps/client/store/autoAction/types'
import { useOBSStore } from '@/apps/client/store/useOBSStore'
import { useObsSceneControl } from '@/apps/client/store/useObsSceneControl'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import TemplateEditor from '../TemplateEditor.vue'

const props = defineProps<{
  step: ActionStep
  triggerType: TriggerType
}>()

const obs = useOBSStore()
const sceneCtrl = useObsSceneControl()

const CURRENT_SCENE_SENTINEL = '__current__'

onMounted(async () => {
  if (props.step.actionType === ActionType.OBS_SCENE_SWITCH) {
    await sceneCtrl.refreshProjects()
    if (props.step.config.obsSceneProjectId) {
      await sceneCtrl.loadProject(props.step.config.obsSceneProjectId)
    }
  }
  if (
    obs.obsConnected &&
    (props.step.actionType === ActionType.OBS_SET_MUTE || props.step.actionType === ActionType.OBS_SET_VOLUME) &&
    obs.obsInputs.length === 0
  ) {
    void obs.fetchObsInputs().catch(() => {})
  }
})

watch(
  () => props.step.actionType,
  async (type) => {
    if (type === ActionType.OBS_SCENE_SWITCH) {
      await sceneCtrl.refreshProjects()
      if (props.step.config.obsSceneProjectId) {
        await sceneCtrl.loadProject(props.step.config.obsSceneProjectId)
      }
    }
  },
)

const selectedProjectSubScenes = computed(() =>
  props.step.config.obsSceneProjectId ? sceneCtrl.getSubScenesFor(props.step.config.obsSceneProjectId) : [],
)

const sceneOptions = computed(() => obs.obsScenes)
const sourceOptions = ref<string[]>([])
const filterOptions = ref<string[]>([])
const loadingSources = ref(false)
const loadingFilters = ref(false)

const effectiveSceneForLookup = computed(() => {
  const configured = props.step.config.obsSceneName?.trim()
  return configured || obs.currentObsScene || obs.obsScenes[0] || ''
})

async function loadSourcesForScene() {
  if (!obs.obsConnected || !effectiveSceneForLookup.value) {
    sourceOptions.value = []
    return
  }
  loadingSources.value = true
  try {
    const res = await obs.getSceneItems(effectiveSceneForLookup.value)
    sourceOptions.value = Array.from(new Set(res.items.map((item) => item.sourceName).filter(Boolean)))
  } catch {
    sourceOptions.value = []
  } finally {
    loadingSources.value = false
  }
}

async function loadFiltersForSource() {
  const sourceName = props.step.config.obsSourceName?.trim()
  if (!obs.obsConnected || !sourceName) {
    filterOptions.value = []
    return
  }
  loadingFilters.value = true
  try {
    const list = await obs.getSourceFilters(sourceName)
    filterOptions.value = list.map((f) => f.filterName).filter(Boolean)
  } catch {
    filterOptions.value = []
  } finally {
    loadingFilters.value = false
  }
}

watch(
  [() => obs.obsConnected, effectiveSceneForLookup, () => props.step.actionType],
  ([connected, _scene, type]) => {
    if (
      connected &&
      (type === ActionType.OBS_SOURCE_VISIBLE ||
        type === ActionType.OBS_FILTER_ENABLED ||
        type === ActionType.OBS_SET_TEXT)
    ) {
      void loadSourcesForScene()
    }
  },
  { immediate: true },
)

watch(
  [() => obs.obsConnected, () => props.step.config.obsSourceName, () => props.step.actionType],
  ([connected, _source, type]) => {
    if (connected && type === ActionType.OBS_FILTER_ENABLED) {
      void loadFiltersForSource()
    }
  },
  { immediate: true },
)

const allCandidateSources = computed(() => {
  const set = new Set<string>([...sourceOptions.value, ...obs.obsScenes])
  return Array.from(set)
})
</script>

<template>
  <div class="space-y-3">
    <Alert
      v-if="!obs.obsConnected && step.actionType !== ActionType.OBS_SCENE_SWITCH"
      size="sm"
      variant="warning"
    >
      <AlertDescription class="m-0">
        当前 OBS 未连接，可先手动填写场景或源名称；连接 OBS 后自动提供下拉选项。
      </AlertDescription>
    </Alert>

    <!-- VTsuru 子场景切换 -->
    <template v-if="step.actionType === ActionType.OBS_SCENE_SWITCH">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField
          label="VTsuru 场景项目"
          class="min-w-0"
        >
          <Select
            :model-value="step.config.obsSceneProjectId ? String(step.config.obsSceneProjectId) : ''"
            @update:model-value="
              (v) => {
                const id = v ? Number(v) : undefined
                step.config.obsSceneProjectId = id
                step.config.obsSubSceneId = ''
                if (id) void sceneCtrl.loadProject(id)
              }
            "
          >
            <SelectTrigger class="w-full">
              <SelectValue placeholder="选择云端场景项目" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="proj in sceneCtrl.projects"
                :key="proj.id"
                :value="String(proj.id)"
              >
                {{ proj.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField
          label="目标子场景"
          class="min-w-0"
        >
          <Select
            :model-value="step.config.obsSubSceneId ?? ''"
            :disabled="!step.config.obsSceneProjectId || selectedProjectSubScenes.length === 0"
            @update:model-value="(v) => (step.config.obsSubSceneId = String(v ?? ''))"
          >
            <SelectTrigger class="w-full">
              <SelectValue placeholder="选择子场景" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="sub in selectedProjectSubScenes"
                :key="sub.id"
                :value="sub.id"
              >
                {{ sub.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>
    </template>

    <!-- 切换本地 OBS 场景 -->
    <template v-else-if="step.actionType === ActionType.OBS_SWITCH_SCENE">
      <FormField label="目标 OBS 场景">
        <div class="space-y-1.5">
          <Select
            v-if="sceneOptions.length > 0"
            :model-value="step.config.obsSceneName ?? ''"
            @update:model-value="(v) => (step.config.obsSceneName = String(v ?? ''))"
          >
            <SelectTrigger class="w-full">
              <SelectValue placeholder="选择 OBS 场景" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="s in sceneOptions"
                :key="s"
                :value="s"
              >
                {{ s }}
              </SelectItem>
            </SelectContent>
          </Select>
          <Input
            v-model="step.config.obsSceneName"
            placeholder="或手动输入精确场景名"
          />
        </div>
      </FormField>
    </template>

    <!-- 控制源显隐 -->
    <template v-else-if="step.actionType === ActionType.OBS_SOURCE_VISIBLE">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField
          label="所在场景（留空操作当前场景）"
          class="min-w-0"
        >
          <Select
            v-if="sceneOptions.length > 0"
            :model-value="step.config.obsSceneName || CURRENT_SCENE_SENTINEL"
            @update:model-value="
              (v) => (step.config.obsSceneName = v === CURRENT_SCENE_SENTINEL ? '' : String(v ?? ''))
            "
          >
            <SelectTrigger class="w-full">
              <SelectValue placeholder="选择所在场景" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem :value="CURRENT_SCENE_SENTINEL">当前场景（跟随切换）</SelectItem>
              <SelectItem
                v-for="s in sceneOptions"
                :key="s"
                :value="s"
              >
                {{ s }}
              </SelectItem>
            </SelectContent>
          </Select>
          <Input
            v-else
            v-model="step.config.obsSceneName"
            placeholder="留空默认当前场景"
          />
        </FormField>

        <FormField
          label="OBS 源名称"
          class="min-w-0"
        >
          <div class="space-y-1.5">
            <div
              v-if="sourceOptions.length > 0"
              class="flex items-center gap-1.5"
            >
              <Select
                :model-value="step.config.obsSourceName ?? ''"
                @update:model-value="(v) => (step.config.obsSourceName = String(v ?? ''))"
              >
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="选择 OBS 源" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="src in sourceOptions"
                    :key="src"
                    :value="src"
                  >
                    {{ src }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <Button
                size="icon-sm"
                variant="ghost"
                :disabled="loadingSources"
                aria-label="刷新源列表"
                @click="loadSourcesForScene"
              >
                <RefreshCw
                  class="size-3.5"
                  :class="{ 'animate-spin': loadingSources }"
                />
              </Button>
            </div>
            <Input
              v-model="step.config.obsSourceName"
              placeholder="或手动输入精确源名"
            />
          </div>
        </FormField>
      </div>

      <SettingRow
        type="switch"
        variant="compact"
        title="显示源"
        hint="开启表示显示，关闭表示隐藏"
        :model-value="step.config.obsSourceVisible ?? true"
        @update:model-value="(v: boolean) => (step.config.obsSourceVisible = v)"
      />
    </template>

    <!-- 控制滤镜开关 -->
    <template v-else-if="step.actionType === ActionType.OBS_FILTER_ENABLED">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <FormField
          label="筛选场景（可选）"
          class="min-w-0"
        >
          <Select
            v-if="sceneOptions.length > 0"
            :model-value="step.config.obsSceneName || CURRENT_SCENE_SENTINEL"
            @update:model-value="
              (v) => (step.config.obsSceneName = v === CURRENT_SCENE_SENTINEL ? '' : String(v ?? ''))
            "
          >
            <SelectTrigger class="w-full">
              <SelectValue placeholder="按场景筛选" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem :value="CURRENT_SCENE_SENTINEL">当前场景</SelectItem>
              <SelectItem
                v-for="s in sceneOptions"
                :key="s"
                :value="s"
              >
                {{ s }}
              </SelectItem>
            </SelectContent>
          </Select>
          <Input
            v-else
            v-model="step.config.obsSceneName"
            placeholder="可选场景"
          />
        </FormField>

        <FormField
          label="OBS 源 / 场景名称"
          class="min-w-0"
        >
          <div class="space-y-1.5">
            <Select
              v-if="allCandidateSources.length > 0"
              :model-value="step.config.obsSourceName ?? ''"
              @update:model-value="
                (v) => {
                  step.config.obsSourceName = String(v ?? '')
                  step.config.obsFilterName = ''
                }
              "
            >
              <SelectTrigger class="w-full">
                <SelectValue placeholder="选择源" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="src in allCandidateSources"
                  :key="src"
                  :value="src"
                >
                  {{ src }}
                </SelectItem>
              </SelectContent>
            </Select>
            <Input
              v-model="step.config.obsSourceName"
              placeholder="输入源名称"
            />
          </div>
        </FormField>

        <FormField
          label="滤镜名称"
          class="min-w-0"
        >
          <div class="space-y-1.5">
            <Select
              v-if="filterOptions.length > 0"
              :model-value="step.config.obsFilterName ?? ''"
              @update:model-value="(v) => (step.config.obsFilterName = String(v ?? ''))"
            >
              <SelectTrigger class="w-full">
                <SelectValue placeholder="选择滤镜" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="f in filterOptions"
                  :key="f"
                  :value="f"
                >
                  {{ f }}
                </SelectItem>
              </SelectContent>
            </Select>
            <Input
              v-model="step.config.obsFilterName"
              placeholder="如：模糊 / 色彩校正"
            />
          </div>
        </FormField>
      </div>

      <SettingRow
        type="switch"
        variant="compact"
        title="启用滤镜"
        :model-value="step.config.obsFilterEnabled ?? true"
        @update:model-value="(v: boolean) => (step.config.obsFilterEnabled = v)"
      />
    </template>

    <!-- 静音/取消静音音频源 -->
    <template v-else-if="step.actionType === ActionType.OBS_SET_MUTE">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="OBS 音频源名称">
          <div class="space-y-1.5">
            <Select
              v-if="obs.obsInputs.length > 0"
              :model-value="step.config.obsInputName ?? ''"
              @update:model-value="(v) => (step.config.obsInputName = String(v ?? ''))"
            >
              <SelectTrigger class="w-full">
                <SelectValue placeholder="选择音频输入源" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="inp in obs.obsInputs"
                  :key="inp"
                  :value="inp"
                >
                  {{ inp }}
                </SelectItem>
              </SelectContent>
            </Select>
            <Input
              v-model="step.config.obsInputName"
              placeholder="例如：麦克风 / 桌面音频"
            />
          </div>
        </FormField>

        <FormField label="静音动作">
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-3"
            :model-value="step.config.obsMuteMode ?? 'toggle'"
            @update:model-value="(v) => v && (step.config.obsMuteMode = v as 'mute' | 'unmute' | 'toggle')"
          >
            <ToggleGroupItem value="mute">静音</ToggleGroupItem>
            <ToggleGroupItem value="unmute">取消静音</ToggleGroupItem>
            <ToggleGroupItem value="toggle">切换</ToggleGroupItem>
          </ToggleGroup>
        </FormField>
      </div>
    </template>

    <!-- 设置音频源音量 -->
    <template v-else-if="step.actionType === ActionType.OBS_SET_VOLUME">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="OBS 音频源名称">
          <div class="space-y-1.5">
            <Select
              v-if="obs.obsInputs.length > 0"
              :model-value="step.config.obsInputName ?? ''"
              @update:model-value="(v) => (step.config.obsInputName = String(v ?? ''))"
            >
              <SelectTrigger class="w-full">
                <SelectValue placeholder="选择音频输入源" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="inp in obs.obsInputs"
                  :key="inp"
                  :value="inp"
                >
                  {{ inp }}
                </SelectItem>
              </SelectContent>
            </Select>
            <Input
              v-model="step.config.obsInputName"
              placeholder="例如：背景音乐"
            />
          </div>
        </FormField>

        <FormField label="目标音量（0 ~ 100%）">
          <NumberField
            :model-value="step.config.obsVolumePercent ?? 80"
            :min="0"
            :max="100"
            :step="5"
            @update:model-value="step.config.obsVolumePercent = Number($event ?? 80)"
          />
        </FormField>
      </div>
    </template>

    <!-- 更新 OBS 文本源内容 -->
    <template v-else-if="step.actionType === ActionType.OBS_SET_TEXT">
      <FormField label="OBS 文本源名称">
        <div class="space-y-1.5">
          <Select
            v-if="sourceOptions.length > 0"
            :model-value="step.config.obsTextSourceName ?? ''"
            @update:model-value="(v) => (step.config.obsTextSourceName = String(v ?? ''))"
          >
            <SelectTrigger class="w-full">
              <SelectValue placeholder="选择文本源" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="src in sourceOptions"
                :key="src"
                :value="src"
              >
                {{ src }}
              </SelectItem>
            </SelectContent>
          </Select>
          <Input
            v-model="step.config.obsTextSourceName"
            placeholder="例如：感谢横幅 / 当前歌曲"
          />
        </div>
      </FormField>

      <FormField label="文本内容模板（支持变量）">
        <TemplateEditor
          :model-value="step.template ?? ''"
          :trigger-type="triggerType"
          placeholder="例如：感谢 {{user.name}} 送出 {{gift.name}}！"
          @update:model-value="step.template = $event"
        />
      </FormField>
    </template>

    <!-- 保存回放缓存 -->
    <template v-else-if="step.actionType === ActionType.OBS_SAVE_REPLAY">
      <Alert
        size="sm"
        variant="info"
      >
        <AlertDescription class="m-0">
          触发后立即保存 OBS 回放缓存，请确保 OBS 已开启「回放缓存」。
        </AlertDescription>
      </Alert>
    </template>
  </div>
</template>
