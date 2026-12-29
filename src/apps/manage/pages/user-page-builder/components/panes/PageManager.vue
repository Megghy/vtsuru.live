<script setup lang="ts">
import {
  AlertCircle,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-vue-next'
import { computed, defineAsyncComponent, inject, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { VueDraggable } from 'vue-draggable-plus'

import { resolveUserPageNavIcon } from '@/domains/user-page/pageIcons'
import type { UserPageConfig } from '@/domains/user-page/types'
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
} from '@/shared/ui/alert-dialog'
import { Badge } from '@/shared/ui/badge'
import { getUserErrorMessage } from '@/shared/utils'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'
import { Separator } from '@/shared/ui/separator'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import { UserPageEditorKey } from '../../constants'
import { getAvailablePageModeOptions } from '../../editorPageConfig'
import { type PageEntry, usePageEntries } from '../../usePageEntries'

const PageIconPickerModal = defineAsyncComponent(() => import('../dialogs/PageIconPickerModal.vue'))

const editor = inject(UserPageEditorKey)
if (!editor) throw new Error('UserPageEditor context is missing')

const addPageModal = ref(false)
const newSlug = ref('')
const newTitle = ref('')
const newMode = ref<UserPageConfig['mode']>('block')
const subpageModeOptions = computed(() => getAvailablePageModeOptions(false, undefined, editor.advanced.value))
watch(editor.advanced, (advanced) => {
  if (!advanced) newMode.value = 'block'
})

const duplicatePageModal = ref(false)
const duplicateFromSlug = ref('')
const duplicateToSlug = ref('')
const duplicateToTitle = ref('')

const deletePageModal = ref(false)
const deletePageSlug = ref('')
const deletePageRefs = computed(() => editor.getPageIncomingReferences(deletePageSlug.value))

const iconPickerShown = ref(false)
const hasOpenedIconPicker = ref(false)
watch(
  iconPickerShown,
  (val) => {
    if (val) hasOpenedIconPicker.value = true
  },
  { immediate: true },
)
const iconPickerSlug = ref('')
const iconPickerValue = computed(() =>
  iconPickerSlug.value ? editor.settings.value.pages?.[iconPickerSlug.value]?.navIcon : undefined,
)

const { pageEntries, visiblePages, hiddenPages, pageIssueCounts } = usePageEntries(editor)
const pagesCount = computed(() => pageEntries.value.length)
const canCreateMorePages = computed(() => pagesCount.value < editor.MAX_PAGES_COUNT)

const dragLists = reactive<Record<'visible' | 'hidden', PageEntry[]>>({
  visible: [],
  hidden: [],
})
const isDraggingPage = ref(false)

const pageDragSections = [
  {
    key: 'visible' as const,
    label: '子页面 · 导航显示',
    hidden: false,
    emptyDropText: '拖到此处在导航中显示',
    toggleMenuLabel: '从导航隐藏',
    toggleMenuIcon: EyeOff,
  },
  {
    key: 'hidden' as const,
    label: '隐藏页面 · 仅可通过按钮跳转',
    hidden: true,
    emptyDropText: '拖到此处从导航隐藏',
    toggleMenuLabel: '在导航中显示',
    toggleMenuIcon: Eye,
  },
]

watch(
  [visiblePages, hiddenPages],
  ([nextVisible, nextHidden]) => {
    if (isDraggingPage.value) return
    dragLists.visible = [...nextVisible]
    dragLists.hidden = [...nextHidden]
  },
  { immediate: true },
)

const editingSlug = ref<string | null>(null)
const editingTitle = ref('')
const renameInputRef = ref<InstanceType<typeof Input> | null>(null)
const pendingFocusRename = ref(false)
const isComposing = ref(false)
let menuFocusFallbackTimer: ReturnType<typeof setTimeout> | null = null

function clearMenuFocusFallback() {
  if (!menuFocusFallbackTimer) return
  clearTimeout(menuFocusFallbackTimer)
  menuFocusFallbackTimer = null
}

onBeforeUnmount(clearMenuFocusFallback)

watch(
  () => editor.settings.value.pages,
  (pages) => {
    if (editingSlug.value && !pages?.[editingSlug.value]) {
      cancelInlineRename()
    }
  },
  { deep: true },
)

function setRenameInputRef(el: unknown) {
  renameInputRef.value = (el as InstanceType<typeof Input> | null) ?? null
}

async function focusRenameInput() {
  await nextTick()
  renameInputRef.value?.focus()
  renameInputRef.value?.el?.select()
}

function selectPage(key: string) {
  editor.currentKey.value = key
  editor.clearSelection()
}

function startInlineRename(slug: string, fromMenu = false) {
  const page = editor.settings.value.pages?.[slug]
  if (!page) return
  clearMenuFocusFallback()
  editingSlug.value = slug
  editingTitle.value = typeof page.title === 'string' ? page.title.trim() : ''
  isComposing.value = false
  pendingFocusRename.value = fromMenu
  if (!fromMenu) {
    void focusRenameInput()
    return
  }
  // 兜底：若菜单未触发 closeAutoFocus，超时释放门闩并补焦，避免失焦提交被长期阻塞
  menuFocusFallbackTimer = setTimeout(() => {
    menuFocusFallbackTimer = null
    if (editingSlug.value !== slug || !pendingFocusRename.value) return
    pendingFocusRename.value = false
    void focusRenameInput()
  }, 120)
}

function handleMenuCloseAutoFocus(event: Event) {
  if (!pendingFocusRename.value) return
  event.preventDefault()
  clearMenuFocusFallback()
  pendingFocusRename.value = false
  void focusRenameInput()
}

function commitInlineRename() {
  if (pendingFocusRename.value) return
  const slug = editingSlug.value
  if (!slug) return
  clearMenuFocusFallback()
  editingSlug.value = null
  isComposing.value = false
  editor.setPageTitle(slug, editingTitle.value)
}

function cancelInlineRename() {
  clearMenuFocusFallback()
  editingSlug.value = null
  editingTitle.value = ''
  pendingFocusRename.value = false
  isComposing.value = false
}

function handleRenameKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    if (isComposing.value || event.isComposing) return
    event.preventDefault()
    event.stopPropagation()
    pendingFocusRename.value = false
    commitInlineRename()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    cancelInlineRename()
  }
}

function handlePageDragStart() {
  if (editingSlug.value) commitInlineRename()
  isDraggingPage.value = true
}

function handlePageDragEnd() {
  isDraggingPage.value = false
  editor.reorderPages(
    dragLists.visible.map((page) => page.slug),
    dragLists.hidden.map((page) => page.slug),
  )
  dragLists.visible = [...visiblePages.value]
  dragLists.hidden = [...hiddenPages.value]
}

function buildUniqueCopySlug(slug: string) {
  const existing = editor.settings.value.pages ?? {}
  const base = slug.slice(0, 35).replace(/-+$/, '') || 'page'
  const firstCandidate = `${base}-copy`
  if (!existing[firstCandidate]) return firstCandidate
  for (let i = 2; i < 100; i++) {
    const suffix = `-copy-${i}`
    const candidate = `${slug.slice(0, 40 - suffix.length).replace(/-+$/, '') || 'page'}${suffix}`
    if (!existing[candidate]) return candidate
  }
  return firstCandidate
}

function openDuplicatePage(slug: string) {
  duplicateFromSlug.value = slug
  duplicateToSlug.value = buildUniqueCopySlug(slug)
  const srcTitle = editor.settings.value.pages?.[slug]?.title?.trim() ?? ''
  duplicateToTitle.value = srcTitle ? `${srcTitle} 副本`.slice(0, 100) : ''
  duplicatePageModal.value = true
}

function handlePageAction(key: string, slug: string) {
  if (key === 'rename') startInlineRename(slug, true)
  else if (key === 'toggle-nav-visible') {
    const currentlyVisible = editor.settings.value.pages?.[slug]?.navVisible !== false
    editor.setPageNavVisible(slug, !currentlyVisible)
  } else if (key === 'duplicate') openDuplicatePage(slug)
  else if (key === 'delete') {
    deletePageSlug.value = slug
    deletePageModal.value = true
  }
}

async function openIconPicker(slug: string) {
  iconPickerSlug.value = slug
  await nextTick()
  iconPickerShown.value = true
}

function setPageNavIcon(value: string | undefined) {
  const page = editor.settings.value.pages?.[iconPickerSlug.value]
  if (page) page.navIcon = value
}

function confirmDeletePage() {
  if (deletePageRefs.value.count > 0) return
  try {
    editor.removePage(deletePageSlug.value)
  } catch (error) {
    editor.message.error(getUserErrorMessage(error, '删除页面失败'))
    return
  }
  deletePageModal.value = false
  deletePageSlug.value = ''
}

function createPage() {
  if (!newSlug.value.trim().length) return
  try {
    editor.createPage(newSlug.value, newMode.value, newTitle.value)
    newTitle.value = ''
    newSlug.value = ''
    newMode.value = 'block'
    addPageModal.value = false
  } catch (e) {
    editor.message.error(getUserErrorMessage(e, '创建页面失败'))
  }
}

function confirmDuplicatePage() {
  if (!duplicateToSlug.value.trim().length) return
  try {
    editor.duplicatePage(duplicateFromSlug.value, duplicateToSlug.value, duplicateToTitle.value)
    duplicatePageModal.value = false
  } catch (e) {
    editor.message.error(getUserErrorMessage(e, '复制页面失败'))
  }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="page-item">
      <div class="page-item__row flex items-center gap-1">
        <Button
          :variant="editor.currentKey.value === 'home' ? 'default' : 'outline'"
          class="page-item__main flex-1 min-w-0 justify-start"
          @click="selectPage('home')"
        >
          <span class="truncate text-left w-full">主页 /@{{ editor.publicRouteId.value || '...' }}</span>
        </Button>

        <SimpleTooltip
          v-if="pageIssueCounts.get('home')"
          :content="`主页有 ${pageIssueCounts.get('home')} 个配置问题`"
        >
          <span class="inline-flex shrink-0">
            <AlertCircle class="size-3.5 text-destructive" />
          </span>
        </SimpleTooltip>
      </div>
    </div>

    <Separator class="my-1" />

    <SimpleTooltip
      v-if="!canCreateMorePages"
      :content="`子页面最多创建 ${editor.MAX_PAGES_COUNT} 个，可删除或复用现有子页面`"
    >
      <span class="block w-full">
        <Button
          variant="outline"
          class="w-full gap-1.5"
          disabled
        >
          <Plus class="size-3.5" />
          已达上限（{{ pagesCount }}/{{ editor.MAX_PAGES_COUNT }}）
        </Button>
      </span>
    </SimpleTooltip>

    <Button
      v-else
      variant="outline"
      class="w-full gap-1.5"
      @click="addPageModal = true"
    >
      <Plus class="size-3.5" />
      新建子页面
    </Button>

    <div
      v-if="pagesCount > 0"
      class="flex flex-col gap-2"
    >
      <div
        v-for="section in pageDragSections"
        :key="section.key"
        v-show="dragLists[section.key].length > 0 || isDraggingPage"
        class="flex flex-col gap-1.5"
      >
        <span class="text-[11px] font-medium text-muted-foreground mt-1">
          {{ section.label }}
        </span>
        <div class="relative">
          <VueDraggable
            v-model="dragLists[section.key]"
            group="user-page-list"
            handle=".page-drag-handle"
            :animation="160"
            :disabled="editingSlug !== null"
            ghost-class="page-drag-ghost"
            class="flex flex-col gap-1.5"
            :class="
              dragLists[section.key].length === 0
                ? 'min-h-9 rounded-md border border-dashed border-border/80 bg-muted/30 p-1.5'
                : ''
            "
            @start="handlePageDragStart"
            @end="handlePageDragEnd"
          >
            <div
              v-for="p in dragLists[section.key]"
              :key="p.slug"
              class="page-item group"
              :class="{ 'opacity-90': section.hidden }"
            >
              <div class="page-item__row flex items-center gap-1">
                <template v-if="editingSlug === p.slug">
                  <component
                    :is="resolveUserPageNavIcon(p.navIcon)"
                    class="size-3.5 shrink-0 text-muted-foreground ml-1"
                  />
                  <Input
                    :ref="setRenameInputRef"
                    v-model="editingTitle"
                    maxlength="100"
                    :placeholder="`留空显示 /${p.slug}`"
                    aria-label="编辑页面名称"
                    class="flex-1 min-w-0"
                    @compositionstart="isComposing = true"
                    @compositionend="isComposing = false"
                    @keydown="handleRenameKeydown"
                    @blur="commitInlineRename"
                  />
                </template>
                <template v-else>
                  <span
                    class="page-drag-handle inline-flex items-center justify-center shrink-0 text-muted-foreground/45 hover:text-foreground cursor-grab active:cursor-grabbing"
                    aria-label="拖拽调整页面顺序"
                  >
                    <GripVertical class="size-3.5" />
                  </span>

                  <Button
                    :variant="editor.currentKey.value === p.slug ? 'default' : 'outline'"
                    class="page-item__main flex-1 min-w-0 justify-start px-2.5"
                    @click="selectPage(p.slug)"
                    @dblclick.stop="startInlineRename(p.slug, false)"
                  >
                    <div class="flex items-center w-full min-w-0 gap-1.5">
                      <component
                        :is="resolveUserPageNavIcon(p.navIcon)"
                        class="size-3.5 shrink-0"
                      />
                      <span
                        v-if="p.rawTitle"
                        class="truncate text-left min-w-0"
                      >
                        {{ p.rawTitle }}
                      </span>
                      <span
                        class="truncate text-left"
                        :class="
                          p.rawTitle
                            ? [
                                'text-[11px] font-normal shrink-0 max-w-[45%]',
                                editor.currentKey.value === p.slug
                                  ? 'text-primary-foreground/70'
                                  : 'text-muted-foreground',
                              ]
                            : 'flex-1 min-w-0'
                        "
                      >
                        /{{ p.slug }}
                      </span>
                    </div>
                  </Button>

                  <SimpleTooltip
                    v-if="pageIssueCounts.get(p.slug)"
                    :content="`/${p.slug} 有 ${pageIssueCounts.get(p.slug)} 个配置问题`"
                  >
                    <span class="inline-flex shrink-0">
                      <AlertCircle class="size-3.5 text-destructive" />
                    </span>
                  </SimpleTooltip>

                  <DropdownMenu>
                    <DropdownMenuTrigger as-child>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="更多页面操作"
                      >
                        <MoreHorizontal class="size-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      class="min-w-36"
                      @close-auto-focus="handleMenuCloseAutoFocus"
                    >
                      <DropdownMenuItem @click="handlePageAction('rename', p.slug)">
                        <Pencil class="size-3.5 mr-2" />
                        重命名
                      </DropdownMenuItem>
                      <DropdownMenuItem @click="handlePageAction('toggle-nav-visible', p.slug)">
                        <component
                          :is="section.toggleMenuIcon"
                          class="size-3.5 mr-2"
                        />
                        {{ section.toggleMenuLabel }}
                      </DropdownMenuItem>
                      <DropdownMenuItem @click="openIconPicker(p.slug)">
                        <LayoutGrid class="size-3.5 mr-2" />
                        选择图标
                      </DropdownMenuItem>
                      <DropdownMenuItem @click="handlePageAction('duplicate', p.slug)">
                        <Copy class="size-3.5 mr-2" />
                        复制
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        class="text-destructive focus:text-destructive"
                        @click="handlePageAction('delete', p.slug)"
                      >
                        <Trash2 class="size-3.5 mr-2" />
                        删除
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </template>
              </div>
            </div>
          </VueDraggable>
          <div
            v-if="dragLists[section.key].length === 0 && isDraggingPage"
            class="absolute inset-0 flex items-center justify-center text-[11px] text-muted-foreground select-none pointer-events-none"
          >
            {{ section.emptyDropText }}
          </div>
        </div>
      </div>
    </div>

    <!-- 新建页面弹窗 -->
    <Dialog v-model:open="addPageModal">
      <DialogContent class="max-w-md p-4">
        <DialogHeader>
          <DialogTitle class="text-sm">新建子页面</DialogTitle>
          <DialogDescription class="sr-only">输入页面链接标识并选择搭建模式以创建新的公开子页面。</DialogDescription>
        </DialogHeader>
        <form
          class="flex flex-col gap-3"
          @submit.prevent="createPage"
        >
          <div class="flex flex-col gap-3 py-2">
            <FormField
              v-model="newTitle"
              type="text"
              label="页面名称"
              maxlength="100"
              placeholder="例如：关于我"
            />
            <FormField
              v-model="newSlug"
              type="text"
              label="访问地址"
              required
              placeholder="例如 links / sponsor / faq（仅限字母、数字、短横线）"
            />

            <FormField label="搭建模式">
              <RadioGroup
                v-model="newMode"
                class="flex flex-col gap-2"
              >
                <label
                  v-for="opt in subpageModeOptions"
                  :key="opt.value"
                  class="flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors"
                  :class="newMode === opt.value ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'"
                >
                  <RadioGroupItem
                    :value="opt.value"
                    class="mt-0.5"
                  />
                  <div class="flex-1 text-xs">
                    <div class="flex items-center gap-1.5 font-medium">
                      {{ opt.label }}
                      <Badge
                        v-if="opt.tag"
                        variant="secondary"
                        size="xs"
                      >
                        {{ opt.tag }}
                      </Badge>
                    </div>
                    <div class="text-muted-foreground mt-0.5 text-[11px] leading-relaxed">
                      {{ opt.description }}
                    </div>
                  </div>
                </label>
              </RadioGroup>
            </FormField>

            <Alert class="bg-primary/5 border-primary/20">
              <AlertDescription> /@{{ editor.publicRouteId.value }}/{{ newSlug.trim() || 'about' }} </AlertDescription>
            </Alert>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              @click="addPageModal = false"
            >
              取消
            </Button>
            <Button
              type="submit"
              :disabled="!newSlug.trim().length"
            >
              创建
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

    <!-- 复制子页面弹窗 -->
    <Dialog v-model:open="duplicatePageModal">
      <DialogContent class="max-w-sm p-4">
        <DialogHeader>
          <DialogTitle class="text-sm">复制子页面</DialogTitle>
          <DialogDescription class="sr-only">输入新的页面标识，基于所选子页面创建一份独立副本。</DialogDescription>
        </DialogHeader>
        <form
          class="flex flex-col gap-3"
          @submit.prevent="confirmDuplicatePage"
        >
          <div class="flex flex-col gap-3 py-2">
            <Alert class="bg-primary/5 border-primary/20">
              <AlertDescription>复制自：/{{ duplicateFromSlug || 'slug' }}</AlertDescription>
            </Alert>
            <FormField
              v-model="duplicateToTitle"
              type="text"
              label="新页面名称"
              maxlength="100"
              placeholder="留空则显示访问地址"
            />
            <FormField
              v-model="duplicateToSlug"
              type="text"
              label="新访问地址"
              required
              placeholder="例如 links-copy"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              @click="duplicatePageModal = false"
            >
              取消
            </Button>
            <Button
              type="submit"
              :disabled="!duplicateToSlug.trim().length"
            >
              确定
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

    <!-- 删除确认弹窗 -->
    <AlertDialog v-model:open="deletePageModal">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>删除子页面</AlertDialogTitle>
          <AlertDialogDescription>
            将删除 /{{ deletePageSlug }} 及其中全部配置，此操作可通过撤销恢复。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Alert
          v-if="deletePageRefs.count > 0"
          variant="destructive"
        >
          <AlertCircle class="size-4" />
          <AlertDescription>
            {{ deletePageRefs.sources.join('、') }} 还有 {{ deletePageRefs.count }} 处链接指向 /{{ deletePageSlug
            }}，请先修改对应链接后再删除。
          </AlertDescription>
        </Alert>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            :disabled="deletePageRefs.count > 0"
            @click="confirmDeletePage"
          >
            删除
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <PageIconPickerModal
      v-if="hasOpenedIconPicker || iconPickerShown"
      v-model:show="iconPickerShown"
      :value="iconPickerValue"
      @select="setPageNavIcon"
    />
  </div>
</template>

<style scoped src="./ui-transitions.css"></style>

<style scoped>
.page-drag-ghost {
  opacity: 0.45;
}
</style>
