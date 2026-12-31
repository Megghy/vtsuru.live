<script setup lang="ts">
import {
  AlertCircle,
  Check,
  Download,
  ExternalLink,
  FolderOpen,
  GitBranch,
  History,
  LayoutGrid,
  MoreHorizontal,
  Palette,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Settings2,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-vue-next'
import { computed, inject, ref } from 'vue'

import AssistantTriggerButton from '@/domains/assistant/components/AssistantTriggerButton.vue'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip'
import { getUserErrorMessage, useDialog } from '@/shared/utils'

import { UserPageEditorKey } from '../../constants'

const emit = defineEmits<{
  (event: 'open-layout'): void
  (event: 'open-global-style'): void
  (event: 'open-history'): void
}>()

const editor = inject(UserPageEditorKey)
if (!editor) throw new Error('UserPageEditor context is missing')

const dialog = useDialog()
const importInputRef = ref<HTMLInputElement | null>(null)
const importMode = ref<'block-page' | 'full-site'>('block-page')
const createBranchOpen = ref(false)
const newBranchName = ref('')
const BRANCH_NAME_RE = /^[a-z0-9](?:[a-z0-9/_-]{0,62}[a-z0-9])?$/

const statusText = computed(() =>
  editor.hasUnpublishedChanges.value && !editor.isDirty.value
    ? `${editor.saveStatusText.value} · 未发布`
    : editor.saveStatusText.value,
)
const problemCount = computed(() => editor.liveValidationIssues.value.length)
const isBlockMode = computed(() => editor.currentPage.value.mode === 'block')
const editableRefs = computed(() => {
  const list = editor.refs.value.filter((item) => item.name !== 'published')
  if (!list.some((item) => item.name === editor.activeRef.value)) {
    return [
      {
        name: editor.activeRef.value,
        commitId: editor.activeCommitId.value ?? '',
        updatedAt: Date.now(),
        isProtected: false,
        message: '',
        authorType: 'human',
        authorLabel: '',
      },
      ...list,
    ]
  }
  return list
})

const branchNameError = computed(() => {
  const name = newBranchName.value.trim()
  if (!name) return ''
  if (name === 'published') return 'published 为系统保留名称，不能作为自定义分支名'
  if (name.includes('..') || name.includes('//') || !BRANCH_NAME_RE.test(name)) {
    return '仅支持小写字母、数字、/、-、_，长度 1 至 64 位'
  }
  if (editor.refs.value.some((r) => r.name === name)) return '该分支名已存在'
  return ''
})

function handleSelectBranch(name: string) {
  if (name === editor.activeRef.value) return
  if (!editor.isDirty.value) {
    void editor.switchBranch(name)
    return
  }
  dialog.warning({
    title: '切换分支',
    content: `当前分支「${editor.activeRef.value}」有未保存修改，切换至「${name}」会丢弃未保存内容。`,
    positiveText: '丢弃并切换',
    negativeText: '取消',
    onPositiveClick: () => editor.switchBranch(name),
  })
}

function openCreateBranchModal() {
  newBranchName.value = ''
  createBranchOpen.value = true
}

async function submitCreateBranch() {
  const name = newBranchName.value.trim()
  if (!name || branchNameError.value) return
  if (editor.isDirty.value) {
    dialog.warning({
      title: `新建并切换至「${name}」`,
      content: `当前分支「${editor.activeRef.value}」有未保存修改，新分支将基于已保存的最新版本创建，切换后会丢弃未保存内容。`,
      positiveText: '丢弃并创建',
      negativeText: '取消',
      onPositiveClick: async () => {
        const ok = await editor.createBranch(name, { sourceRef: editor.activeRef.value, switchTo: true })
        if (ok) createBranchOpen.value = false
      },
    })
    return
  }
  const ok = await editor.createBranch(name, { sourceRef: editor.activeRef.value, switchTo: true })
  if (ok) createBranchOpen.value = false
}

function confirmDeleteBranch(name: string) {
  const isCurrentDirty = name === editor.activeRef.value && editor.isDirty.value
  dialog.error({
    title: `删除分支「${name}」`,
    content: isCurrentDirty
      ? '删除当前分支会丢弃未保存修改并切回默认草稿，历史版本记录仍会保留。'
      : '删除分支后，历史版本记录仍会保留。',
    positiveText: '确认删除',
    negativeText: '取消',
    onPositiveClick: () => editor.deleteBranch(name),
  })
}

function confirmResetToPublished() {
  const hasPublished = Boolean(editor.publishedCommitId.value)
  dialog.warning({
    title: hasPublished ? '重置当前分支为线上版本' : '清空当前草稿分支',
    content: hasPublished
      ? `将把分支「${editor.activeRef.value}」重置为当前线上已发布版本。`
      : '将清空当前未发布的草稿内容并恢复默认配置。',
    positiveText: '确认重置',
    negativeText: '取消',
    onPositiveClick: () => editor.resetActiveBranch({ targetRef: hasPublished ? 'published' : undefined }),
  })
}

function confirmDiscardLocalChanges() {
  dialog.warning({
    title: '放弃本地修改',
    content: '将恢复当前分支最近一次提交的云端状态。',
    positiveText: '放弃修改',
    negativeText: '取消',
    onPositiveClick: () => editor.discardLocalChanges(editor.lastSavedSnapshot.value),
  })
}

function downloadJsonFile(raw: string, filename: string) {
  const blob = new Blob([raw], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function handleExportJson() {
  try {
    const raw = editor.exportCurrentBlockPageJson()
    downloadJsonFile(raw, `vtsuru-page-${editor.currentKey.value}-${new Date().toISOString().slice(0, 10)}.json`)
    editor.message.success('已导出当前区块页 JSON')
  } catch (err: any) {
    editor.message.error(getUserErrorMessage(err, '导出失败'))
  }
}

function handleExportFullSiteJson() {
  try {
    const raw = editor.exportFullSiteJson()
    downloadJsonFile(raw, `vtsuru-site-${new Date().toISOString().slice(0, 10)}.json`)
    editor.message.success('已导出整站配置 JSON')
  } catch (err: any) {
    editor.message.error(getUserErrorMessage(err, '导出失败'))
  }
}

function triggerImportJson(mode: 'block-page' | 'full-site') {
  importMode.value = mode
  importInputRef.value?.click()
}

async function handleImportFileChange(event: Event) {
  const input = event.target as HTMLInputElement | null
  const file = input?.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    if (importMode.value === 'full-site') editor.importFullSiteJson(text)
    else editor.importCurrentBlockPageJson(text)
  } catch (err: any) {
    editor.message.error(getUserErrorMessage(err, '导入失败，请确认文件格式有效'))
  } finally {
    if (input) input.value = ''
  }
}

function handleMoreAction(key: string) {
  if (key === 'resources') editor.resourcesModal.value = true
  else if (key === 'layout') emit('open-layout')
  else if (key === 'export-json') handleExportJson()
  else if (key === 'import-json') triggerImportJson('block-page')
  else if (key === 'export-site') handleExportFullSiteJson()
  else if (key === 'import-site') triggerImportJson('full-site')
  else if (key === 'auto-save') editor.autoSaveEnabled.value = !editor.autoSaveEnabled.value
  else if (key === 'discard-local') confirmDiscardLocalChanges()
  else if (key === 'history') emit('open-history')
  else if (key === 'reset') confirmResetToPublished()
}
</script>

<template>
  <div class="min-w-0 flex items-center justify-end gap-1 flex-wrap max-[400px]:gap-x-0.5">
    <ToggleGroup
      type="single"
      aria-label="编辑视图"
      :model-value="editor.editView.value"
      @update:model-value="(value) => { if (value === 'basic' || value === 'advanced') editor.editView.value = value }"
    >
      <ToggleGroupItem value="basic">基础</ToggleGroupItem>
      <ToggleGroupItem value="advanced">高级</ToggleGroupItem>
    </ToggleGroup>
    <input
      ref="importInputRef"
      type="file"
      accept=".json,application/json"
      class="hidden"
      @change="handleImportFileChange"
    />

    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button
          variant="outline"
          class="gap-1.5 max-w-[170px]"
          aria-label="切换分支"
        >
          <GitBranch class="size-3.5 text-primary shrink-0" />
          <span class="truncate font-mono text-xs">{{ editor.activeRef.value }}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        class="w-64"
      >
        <DropdownMenuLabel class="text-[11px] font-medium text-muted-foreground">工作分支</DropdownMenuLabel>
        <div
          v-for="item in editableRefs"
          :key="item.name"
          class="flex items-center gap-1 px-1"
        >
          <DropdownMenuItem
            class="flex-1 min-w-0 gap-2"
            @click="handleSelectBranch(item.name)"
          >
            <Check
              class="size-3.5 shrink-0"
              :class="item.name === editor.activeRef.value ? 'opacity-100 text-primary' : 'opacity-0'"
            />
            <span class="truncate font-mono text-xs">{{ item.name }}</span>
            <Badge
              v-if="item.commitId && item.commitId === editor.publishedCommitId.value"
              variant="secondary"
              size="xs"
              class="ml-auto shrink-0"
            >
              线上
            </Badge>
          </DropdownMenuItem>
          <Button
            v-if="item.commitId"
            size="icon-xs"
            variant="ghost"
            aria-label="预览分支"
            @click.stop="editor.openPreview({ refName: item.name })"
          >
            <ExternalLink class="size-3" />
          </Button>
          <Button
            v-if="item.name !== 'draft'"
            size="icon-xs"
            variant="ghost"
            class="text-muted-foreground hover:text-destructive"
            aria-label="删除分支"
            @click.stop="confirmDeleteBranch(item.name)"
          >
            <Trash2 class="size-3" />
          </Button>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem @click="openCreateBranchModal">
          <Plus class="size-3.5 mr-2" />
          新建分支
        </DropdownMenuItem>
        <DropdownMenuItem @click="emit('open-history')">
          <History class="size-3.5 mr-2" />
          版本历史
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>

    <span
      class="whitespace-nowrap text-[11px] text-muted-foreground mr-1 max-[640px]:basis-full"
      :class="{ 'text-destructive': editor.hasSyncError.value }"
      role="status"
      aria-live="polite"
    >
      {{ statusText }}
    </span>

    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger as-child>
          <Button
            variant="ghost"
            size="icon-sm"
            :disabled="!editor.canUndo.value"
            aria-label="撤销"
            @click="editor.undo"
          >
            <Undo2 class="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>撤销 (Ctrl+Z)</TooltipContent>
      </Tooltip>
    </TooltipProvider>

    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger as-child>
          <Button
            variant="ghost"
            size="icon-sm"
            :disabled="!editor.canRedo.value"
            aria-label="重做"
            @click="editor.redo"
          >
            <Redo2 class="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>重做 (Ctrl+Y)</TooltipContent>
      </Tooltip>
    </TooltipProvider>

    <Button
      variant="outline"
      class="gap-1.5 max-[640px]:w-8 max-[640px]:px-0"
      aria-label="外观与主题"
      @click="emit('open-global-style')"
    >
      <Palette class="size-3.5 text-primary" />
      <span class="max-[640px]:hidden">外观与主题</span>
    </Button>

    <Button
      variant="outline"
      class="gap-1.5 max-[640px]:w-8 max-[640px]:px-0"
      :disabled="editor.isSaving.value || editor.versionConflict.value"
      aria-label="保存"
      @click="editor.saveDraft"
    >
      <Save class="size-3.5" />
      <span class="max-[640px]:hidden">保存</span>
    </Button>

    <Button
      v-if="problemCount"
      variant="destructive"
      class="gap-1.5"
      @click="editor.openPublishModal"
    >
      <AlertCircle class="size-3.5" />
      <span>{{ problemCount }} 个问题</span>
    </Button>

    <AssistantTriggerButton
      label="AI 装修"
      tooltip="用自然语言调整主页草稿"
      :prompt="`请先读取我当前的主页装修草稿（当前页面：${editor.currentKey.value}），我想按下面的风格/布局要求进行调整：`"
      entity-type="user_page"
      :entity-id="editor.currentKey.value"
      :entity-label="`主页装修 (${editor.currentKey.value})`"
      :extra="{ mode: editor.currentPage.value.mode }"
    />

    <Button
      :disabled="editor.isSaving.value || editor.versionConflict.value"
      @click="editor.openPublishModal"
    >
      发布
    </Button>

    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="更多操作"
        >
          <MoreHorizontal class="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        class="w-52"
      >
        <div class="px-2 py-1.5 text-[11px] text-muted-foreground select-none">
          当前分支：{{ editor.activeRef.value }}
        </div>
        <DropdownMenuItem @click="handleMoreAction('resources')">
          <FolderOpen class="size-3.5 mr-2" />
          资源管理
        </DropdownMenuItem>
        <DropdownMenuItem @click="handleMoreAction('layout')">
          <LayoutGrid class="size-3.5 mr-2" />
          编辑器布局
        </DropdownMenuItem>
        <template v-if="editor.advanced.value">
          <DropdownMenuSeparator />
          <DropdownMenuItem
            v-if="isBlockMode"
            @click="handleMoreAction('export-json')"
          >
            <Download class="size-3.5 mr-2" />
            导出当前页 JSON
          </DropdownMenuItem>
          <DropdownMenuItem
            v-if="isBlockMode"
            @click="handleMoreAction('import-json')"
          >
            <Upload class="size-3.5 mr-2" />
            导入区块页 JSON
          </DropdownMenuItem>
          <DropdownMenuItem @click="handleMoreAction('export-site')">
            <Download class="size-3.5 mr-2" />
            导出整站配置 JSON
          </DropdownMenuItem>
          <DropdownMenuItem @click="handleMoreAction('import-site')">
            <Upload class="size-3.5 mr-2" />
            导入整站配置 JSON
          </DropdownMenuItem>
        </template>
        <DropdownMenuSeparator />
        <DropdownMenuItem @click="handleMoreAction('auto-save')">
          <Settings2 class="size-3.5 mr-2" />
          {{ editor.autoSaveEnabled.value ? '关闭自动保存' : '开启自动保存' }}
        </DropdownMenuItem>
        <DropdownMenuItem
          :disabled="!editor.isDirty.value || editor.isSaving.value"
          @click="handleMoreAction('discard-local')"
        >
          <RotateCcw class="size-3.5 mr-2" />
          放弃本地修改
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem @click="handleMoreAction('history')">
          <History class="size-3.5 mr-2" />
          版本历史
        </DropdownMenuItem>
        <DropdownMenuItem
          :disabled="editor.isSaving.value || editor.versionConflict.value"
          class="text-destructive focus:text-destructive"
          @click="handleMoreAction('reset')"
        >
          <RotateCcw class="size-3.5 mr-2" />
          {{ editor.publishedCommitId.value ? '重置分支为线上版本' : '清空草稿分支' }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>

    <Dialog v-model:open="createBranchOpen">
      <DialogContent class="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle class="text-base">新建分支</DialogTitle>
          <DialogDescription>
            基于「{{ editor.activeRef.value }}」创建新分支，不影响当前线上版本。
          </DialogDescription>
        </DialogHeader>
        <div class="space-y-2 py-2">
          <Input
            v-model="newBranchName"
            placeholder="例如：anniversary 或 theme/dark"
            @keydown.enter="submitCreateBranch"
          />
          <div
            v-if="branchNameError"
            class="text-xs text-destructive"
          >
            {{ branchNameError }}
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            @click="createBranchOpen = false"
          >
            取消
          </Button>
          <Button
            :disabled="!newBranchName.trim() || !!branchNameError || editor.isSaving.value"
            @click="submitCreateBranch"
          >
            创建并切换
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
