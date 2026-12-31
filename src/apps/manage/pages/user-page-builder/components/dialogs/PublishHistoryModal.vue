<script setup lang="ts">
import { Clock, ExternalLink, FileCode2, GitBranch, GitCommitHorizontal, History, RotateCcw, Upload } from 'lucide-vue-next'
import { computed, inject, ref, watch } from 'vue'

import {
  fetchMyUserPagesCommits,
  fetchMyUserPagesDiff,
  type UserPageCommitSummary,
  type UserPageDiff,
} from '@/domains/user-page/api'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { Spin } from '@/shared/ui/spin'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { getUserErrorMessage, useDialog } from '@/shared/utils'

import { UserPageEditorKey } from '../../constants'

const show = defineModel<boolean>('show', { required: true })
const editor = inject(UserPageEditorKey)
if (!editor) throw new Error('UserPageEditor context is missing')

const dialog = useDialog()
const scope = ref<'all' | 'active'>('all')
const diffBase = ref<'parent' | 'published'>('parent')
const loading = ref(false)
const commits = ref<UserPageCommitSummary[]>([])
const loadError = ref('')
const selectedCommitId = ref<string | null>(null)
const diffLoading = ref(false)
const diffData = ref<UserPageDiff | null>(null)
const diffError = ref('')
const selectedDiffPath = ref<string | null>(null)

const AUTHOR_LABELS: Record<string, string> = {
  user: '本人',
  human: '本人',
  ai: '站内 AI',
  api: '开放 API',
  api_key: '开放 API',
  migration: '历史迁移',
}

function formatAuthor(item: UserPageCommitSummary) {
  return item.authorLabel || AUTHOR_LABELS[item.authorType] || '本人'
}

const STATUS_BADGE: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  added: { label: '新增', variant: 'default' },
  modified: { label: '修改', variant: 'secondary' },
  deleted: { label: '删除', variant: 'destructive' },
}

const selectedCommit = computed(
  () => commits.value.find((item) => item.commitId === selectedCommitId.value) ?? commits.value[0] ?? null,
)
const activeChange = computed(() => {
  const list = diffData.value?.changes ?? []
  return list.find((c) => c.path === selectedDiffPath.value) ?? list[0] ?? null
})

function formatTime(ts: number) {
  return new Date(ts).toLocaleString('zh-CN', { hour12: false })
}

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

let commitsRequestSeq = 0
let diffRequestSeq = 0

async function loadCommits() {
  const seq = ++commitsRequestSeq
  loading.value = true
  loadError.value = ''
  commits.value = []
  selectedCommitId.value = null
  diffData.value = null
  selectedDiffPath.value = null
  try {
    const result = await fetchMyUserPagesCommits({
      refName: scope.value === 'active' ? editor.activeRef.value : undefined,
      limit: 60,
    })
    if (seq !== commitsRequestSeq) return
    commits.value = result
    selectedCommitId.value = commits.value[0]?.commitId ?? null
  } catch (error) {
    if (seq !== commitsRequestSeq) return
    loadError.value = getUserErrorMessage(error, '加载版本历史失败')
  } finally {
    if (seq === commitsRequestSeq) loading.value = false
  }
}

async function loadDiff() {
  const seq = ++diffRequestSeq
  diffError.value = ''
  const target = selectedCommit.value
  if (!target) {
    diffData.value = null
    diffLoading.value = false
    return
  }
  const from =
    diffBase.value === 'published'
      ? (editor.publishedCommitId.value ?? '')
      : (target.parentCommitId ?? '')
  if (!from || from === target.commitId) {
    diffData.value = { fromCommitId: from || null, toCommitId: target.commitId, changes: [] }
    selectedDiffPath.value = null
    diffLoading.value = false
    return
  }
  diffLoading.value = true
  try {
    const result = await fetchMyUserPagesDiff(from, target.commitId)
    if (seq !== diffRequestSeq) return
    diffData.value = result
    selectedDiffPath.value = diffData.value.changes[0]?.path ?? null
  } catch (error) {
    if (seq !== diffRequestSeq) return
    diffError.value = getUserErrorMessage(error, '加载版本差异失败')
  } finally {
    if (seq === diffRequestSeq) diffLoading.value = false
  }
}

function confirmResetToCommit(commit: UserPageCommitSummary) {
  dialog.warning({
    title: `恢复到分支「${editor.activeRef.value}」`,
    content: `将当前分支「${editor.activeRef.value}」恢复为此版本，不影响当前线上页面。`,
    positiveText: '确认恢复',
    negativeText: '取消',
    onPositiveClick: async () => {
      const ok = await editor.resetActiveBranch({ targetCommitId: commit.commitId })
      if (ok) show.value = false
    },
  })
}

function confirmPublishCommit(commit: UserPageCommitSummary) {
  dialog.warning({
    title: '发布此历史版本',
    content: `将线上展示页切换为 ${formatTime(commit.createdAt)} 保存的版本。`,
    positiveText: '立即发布',
    negativeText: '取消',
    onPositiveClick: async () => {
      const ok = await editor.publishCommitOrRef({
        commitId: commit.commitId,
        message: `发布历史版本`,
      })
      if (ok) {
        await loadCommits()
      }
    },
  })
}

async function checkoutAsNewBranch(commit: UserPageCommitSummary) {
  const suggested = `from-${commit.commitId.slice(0, 8)}`
  if (editor.isDirty.value) {
    dialog.warning({
      title: '基于此版本新建分支',
      content: `当前分支「${editor.activeRef.value}」有未保存修改，切换到新分支「${suggested}」会丢弃未保存内容。`,
      positiveText: '丢弃并切换',
      negativeText: '取消',
      onPositiveClick: async () => {
        const ok = await editor.createBranch(suggested, { commitId: commit.commitId, switchTo: true })
        if (ok) show.value = false
      },
    })
    return
  }
  const ok = await editor.createBranch(suggested, { commitId: commit.commitId, switchTo: true })
  if (ok) show.value = false
}

watch(
  [show, scope],
  ([visible]) => {
    if (visible) void loadCommits()
  },
  { immediate: true },
)

watch([selectedCommit, diffBase, show], ([, , visible]) => {
  if (visible) void loadDiff()
})
</script>

<template>
  <Dialog v-model:open="show">
    <DialogContent class="max-w-[min(1120px,95vw)] h-[min(760px,88dvh)] p-0 flex flex-col gap-0 overflow-hidden">
      <DialogHeader class="p-4 border-b flex flex-row items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-3 min-w-0">
          <DialogTitle class="text-base flex items-center gap-2 shrink-0">
            <History class="size-4 text-primary" />
            <span>展示页版本历史</span>
          </DialogTitle>
          <ToggleGroup
            type="single"
            size="xs"
            :model-value="scope"
            aria-label="版本范围"
            @update:model-value="(val) => { if (val === 'all' || val === 'active') scope = val }"
          >
            <ToggleGroupItem value="all">全部分支</ToggleGroupItem>
            <ToggleGroupItem value="active">当前分支 ({{ editor.activeRef.value }})</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <DialogDescription class="sr-only">浏览展示页各分支的历史版本与文件变更，可预览、新建分支、恢复或发布。</DialogDescription>
      </DialogHeader>

      <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div class="min-h-0 overflow-y-auto border-b lg:border-b-0 lg:border-r p-3 space-y-2">
          <Spin :show="loading">
            <div
              v-if="loadError"
              class="flex flex-col items-center gap-2 py-8 text-sm text-destructive"
            >
              <span>{{ loadError }}</span>
              <Button
                size="xs"
                variant="outline"
                @click="loadCommits"
              >
                重试
              </Button>
            </div>

            <Empty
              v-else-if="!loading && !commits.length"
              description="暂无历史版本"
            />

            <div
              v-else
              class="space-y-1.5"
            >
              <button
                v-for="item in commits"
                :key="item.commitId"
                type="button"
                class="w-full text-left rounded-lg border p-2.5 transition-colors space-y-1.5"
                :class="
                  selectedCommit?.commitId === item.commitId
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-card hover:bg-muted/40'
                "
                @click="selectedCommitId = item.commitId"
              >
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-mono text-[11px] font-semibold text-foreground flex items-center gap-1">
                    <GitCommitHorizontal class="size-3.5 text-primary" />
                    {{ item.commitId.slice(0, 8) }}
                  </span>
                  <Badge
                    v-for="refName in item.refs"
                    :key="refName"
                    :variant="refName === 'published' ? 'default' : 'secondary'"
                    size="xs"
                    class="font-mono"
                  >
                    {{ refName === 'published' ? '线上' : refName }}
                  </Badge>
                  <Badge
                    variant="outline"
                    size="xs"
                    class="ml-auto"
                  >
                    {{ formatAuthor(item) }}
                  </Badge>
                </div>
                <div class="text-xs text-foreground truncate">{{ item.message || '更新展示页' }}</div>
                <div class="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                  <span class="flex items-center gap-1">
                    <Clock class="size-3" />
                    {{ formatTime(item.createdAt) }}
                  </span>
                  <span>{{ item.fileCount }} 文件 · {{ formatBytes(item.totalBytes) }}</span>
                </div>
              </button>
            </div>
          </Spin>
        </div>

        <div class="min-h-0 flex flex-col bg-muted/10">
          <template v-if="selectedCommit">
            <div class="px-4 py-3 border-b bg-card flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div class="flex items-center gap-2 min-w-0">
                <span class="font-mono text-xs font-semibold">{{ selectedCommit.commitId.slice(0, 12) }}</span>
                <ToggleGroup
                  type="single"
                  size="xs"
                  :model-value="diffBase"
                  aria-label="对比基线"
                  @update:model-value="(val) => { if (val === 'parent' || val === 'published') diffBase = val }"
                >
                  <ToggleGroupItem value="parent">对比上一版本</ToggleGroupItem>
                  <ToggleGroupItem
                    value="published"
                    :disabled="!editor.publishedCommitId.value"
                  >
                    对比线上版本
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                <Button
                  size="xs"
                  variant="outline"
                  :disabled="loading"
                  @click="editor.openPreview({ commitId: selectedCommit.commitId })"
                >
                  <ExternalLink class="size-3.5" />
                  预览
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  :disabled="loading || editor.isSaving.value"
                  @click="checkoutAsNewBranch(selectedCommit)"
                >
                  <GitBranch class="size-3.5" />
                  切出新分支
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  :disabled="loading || editor.isSaving.value || editor.versionConflict.value"
                  @click="confirmResetToCommit(selectedCommit)"
                >
                  <RotateCcw class="size-3.5" />
                  恢复到当前分支
                </Button>
                <Button
                  size="xs"
                  :disabled="loading || editor.isSaving.value || editor.versionConflict.value"
                  @click="confirmPublishCommit(selectedCommit)"
                >
                  <Upload class="size-3.5" />
                  发布此版本
                </Button>
              </div>
            </div>

            <div class="flex-1 min-h-0 flex flex-col overflow-hidden p-3 gap-3">
              <Spin :show="diffLoading">
                <div
                  v-if="diffError"
                  class="text-xs text-destructive py-4 text-center"
                >
                  {{ diffError }}
                </div>
                <Empty
                  v-else-if="!diffLoading && (!diffData || !diffData.changes.length)"
                  :description="
                    diffBase === 'published' && selectedCommit.commitId === editor.publishedCommitId.value
                      ? '与当前线上版本一致'
                      : !selectedCommit.parentCommitId && diffBase === 'parent'
                        ? '首个版本，无上一版本可对比'
                        : '与所选基准相比无变更'
                  "
                />
                <div
                  v-else
                  class="flex-1 min-h-0 flex flex-col gap-2.5 h-[min(560px,64dvh)]"
                >
                  <div class="flex items-center gap-1.5 flex-wrap shrink-0">
                    <button
                      v-for="change in diffData?.changes"
                      :key="change.path"
                      type="button"
                      class="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-mono transition-colors"
                      :class="
                        activeChange?.path === change.path
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      "
                      @click="selectedDiffPath = change.path"
                    >
                      <FileCode2 class="size-3.5" />
                      <span>{{ change.path }}</span>
                      <Badge
                        :variant="STATUS_BADGE[change.status]?.variant ?? 'outline'"
                        size="xs"
                      >
                        {{ STATUS_BADGE[change.status]?.label ?? change.status }}
                      </Badge>
                    </button>
                  </div>

                  <div
                    v-if="activeChange"
                    class="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-2 overflow-hidden"
                  >
                    <div class="min-h-0 flex flex-col rounded-md border border-border bg-card overflow-hidden">
                      <div class="px-2.5 py-1.5 border-b text-[11px] font-medium text-muted-foreground bg-muted/30 shrink-0">
                        变更前
                      </div>
                      <pre class="flex-1 min-h-0 overflow-auto p-2.5 text-[11px] font-mono leading-relaxed whitespace-pre-wrap break-all m-0">{{ activeChange.beforeContent ?? '（无内容）' }}</pre>
                    </div>
                    <div class="min-h-0 flex flex-col rounded-md border border-border bg-card overflow-hidden">
                      <div class="px-2.5 py-1.5 border-b text-[11px] font-medium text-muted-foreground bg-muted/30 shrink-0">
                        变更后
                      </div>
                      <pre class="flex-1 min-h-0 overflow-auto p-2.5 text-[11px] font-mono leading-relaxed whitespace-pre-wrap break-all m-0">{{ activeChange.afterContent ?? '（已删除）' }}</pre>
                    </div>
                  </div>
                </div>
              </Spin>
            </div>
          </template>
          <Empty
            v-else
            description="选择左侧版本查看详情与变更"
          />
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
