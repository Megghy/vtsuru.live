<script setup lang="ts">
import { useElementSize, useIntervalFn } from '@vueuse/core'
import { Copy, RotateCcw } from 'lucide-vue-next'
import { computed, defineAsyncComponent, onActivated, onDeactivated, ref, shallowRef } from 'vue'

import { useAccount } from '@/api/account'
import type { EventModel } from '@/api/client-types'
import { EventDataTypes } from '@/api/generated/model'
import DanmujiRulesEditor from '@/apps/manage/components/danmuji/DanmujiRulesEditor.vue'
import DanmujiStyleEditor from '@/apps/manage/components/danmuji/DanmujiStyleEditor.vue'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import StickyDraftSaveBar from '@/apps/open-live/components/shared/StickyDraftSaveBar.vue'
import DanmujiOBS from '@/apps/obs/pages/DanmujiOBS.vue'
import StudioBranchMenu from '@/domains/content-studio/components/StudioBranchMenu.vue'
import StudioHistoryDiffModal from '@/domains/content-studio/components/StudioHistoryDiffModal.vue'
import { useObsWidgetStudioRepo } from '@/domains/obs-widgets/useObsWidgetStudioRepo'

const MonacoEditorComponent = defineAsyncComponent(() => import('@/apps/manage/components/MonacoEditorComponent.vue'))
import { useUnsavedChangesGuard } from '@/shared/composables/useUnsavedChangesGuard'
import { CURRENT_HOST } from '@/shared/config'
import { normalizeDanmujiConfig, type DanmujiConfig } from '@/shared/danmujiConfig'
import { extractRemoteCssUrl } from '@/shared/danmujiStyle'
import ObsPreviewBackdropControl from '@/shared/obs/ObsPreviewBackdropControl.vue'
import ObsPreviewBackdropLayer from '@/shared/obs/ObsPreviewBackdropLayer.vue'
import ObsQuickPushButton from '@/shared/obs/ObsQuickPushButton.vue'
import { buildObsSourceUrl } from '@/shared/obs/obsUrl'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { usePersistedStorage } from '@/shared/storage/persist'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Switch } from '@/shared/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'
import { formatUserError, getUserErrorMessage, useMessage } from '@/shared/utils'
import { copyToClipboard } from '@/shared/utils'

const message = useMessage()
const accountInfo = useAccount()
const danmujiRepo = useObsWidgetStudioRepo<unknown>(() => 'danmuji')
const historyModalOpen = ref(false)
const legacyCss = usePersistedStorage('danmuji-css', '')
const config = usePersistedStorage('Danmuji.Config', normalizeDanmujiConfig(), {
  serializer: { read: (value) => normalizeDanmujiConfig(JSON.parse(value)), write: JSON.stringify },
  onReady: () => {
    if (accountInfo.value?.id) void loadConfig()
    else isLoading.value = false
  },
})
const serverSnapshot = ref(JSON.stringify(config.value))
const isSaving = ref(false)
const isLoading = ref(true)
const isDirty = computed(() => JSON.stringify(config.value) !== serverSnapshot.value)
useUnsavedChangesGuard(
  isDirty,
  '弹幕机配置有未保存的修改，离开后将会丢失，确定要离开吗？',
)
const activeTab = ref('style')
const preview = shallowRef<InstanceType<typeof DanmujiOBS>>()
const previewReady = ref(false)
const previewVisible = ref(true)
const previewBg = ref('checker')
const sourceWidth = ref(400)
const sourceHeight = ref(800)
const viewport = ref<HTMLElement>()
const { width: viewportWidth, height: viewportHeight } = useElementSize(viewport)
const fullCanvas = ref(false)
const scale = computed(() =>
  fullCanvas.value
    ? Math.min(1, viewportWidth.value / sourceWidth.value, viewportHeight.value / sourceHeight.value)
    : 1,
)
const stageStyle = computed(() =>
  fullCanvas.value
    ? {
        width: `${sourceWidth.value}px`,
        height: `${sourceHeight.value}px`,
        transform: `scale(${scale.value})`,
      }
    : { width: '100%', height: '100%', transform: 'none' },
)
const obsUrl = computed(() =>
  buildObsSourceUrl({
    path: 'obs/danmuji',
    host: CURRENT_HOST,
    credential: 'token',
    token: accountInfo.value?.id ? accountInfo.value.token : undefined,
  }),
)

const eventOptions = [
  { label: '弹幕', value: EventDataTypes.Message },
  { label: '礼物', value: EventDataTypes.Gift },
  { label: '醒目留言', value: EventDataTypes.SC },
  { label: '大航海', value: EventDataTypes.Guard },
]
const testName = ref('测试观众')
const testMessage = ref('晚上好！这是一条测试弹幕。')
const testGift = ref('小心心')
const testPrice = ref(30)
const testCount = ref(1)
const testGuard = ref('3')
const randomize = ref(false)
const interval = ref(1.5)
const autoEnabled = ref(false)
const samples = [
  '晚上好，今天也来报到啦！',
  '这一段太精彩了！',
  '这是一条较长的测试弹幕，用来查看换行、行间距和气泡宽度是否合适。',
]

async function sendTest(type = EventDataTypes.Message) {
  const event: Partial<EventModel> & { type: EventDataTypes } = {
    type,
    uid: Math.floor(Math.random() * 90000) + 10000,
    open_id: 'preview',
    uname: randomize.value ? `测试观众${Math.floor(Math.random() * 100)}` : testName.value,
    uface: 'https://i0.hdslb.com/bfs/face/member/noface.jpg',
    msg:
      type === EventDataTypes.Gift
        ? testGift.value
        : randomize.value
          ? samples[Math.floor(Math.random() * samples.length)]
          : testMessage.value,
    price: type === EventDataTypes.Gift ? testPrice.value * 1000 : testPrice.value,
    num: testCount.value,
    guard_level: type === EventDataTypes.Guard ? Number(testGuard.value) : 0,
    fans_medal_level: 21,
    fans_medal_name: '测试牌',
    time: Date.now() / 1000,
  }
  await preview.value!.pushTestEvent(event)
}

const { pause, resume } = useIntervalFn(
  () => {
    const types = [EventDataTypes.Message, EventDataTypes.Message, EventDataTypes.Gift, EventDataTypes.SC]
    void sendTest(types[Math.floor(Math.random() * types.length)])
  },
  computed(() => interval.value * 1000),
  { immediate: false },
)

function toggleAuto(enabled: boolean) {
  autoEnabled.value = enabled
  if (enabled) resume()
  else pause()
}

async function onPreviewReady() {
  previewReady.value = true
  await sendTest()
  await sendTest(EventDataTypes.Gift)
  await sendTest(EventDataTypes.SC)
  await sendTest(EventDataTypes.Guard)
  if (autoEnabled.value) resume()
}

function resetCss() {
  config.value.style.customCss = ''
}

const remoteCssDraft = ref('')
function applyRemoteCssUrl() {
  const raw = remoteCssDraft.value.trim()
  if (!raw) {
    config.value.style.remoteCssUrl = ''
    message.success('已清除外部样式链接')
    return
  }
  const url = extractRemoteCssUrl(raw)
  if (!url) {
    message.error('请输入有效的 http(s) CSS 链接或 @import url(...) 代码')
    return
  }
  config.value.style.remoteCssUrl = url
  remoteCssDraft.value = url
  message.success('已载入外部弹幕样式，请保存设置以同步到 OBS')
}

function insertModeTemplate() {
  const mode = config.value.style.renderMode
  if (mode === 'laplace') {
    config.value.style.customCss = `@layer custom-css {
  .event {
    border-radius: 10px;
    padding: 6px 10px;
  }
  .event[data-type="chat"] .event-username {
    font-weight: 700;
  }
}`
  } else if (mode === 'semantic') {
    config.value.style.customCss = `.vtsuru-danmuji-root .vd-item {
  border-radius: 10px;
}
.vtsuru-danmuji-root .vd-author {
  letter-spacing: 0.02em;
}`
  } else {
    config.value.style.customCss = `yt-live-chat-text-message-renderer #author-name {
  font-weight: 700;
}`
  }
}

async function copy(value: string, label: string) {
  await copyToClipboard(value, `${label}已复制`)
}

function applyRepoEntry(entry: { config?: unknown; customCss?: string } | null | undefined) {
  const normalized = normalizeDanmujiConfig(entry?.config)
  normalized.style.customCss = entry?.customCss ?? normalized.style.customCss ?? ''
  config.value = normalized
  serverSnapshot.value = JSON.stringify(config.value)
}

async function loadConfig(refName?: string) {
  isLoading.value = true
  try {
    const entry = await danmujiRepo.load(refName)
    if (entry) applyRepoEntry(entry)
  } catch (error) {
    message.error(getUserErrorMessage(error, '读取云端配置失败'))
  } finally {
    isLoading.value = false
  }
}

async function handleSwitchBranch(refName: string) {
  const entry = await danmujiRepo.switchBranch(refName)
  if (entry) applyRepoEntry(entry)
}

async function handleCreateBranch(name: string, commitId?: string) {
  const entry = await danmujiRepo.createBranch(name, commitId ? { commitId } : undefined)
  if (entry) applyRepoEntry(entry)
}

async function handleDeleteBranch(name: string) {
  const entry = await danmujiRepo.deleteBranch(name)
  if (entry) applyRepoEntry(entry)
}

async function handleRestoreCommit(commitId: string) {
  const entry = await danmujiRepo.restoreCommit(commitId)
  if (entry) applyRepoEntry(entry)
}

function resetDraft() {
  config.value = JSON.parse(serverSnapshot.value)
}

const renderModeLabel = computed(() => {
  switch (config.value.style.renderMode) {
    case 'laplace':
      return 'LAPLACE 兼容'
    case 'semantic':
      return '现代语义化'
    default:
      return 'YouTube 兼容'
  }
})

async function saveConfig() {
  const snapshot = JSON.stringify(config.value)
  if (new TextEncoder().encode(snapshot).byteLength > 512 * 1024) {
    message.error('配置体积超过 512 KB 上限，请精简自定义 CSS 或规则后重试')
    return
  }
  isSaving.value = true
  try {
    const parsed = JSON.parse(snapshot) as DanmujiConfig
    const customCss = parsed.style.customCss?.trim() || ''
    const configWithoutCss: DanmujiConfig = {
      ...parsed,
      style: { ...parsed.style, customCss: '' },
    }
    const ok = await danmujiRepo.saveModule(
      {
        config: configWithoutCss,
        customCss: customCss || undefined,
      },
      { publish: true, message: '更新弹幕机样式与规则' },
    )
    if (ok) {
      serverSnapshot.value = snapshot
      message.success('样式与规则已保存，OBS 将自动更新')
    }
  } catch (error) {
    message.error(formatUserError('保存失败', error))
  } finally {
    isSaving.value = false
  }
}

onDeactivated(() => {
  pause()
  previewReady.value = false
  previewVisible.value = false
})
onActivated(() => {
  previewVisible.value = true
})
</script>

<template>
  <div class="space-y-4 w-full">
    <ManagePageHeader
      title="弹幕机"
      subtitle="预览与 OBS 使用同一套渲染"
    >
      <template #action>
        <div class="flex items-center gap-2 flex-wrap">
          <StudioBranchMenu
            :active-ref="danmujiRepo.activeRef.value"
            :active-commit-id="danmujiRepo.activeCommitId.value"
            :published-commit-id="danmujiRepo.publishedCommitId.value"
            :refs="danmujiRepo.refs.value"
            :is-dirty="isDirty"
            :disabled="isLoading || isSaving"
            @switch="handleSwitchBranch"
            @create="(name) => handleCreateBranch(name)"
            @delete="handleDeleteBranch"
            @preview="(refName) => danmujiRepo.openPreview({ refName })"
            @open-history="historyModalOpen = true"
          />
          <ObsQuickPushButton
            :url="obsUrl"
            default-source-name="VTsuru - 弹幕机"
            :width="sourceWidth"
            :height="sourceHeight"
            :fit-canvas="false"
          />
          <Button
            variant="outline"
            :disabled="!obsUrl"
            @click="copy(obsUrl, 'OBS 链接')"
          >
            <Copy class="size-3.5" />
            复制 OBS 链接
          </Button>
        </div>
      </template>
    </ManagePageHeader>
    <StudioHistoryDiffModal
      v-model:show="historyModalOpen"
      repo-type="obs_widgets"
      repo-key="default"
      :active-ref="danmujiRepo.activeRef.value"
      :published-commit-id="danmujiRepo.publishedCommitId.value"
      :is-dirty="isDirty"
      title="OBS 组件版本历史"
      @restore="handleRestoreCommit"
      @publish="(commitId) => danmujiRepo.publishCommit(commitId)"
      @checkout="({ name, commitId }) => handleCreateBranch(name, commitId)"
      @preview="(commitId) => danmujiRepo.openPreview({ commitId })"
    />
    <StickyDraftSaveBar
      v-if="accountInfo?.id && !isLoading"
      :is-dirty="isDirty"
      :is-saving="isSaving"
      clean-hint="保存设置后，样式与规则将同步到 OBS。"
      @save="saveConfig"
      @reset="resetDraft"
    />

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <!-- 左侧：设置面板 (7 列) -->
      <Card v-reveal="'section'" class="lg:col-span-7 min-w-0">
        <CardContent class="p-4 space-y-4">
          <MotionContentSwap
            :swap-key="isLoading ? 'loading' : 'ready'"
            variant="fade"
          >
            <PageSkeleton
              v-if="isLoading"
              variant="detail"
              :count="2"
            />

            <Tabs
              v-else
              v-model="activeTab"
              class="w-full"
            >
            <TabsList
              size="xs"
              class="grid w-full grid-cols-3 p-0.5 bg-muted mb-3"
            >
              <TabsTrigger value="style"> 外观与排版 </TabsTrigger>
              <TabsTrigger value="rules"> 消息与过滤 </TabsTrigger>
              <TabsTrigger value="advanced"> 自定义 CSS </TabsTrigger>
            </TabsList>

            <TabsContent
              value="style"
              class="space-y-4"
            >
              <DanmujiStyleEditor v-model="config.style" />
            </TabsContent>

            <TabsContent value="rules">
              <DanmujiRulesEditor
                v-model="config"
                @reset="config = { ...normalizeDanmujiConfig(), style: config.style }"
              />
            </TabsContent>

            <TabsContent value="advanced" class="space-y-4">
              <Alert
                v-if="legacyCss"
                class="border-border bg-muted/40"
              >
                <div class="flex-between text-xs">
                  <span>本地浏览器存有自定义 CSS，可导入到云端。</span>
                  <AlertDialog>
                    <AlertDialogTrigger as-child>
                      <Button
                        size="xs"
                        variant="outline"
                      >
                        导入本地 CSS
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent class="sm:max-w-md">
                      <AlertDialogHeader>
                        <AlertDialogTitle>导入本地 CSS？</AlertDialogTitle>
                        <AlertDialogDescription class="text-xs">
                          用本地 CSS 替换当前自定义覆盖？
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>取消</AlertDialogCancel>
                        <AlertDialogAction @click="config.style.customCss = legacyCss"> 确认导入 </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </Alert>

              <!-- 外部 BLC / 弹幕样式 CSS 链接快捷载入 -->
              <div class="rounded-lg border border-border bg-muted/25 p-3 space-y-2">
                <FormField
                  label="外部 BLC / 弹幕样式 CSS 链接"
                  description="支持直接粘贴 https://...css 链接或第三方弹幕样式站提供的 @import url(...) 代码，自动解析加载。"
                >
                  <div class="flex items-center gap-2">
                    <Input
                      :model-value="remoteCssDraft || config.style.remoteCssUrl"
                      placeholder="https://example.com/style.css 或 @import url(...);"
                      @update:model-value="(v) => (remoteCssDraft = String(v ?? ''))"
                    />
                    <Button variant="secondary" @click="applyRemoteCssUrl">
                      应用链接
                    </Button>
                    <Button
                      v-if="config.style.remoteCssUrl"
                      variant="ghost"
                      @click="
                        () => {
                          remoteCssDraft = ''
                          config.style.remoteCssUrl = ''
                        }
                      "
                    >
                      清除
                    </Button>
                  </div>
                </FormField>
              </div>

              <!-- 自定义覆盖 CSS 编辑器 -->
              <div class="space-y-2 pt-2">
                <div class="flex-between">
                  <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                    >自定义覆盖 CSS</span
                  >
                  <div class="flex items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="outline"
                      @click="insertModeTemplate"
                    >
                      插入当前引擎示例
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger as-child>
                        <Button
                          size="xs"
                          variant="ghost"
                          class="text-muted-foreground hover:text-destructive"
                        >
                          <RotateCcw class="size-3.5" />
                          重置
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent class="sm:max-w-md">
                        <AlertDialogHeader>
                          <AlertDialogTitle>重置自定义 CSS？</AlertDialogTitle>
                          <AlertDialogDescription class="text-xs">
                            确定清空自定义覆盖 CSS，恢复预设与参数的效果吗？
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction
                            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            @click="resetCss"
                          >
                            确认重置
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>

                    <Button
                      size="xs"
                      variant="outline"
                      @click="copy(config.style.customCss, 'CSS')"
                    >
                      <Copy class="size-3.5" />
                      复制 CSS
                    </Button>
                  </div>
                </div>

                <div class="rounded-md border border-border overflow-hidden">
                  <MonacoEditorComponent
                    v-model:value="config.style.customCss"
                    language="css"
                    :height="360"
                    :options="{
                      minimap: { enabled: false },
                      fontSize: 13,
                      wordWrap: 'on',
                      scrollBeyondLastLine: false,
                      tabSize: 2,
                    }"
                  />
                </div>
                <p class="text-[11px] text-muted-foreground leading-relaxed">
                  修改实时应用到预览，点击「保存设置」后热更新至 OBS。当前为 {{ renderModeLabel }} 模式。
                </p>
              </div>
            </TabsContent>

          </Tabs>
          </MotionContentSwap>

          <!-- OBS 添加说明折叠提示 -->
          <div class="pt-3 border-t border-border space-y-2">
            <span class="text-xs font-semibold text-foreground">添加到 OBS 步骤指引</span>
            <ol class="list-decimal list-inside text-xs text-muted-foreground space-y-1 leading-relaxed">
              <li>复制上方 OBS 链接，添加到 OBS 的「浏览器」来源。</li>
              <li>将 OBS 来源宽高设为 {{ sourceWidth }} × {{ sourceHeight }}；勾选右侧「完整画布」可核对实际比例。</li>
              <li>点击「保存设置」，样式与规则将自动同步到 OBS。</li>
            </ol>
          </div>
        </CardContent>
      </Card>

      <!-- 右侧：实时预览面板 (5 列) -->
      <Card v-reveal="'fade'" class="lg:col-span-5 min-w-0 lg:sticky lg:top-4">
        <CardContent class="p-4 space-y-3.5">
          <div class="flex-between gap-2 flex-wrap">
            <span class="text-xs font-semibold text-foreground"
              >实时预览 <span class="text-muted-foreground font-normal ml-1">示例消息</span></span
            >
            <div class="flex items-center gap-1.5 flex-wrap">
              <ObsPreviewBackdropControl />
              <div class="flex items-center gap-1 bg-muted p-0.5 rounded-md">
                <Button
                  v-for="bg in [
                    { key: 'checker', label: '网格' },
                    { key: 'dark', label: '深色' },
                    { key: 'light', label: '浅色' },
                    { key: 'game', label: '游戏' },
                  ]"
                  :key="bg.key"
                  size="xs"
                  :variant="previewBg === bg.key ? 'default' : 'ghost'"
                  @click="previewBg = bg.key"
                >
                  {{ bg.label }}
                </Button>
              </div>
            </div>
          </div>

          <!-- 画布尺寸设置条 -->
          <div class="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
            <div class="flex items-center gap-1">
              <span>宽</span>
              <NumberField
                size="xs"
                v-model="sourceWidth"
                min="200"
                max="3840"
                class="w-16 font-mono"
                :show-buttons="false"
              />
            </div>
            <span>×</span>
            <div class="flex items-center gap-1">
              <span>高</span>
              <NumberField
                size="xs"
                v-model="sourceHeight"
                min="200"
                max="2160"
                class="w-16 font-mono"
                :show-buttons="false"
              />
            </div>
            <label class="flex items-center gap-1.5 cursor-pointer ml-auto select-none text-foreground font-medium">
              <Checkbox v-model="fullCanvas" />
              <span>完整画布</span>
            </label>
          </div>

          <!-- 舞台视口 -->
          <div
            class="h-[420px] p-3 rounded-lg border border-border overflow-hidden relative"
            :class="{
              'bg-[#111318]': previewBg === 'dark',
              'bg-[#eef0f4]': previewBg === 'light',
              'bg-[#171e2c]': previewBg === 'game',
              'bg-[#202328] bg-[conic-gradient(#2c3036_25%,transparent_0_50%,#2c3036_0_75%,transparent_0)] bg-[size:20px_20px]':
                previewBg === 'checker',
            }"
          >
            <ObsPreviewBackdropLayer />
            <div
              ref="viewport"
              class="relative z-10 w-full h-full flex-center"
            >
              <div
                class="relative shrink-0 outline-1 outline-dashed outline-slate-500/40"
                :style="
                  fullCanvas
                    ? { width: `${sourceWidth * scale}px`, height: `${sourceHeight * scale}px` }
                    : { width: '100%', height: '100%' }
                "
              >
                <div
                  class="absolute inset-0 origin-top-left overflow-hidden"
                  :style="stageStyle"
                >
                  <DanmujiOBS
                    v-if="previewVisible"
                    ref="preview"
                    preview
                    :config="config"
                    @ready="onPreviewReady"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- 发送测试按钮条 -->
          <div class="flex-between gap-2 pt-1 border-t border-border flex-wrap">
            <div class="flex items-center gap-1.5">
              <span class="text-xs text-muted-foreground">测试:</span>
              <Button
                v-for="event in eventOptions"
                :key="event.value"
                size="xs"
                variant="outline"
                :disabled="!previewReady"
                @click="sendTest(event.value)"
              >
                {{ event.label }}
              </Button>
            </div>
            <Button
              size="xs"
              variant="ghost"
              class="text-muted-foreground"
              :disabled="!previewReady"
              @click="preview?.clearMessages()"
            >
              清空
            </Button>
          </div>

          <!-- 自动发送与频率 -->
          <div class="flex-between gap-3 text-xs flex-wrap">
            <div class="flex items-center gap-2">
              <Switch
                :model-value="autoEnabled"
                :disabled="!previewReady"
                @update:model-value="(val) => toggleAuto(Boolean(val))"
              />
              <span class="text-muted-foreground select-none">自动轮播</span>
              <div class="flex items-center gap-1">
                <NumberField
                  size="xs"
                  v-model="interval"
                  step="0.2"
                  min="0.3"
                  max="5"
                  class="w-16 font-mono"
                  :show-buttons="false"
                />
                <span class="text-muted-foreground">秒</span>
              </div>
            </div>

            <label class="flex items-center gap-1.5 cursor-pointer select-none">
              <Checkbox v-model="randomize" />
              <span class="text-muted-foreground">随机内容</span>
            </label>
          </div>

          <!-- 测试消息详情字段 -->
          <div class="pt-2 border-t border-border space-y-2">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">测试消息参数</span>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <FormField
                label="用户名"
                class="min-w-0"
              >
                <Input
                  size="xs"
                  v-model="testName"
                />
              </FormField>
              <FormField
                label="礼物名称"
                class="min-w-0"
              >
                <Input
                  v-model="testGift"
                  size="xs"
                />
              </FormField>
              <FormField
                label="金额 (元)"
                class="min-w-0"
              >
                <NumberField
                  size="xs"
                  v-model="testPrice"
                  min="0"
                  class="font-mono"
                  :show-buttons="false"
                />
              </FormField>
              <FormField
                label="大航海等级"
                class="min-w-0"
              >
                <Select v-model="testGuard">
                  <SelectTrigger size="xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="3"> 舰长 </SelectItem>
                    <SelectItem value="2"> 提督 </SelectItem>
                    <SelectItem value="1"> 总督 </SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField
                label="弹幕内容"
                class="col-span-2 min-w-0"
              >
                <Textarea
                  v-model="testMessage"
                  :rows="2"
                />
              </FormField>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
