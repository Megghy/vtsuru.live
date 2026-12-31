<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import { Download, Eye, EyeOff, FolderOpen, Moon, Plus, Sun, Trash2, Upload } from 'lucide-vue-next'
import { computed, inject, ref, watch } from 'vue'

import { FileKind, type APIFileModel } from '@/api/generated/model'
import {
  CUSTOM_HTML_MAX_ASSETS,
  GLOBAL_CUSTOM_CSS_MAX_BYTES,
  normalizeCustomAssets,
  PAGE_CUSTOM_CSS_MAX_BYTES,
  utf8ByteLength,
  type CustomHtmlAsset,
} from '@/domains/user-page/block/customHtmlContract'
import { buildCssAssetVars, collectCustomHtmlAssetKeys, inspectCustomCss } from '@/domains/user-page/block/customHtmlRuntime'
import { useLayeredThemeVars } from '@/domains/user-page/runtime/customCss'
import { useFilePicker } from '@/shared/composables/useFilePicker'
import { FileStore, uploadFiles } from '@/shared/services/fileUpload'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Tag } from '@/shared/ui/tag'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { getUserErrorMessage, isDarkMode, useDialog } from '@/shared/utils'

import { UserPageEditorKey } from '../../constants'
import { deepCloneJson } from '../../editorHelpers'
import { usePreviewThemeContext, useScopedCustomCssPreview } from '../../previewThemeContext'
import { useBuilderResources } from '../../useBuilderResources'
import { validateUserPageImageFiles } from '../../userPageImageUpload'
import CustomHtmlCodeEditor from '../custom-html/CustomHtmlCodeEditor.vue'

const show = defineModel<boolean>('show', { required: true })
const editor = inject(UserPageEditorKey)
if (!editor) throw new Error('UserPageEditor context is missing')

const dialog = useDialog()
const scopeTab = ref<'global' | 'page'>('global')
const globalDraft = ref('')
const pageDraft = ref('')
const assetsDraft = ref<CustomHtmlAsset[]>([])
const initialSnapshot = ref('')
const codeEditor = ref<InstanceType<typeof CustomHtmlCodeEditor> | null>(null)
const showPreview = ref(true)
const showAssets = ref(false)
const previewDark = ref(isDarkMode.value)
const uploading = ref(false)
const sampleText = ref('示例输入')
const resourceSources = ref<string[]>([FileStore.Configs])
let editorSessionId = 0

const resources = useBuilderResources({
  fileRefs: editor.fileRefs,
  notifyError: editor.message.error,
  notifySuccess: editor.message.success,
  kind: FileKind.Image,
  stores: resourceSources,
})

const imageResources = computed(() => resources.resources.value.filter((resource) => !resource.missing))
const activeDraft = computed({
  get: () => (scopeTab.value === 'global' ? globalDraft.value : pageDraft.value),
  set: (value: string) => {
    if (scopeTab.value === 'global') globalDraft.value = value
    else pageDraft.value = value
  },
})

const activeMaxBytes = computed(() =>
  scopeTab.value === 'global' ? GLOBAL_CUSTOM_CSS_MAX_BYTES : PAGE_CUSTOM_CSS_MAX_BYTES,
)
const activeBytes = computed(() => utf8ByteLength(activeDraft.value))

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

const globalIssues = computed(() => {
  const result = inspectCustomCss(globalDraft.value, assetsDraft.value)
  const next = [...result.issues]
  if (utf8ByteLength(globalDraft.value) > GLOBAL_CUSTOM_CSS_MAX_BYTES) {
    next.push({
      field: 'css',
      message: `全局 CSS 不能超过 ${GLOBAL_CUSTOM_CSS_MAX_BYTES / 1024} KB`,
      line: 1,
      column: 1,
    })
  }
  return next
})

const pageIssues = computed(() => {
  const result = inspectCustomCss(pageDraft.value, assetsDraft.value)
  const next = [...result.issues]
  if (utf8ByteLength(pageDraft.value) > PAGE_CUSTOM_CSS_MAX_BYTES) {
    next.push({
      field: 'css',
      message: `页面 CSS 不能超过 ${PAGE_CUSTOM_CSS_MAX_BYTES / 1024} KB`,
      line: 1,
      column: 1,
    })
  }
  return next
})

const activeIssues = computed(() => (scopeTab.value === 'global' ? globalIssues.value : pageIssues.value))
const totalIssueCount = computed(() => globalIssues.value.length + pageIssues.value.length)
const currentSnapshot = computed(() =>
  JSON.stringify({ global: globalDraft.value, page: pageDraft.value, assets: assetsDraft.value }),
)
const isDirty = computed(() => currentSnapshot.value !== initialSnapshot.value)
const monacoTheme = computed(() => (isDarkMode.value ? ('vs-dark' as const) : ('vs' as const)))

const previewThemeContext = usePreviewThemeContext({
  settings: () => editor.settings?.value,
  currentPage: () => editor.currentPage?.value,
  currentProject: () => editor.currentProject?.value,
  darkOverride: () => previewDark.value,
  respectPageThemeMode: false,
})

const previewStageStyle = computed<Record<string, string | undefined>>(() => ({
  ...buildCssAssetVars(assetsDraft.value),
  backgroundColor: previewThemeContext.canvasColor.value,
  color: 'var(--foreground)',
  colorScheme: previewDark.value ? 'dark' : 'light',
}))

useLayeredThemeVars(
  '.global-css-preview-scope',
  () => {
    if (!show.value || !showPreview.value) return {}
    return {
      ...previewThemeContext.bgVars.value,
      ...previewThemeContext.uiVars.value,
    }
  },
  'vtsuruCssModalThemeDefaults',
)

const cssFileInputRef = ref<HTMLInputElement | null>(null)

function exportCurrentCssFile() {
  const filename = scopeTab.value === 'global' ? 'global.css' : `${editor.currentKey.value}.css`
  const blob = new Blob([activeDraft.value], { type: 'text/css;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

async function handleImportCssFile(event: Event) {
  const input = event.target as HTMLInputElement | null
  const file = input?.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    if (utf8ByteLength(text) > activeMaxBytes.value) {
      editor.message.error(`导入的 CSS 文件超过上限（${activeMaxBytes.value / 1024} KB）`)
      return
    }
    activeDraft.value = text
    editor.message.success(`已导入 ${file.name}`)
  } catch (error) {
    editor.message.error(getUserErrorMessage(error, '读取 CSS 文件失败'))
  } finally {
    if (input) input.value = ''
  }
}

useScopedCustomCssPreview(
  '.global-css-preview-scope',
  () => {
    if (!show.value || !showPreview.value) return []
    return [
      { label: 'global', css: globalIssues.value.length ? '' : globalDraft.value },
      { label: 'page', css: pageIssues.value.length ? '' : pageDraft.value },
    ]
  },
  assetsDraft,
)

function ensureAssetBound(file: APIFileModel): string | null {
  const key = `file-${file.id}`
  if (!assetsDraft.value.some((item) => item.key === key)) {
    if (assetsDraft.value.length >= CUSTOM_HTML_MAX_ASSETS) {
      editor.message.warning(`最多绑定 ${CUSTOM_HTML_MAX_ASSETS} 个 CSS 素材`)
      return null
    }
    assetsDraft.value = [...assetsDraft.value, { key, file: deepCloneJson(file) }]
  }
  return key
}

function insertAssetVar(file: APIFileModel) {
  const key = ensureAssetBound(file)
  if (!key) return
  codeEditor.value?.insertText(`var(--vtsuru-asset-${key})`)
}

const otherPagesUsedAssetKeys = computed(() => {
  const keys = new Set<string>()
  const currentKey = editor.currentKey.value
  if (currentKey !== 'home' && typeof editor.settings.value.home?.customCss === 'string') {
    for (const key of collectCustomHtmlAssetKeys(editor.settings.value.home.customCss)) keys.add(key)
  }
  for (const [slug, page] of Object.entries(editor.settings.value.pages ?? {})) {
    if (slug === currentKey || typeof page?.customCss !== 'string') continue
    for (const key of collectCustomHtmlAssetKeys(page.customCss)) keys.add(key)
  }
  return keys
})

function removeAsset(key: string) {
  if (otherPagesUsedAssetKeys.value.has(key)) {
    editor.message.warning(`素材 ${key} 正被其他页面的自定义 CSS 引用，请先移除引用后再删除`)
    return
  }
  assetsDraft.value = assetsDraft.value.filter((item) => item.key !== key)
}

function syncReferencedAssets() {
  const usedKeys = new Set([
    ...collectCustomHtmlAssetKeys(globalDraft.value),
    ...collectCustomHtmlAssetKeys(pageDraft.value),
  ])
  for (const key of usedKeys) {
    if (assetsDraft.value.some((item) => item.key === key)) continue
    const match = key.match(/^file-(\d+)$/)
    if (!match) continue
    const file = imageResources.value.find((item) => item.id === Number(match[1]))
    if (file) ensureAssetBound(file)
  }
}

watchDebounced([globalDraft, pageDraft, imageResources], syncReferencedAssets, { debounce: 200 })

const { open: openImagePicker } = useFilePicker({
  accept: 'image/*',
  multiple: false,
  onSelect: async (files) => {
    const file = files[0]
    if (!file) return
    const checkError = validateUserPageImageFiles([file], false)
    if (checkError) {
      editor.message.error(checkError)
      return
    }
    const uploadSessionId = editorSessionId
    const uploadScope = scopeTab.value
    uploading.value = true
    try {
      const uploaded = await uploadFiles(file, FileStore.Configs)
      if (!uploaded.length) throw new Error('上传失败')
      resources.addResources(uploaded)
      if (!show.value || uploadSessionId !== editorSessionId) return
      const key = ensureAssetBound(uploaded[0])
      if (!key) return
      if (scopeTab.value === uploadScope) {
        codeEditor.value?.insertText(`var(--vtsuru-asset-${key})`)
        editor.message.success('素材已上传并插入')
      } else {
        editor.message.success('素材已上传并绑定')
      }
    } catch (error) {
      editor.message.error(getUserErrorMessage(error, '上传素材失败'))
    } finally {
      uploading.value = false
    }
  },
})

function resetDraft() {
  editorSessionId += 1
  scopeTab.value = 'global'
  globalDraft.value = typeof editor.settings.value.customCss === 'string' ? editor.settings.value.customCss : ''
  pageDraft.value = typeof editor.currentPage.value.customCss === 'string' ? editor.currentPage.value.customCss : ''
  assetsDraft.value = deepCloneJson(normalizeCustomAssets(editor.settings.value.customCssAssets))
  initialSnapshot.value = JSON.stringify({
    global: globalDraft.value,
    page: pageDraft.value,
    assets: assetsDraft.value,
  })
}

function collectAllSiteCssAssetKeys(nextGlobal: string, nextCurrentPage: string) {
  return new Set([
    ...collectCustomHtmlAssetKeys(nextGlobal),
    ...collectCustomHtmlAssetKeys(nextCurrentPage),
    ...otherPagesUsedAssetKeys.value,
  ])
}

function applyChanges() {
  if (totalIssueCount.value) return
  const nextGlobal = globalDraft.value.trim()
  const nextPage = pageDraft.value.trim()
  const usedKeys = collectAllSiteCssAssetKeys(nextGlobal, nextPage)
  const missingKeys = [...usedKeys].filter((key) => !assetsDraft.value.some((item) => item.key === key))
  if (missingKeys.length) {
    editor.message.error(`以下素材仍被页面 CSS 引用，请先恢复或移除引用：${missingKeys.join(', ')}`)
    return
  }
  const keptAssets = assetsDraft.value.filter((item) => usedKeys.has(item.key))
  editor.batchHistory(() => {
    if (nextGlobal) editor.settings.value.customCss = nextGlobal
    else delete editor.settings.value.customCss

    if (keptAssets.length) editor.settings.value.customCssAssets = deepCloneJson(keptAssets)
    else delete editor.settings.value.customCssAssets

    if (nextPage) editor.currentPage.value.customCss = nextPage
    else delete editor.currentPage.value.customCss
  })
  initialSnapshot.value = currentSnapshot.value
  show.value = false
  editor.message.success('自定义 CSS 已应用')
}

function closeEditor() {
  if (!isDirty.value) {
    show.value = false
    return
  }
  dialog.warning({
    title: '放弃未应用修改',
    content: '自定义 CSS 中的修改尚未应用。',
    positiveText: '放弃修改',
    negativeText: '继续编辑',
    onPositiveClick: () => {
      show.value = false
    },
  })
}

watch(
  show,
  (visible) => {
    if (visible) {
      resetDraft()
      void resources.loadResources()
    }
  },
  { immediate: true },
)
</script>

<template>
  <Dialog
    :open="show"
    @update:open="
      (val) => {
        if (!val) closeEditor()
        else show = true
      }
    "
  >
    <DialogContent class="max-w-[min(1360px,96vw)] h-[min(820px,92dvh)] p-0 flex flex-col gap-0 overflow-hidden">
      <DialogHeader class="p-4 border-b flex flex-row items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-3 min-w-0">
          <DialogTitle class="text-base shrink-0">自定义 CSS</DialogTitle>
          <ToggleGroup
            type="single"
            size="xs"
            :model-value="scopeTab"
            aria-label="样式作用域"
            @update:model-value="(val) => { if (val === 'global' || val === 'page') scopeTab = val }"
          >
            <ToggleGroupItem value="global">全站样式</ToggleGroupItem>
            <ToggleGroupItem value="page">当前页 · {{ editor.currentLabel.value }}</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <DialogDescription class="sr-only">编辑作用于主播整站或当前页面的自定义 CSS，支持绑定图床素材并实时预览。</DialogDescription>
        <div class="flex items-center gap-2 pr-6">
          <input
            ref="cssFileInputRef"
            type="file"
            accept=".css,text/css"
            class="hidden"
            @change="handleImportCssFile"
          />
          <Button
            size="xs"
            variant="outline"
            @click="cssFileInputRef?.click()"
          >
            <Upload class="size-3.5" />
            导入 CSS
          </Button>
          <Button
            size="xs"
            variant="outline"
            @click="exportCurrentCssFile"
          >
            <Download class="size-3.5" />
            导出 CSS
          </Button>
          <Button
            size="xs"
            :variant="showAssets ? 'secondary' : 'outline'"
            @click="showAssets = !showAssets"
          >
            <FolderOpen class="size-3.5" />
            素材 ({{ assetsDraft.length }})
          </Button>
          <Button
            size="xs"
            variant="outline"
            @click="showPreview = !showPreview"
          >
            <EyeOff
              v-if="showPreview"
              class="size-3.5"
            />
            <Eye
              v-else
              class="size-3.5"
            />
            {{ showPreview ? '收起预览' : '实时预览' }}
          </Button>
          <Tag
            v-if="totalIssueCount"
            variant="destructive"
            size="small"
          >
            {{ totalIssueCount }} 个问题
          </Tag>
          <Button
            variant="outline"
            @click="closeEditor"
          >
            取消
          </Button>
          <Button
            :disabled="!!totalIssueCount"
            @click="applyChanges"
          >
            应用
          </Button>
        </div>
      </DialogHeader>

      <div
        class="editor-layout flex-1 min-h-0 grid grid-cols-1"
        :class="
          showAssets && showPreview
            ? 'lg:grid-cols-[240px_minmax(0,1.2fr)_minmax(320px,0.9fr)]'
            : showAssets
              ? 'lg:grid-cols-[240px_minmax(0,1fr)]'
              : showPreview
                ? 'lg:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.9fr)]'
                : ''
        "
      >
        <aside
          v-if="showAssets"
          class="flex min-h-0 flex-col border-b lg:border-b-0 lg:border-r bg-muted/10"
        >
          <div class="flex items-center justify-between px-3 py-2 border-b bg-card shrink-0">
            <span class="text-xs font-semibold text-foreground">图床素材</span>
            <Button
              size="xs"
              variant="outline"
              :loading="uploading"
              @click="openImagePicker"
            >
              <Upload class="size-3.5" />
              上传
            </Button>
          </div>
          <div class="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-3">
            <div
              v-if="assetsDraft.length"
              class="space-y-1.5"
            >
              <div class="text-[11px] font-medium text-muted-foreground">已绑定变量</div>
              <div
                v-for="asset in assetsDraft"
                :key="asset.key"
                class="flex items-center gap-2 rounded border border-border bg-card p-1.5"
              >
                <img
                  :src="asset.file.path"
                  :alt="asset.key"
                  class="size-7 rounded object-cover shrink-0 bg-muted"
                />
                <button
                  type="button"
                  class="min-w-0 flex-1 text-left font-mono text-[11px] truncate text-foreground hover:text-primary"
                  @click="codeEditor?.insertText(`var(--vtsuru-asset-${asset.key})`)"
                >
                  --vtsuru-asset-{{ asset.key }}
                </button>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  :disabled="otherPagesUsedAssetKeys.has(asset.key)"
                  :aria-label="otherPagesUsedAssetKeys.has(asset.key) ? '其他页面正在引用该素材' : '移除绑定素材'"
                  @click="removeAsset(asset.key)"
                >
                  <Trash2 class="size-3" />
                </Button>
              </div>
            </div>

            <div class="space-y-1.5">
              <div class="text-[11px] font-medium text-muted-foreground">素材库</div>
              <div
                v-for="file in imageResources"
                :key="file.id"
                class="flex items-center gap-2 rounded border border-border/60 bg-card/70 p-1.5"
              >
                <img
                  :src="file.path"
                  :alt="file.name"
                  class="size-7 rounded object-cover shrink-0 bg-muted"
                />
                <span class="min-w-0 flex-1 truncate text-xs text-foreground">{{ file.name }}</span>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="插入素材变量"
                  @click="insertAssetVar(file)"
                >
                  <Plus class="size-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </aside>

        <div class="editor-shell flex-1 min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r">
          <div class="flex justify-between items-center px-3.5 py-2 border-b text-xs text-muted-foreground shrink-0">
            <span class="truncate">
              {{ scopeTab === 'global' ? '整站生效（顶栏、侧栏及全部子页）' : `仅作用于「${editor.currentLabel.value}」` }}
            </span>
            <span class="tabular-nums shrink-0">{{ formatBytes(activeBytes) }} / {{ activeMaxBytes / 1024 }} KB</span>
          </div>
          <div class="flex-1 min-h-0">
            <CustomHtmlCodeEditor
              ref="codeEditor"
              :source="activeDraft"
              language="css"
              :theme="monacoTheme"
              :assets="assetsDraft"
              :resources="imageResources"
              :issues="activeIssues"
              @update:source="activeDraft = $event"
            />
          </div>
        </div>

        <aside
          v-if="showPreview"
          class="flex min-h-0 flex-col bg-muted/10"
        >
          <div class="flex items-center justify-between px-3 py-2 border-b bg-card shrink-0">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-xs font-semibold text-foreground">整站结构预览</span>
              <Badge
                v-if="totalIssueCount"
                variant="destructive"
                size="xs"
              >
                样式有误，暂未生效
              </Badge>
            </div>
            <Button
              size="icon-xs"
              variant="ghost"
              :aria-label="previewDark ? '切换亮色预览' : '切换暗色预览'"
              @click="previewDark = !previewDark"
            >
              <Sun
                v-if="previewDark"
                class="size-4"
              />
              <Moon
                v-else
                class="size-4"
              />
            </Button>
          </div>
          <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin">
            <div
              class="global-css-preview-scope page-root min-h-full flex flex-col transition-colors duration-150"
              :class="{ dark: previewDark }"
              data-vtsuru-part="root"
              :data-theme="previewDark ? 'dark' : 'light'"
              :data-vtsuru-page="editor.currentKey.value === 'home' ? 'home' : 'custom'"
              :data-vtsuru-slug="editor.currentKey.value === 'home' ? undefined : editor.currentKey.value"
              data-vtsuru-live="online"
              :data-site-template="previewThemeContext.siteTemplateId.value"
              :data-shell-mode="previewThemeContext.siteTemplate.value.shellMode"
              :style="previewStageStyle"
            >
              <header
                data-vtsuru-part="header"
                class="layout-header flex items-center justify-between px-3 py-2 border-b border-border bg-popover/90"
              >
                <span class="text-xs font-semibold">顶栏示例</span>
                <Badge
                  variant="secondary"
                  size="xs"
                >
                  直播中
                </Badge>
              </header>
              <div
                data-vtsuru-part="main"
                class="flex-1 flex min-h-0"
              >
                <aside
                  data-vtsuru-part="sidebar"
                  class="user-sider w-24 shrink-0 border-r border-border bg-card/70 p-2 space-y-1.5 text-xs"
                >
                  <div class="rounded px-2 py-1 bg-primary/15 text-primary font-medium">主页</div>
                  <div class="rounded px-2 py-1 text-muted-foreground">歌单</div>
                  <div class="rounded px-2 py-1 text-muted-foreground">日程</div>
                </aside>
                <div
                  data-vtsuru-part="content"
                  class="viewer-page-content flex-1 min-w-0 p-3 space-y-3"
                >
                  <div
                    class="block-shell"
                    data-block-id="preview-profile"
                    data-block-type="profile"
                  >
                    <Card
                      class="vtsuru-block-card"
                      data-site-surface="card"
                    >
                      <CardHeader class="pb-2">
                        <CardTitle class="text-sm">主播展示卡片</CardTitle>
                      </CardHeader>
                      <CardContent class="space-y-2.5">
                        <div class="flex flex-wrap gap-2">
                          <Button size="xs">主按钮</Button>
                          <Button
                            size="xs"
                            variant="outline"
                          >
                            次按钮
                          </Button>
                          <Badge variant="outline">标签</Badge>
                        </div>
                        <Input
                          v-model="sampleText"
                          placeholder="示例输入框"
                        />
                      </CardContent>
                    </Card>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.editor-shell :deep(.code-editor) {
  height: 100%;
  min-height: 0;
}
</style>
