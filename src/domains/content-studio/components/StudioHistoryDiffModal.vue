<script setup lang="ts">
import {
  CheckCircle2,
  ExternalLink,
  FileDiff,
  GitBranch,
  History,
  Loader2,
  RotateCcw,
  Upload,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import {
  fetchStudioCommits,
  fetchStudioDiff,
  type ContentRepoCommitSummaryDto,
  type ContentRepoDiffDto,
  type ContentRepoType,
} from '@/domains/content-studio/api'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { getUserErrorMessage, useDialog } from '@/shared/utils'

const props = withDefaults(
  defineProps<{
    repoType: ContentRepoType
    repoKey?: string
    activeRef: string
    publishedCommitId: string | null
    isDirty?: boolean
    title?: string
    showPreview?: boolean
  }>(),
  {
    repoKey: 'default',
    isDirty: false,
    title: '版本历史',
    showPreview: true,
  },
)

const emit = defineEmits<{
  (event: 'restore', commitId: string): void
  (event: 'publish', commitId: string): void
  (event: 'checkout', payload: { name: string; commitId: string }): void
  (event: 'preview', commitId: string): void
}>()

const show = defineModel<boolean>('show', { required: true })
const dialog = useDialog()

const scope = ref<'all' | 'active'>('all')
const diffBase = ref<'parent' | 'published'>('parent')
const loading = ref(false)
const loadError = ref('')
const commits = ref<ContentRepoCommitSummaryDto[]>([])
const selectedCommitId = ref<string | null>(null)
const diffLoading = ref(false)
const diffError = ref('')
const diffData = ref<ContentRepoDiffDto | null>(null)
const selectedDiffPath = ref<string | null>(null)

let commitsSeq = 0
let diffSeq = 0

const selectedCommit = computed(
  () => commits.value.find((c) => c.commitId === selectedCommitId.value) ?? commits.value[0] ?? null,
)
const activeDiffChange = computed(() => {
  const list = diffData.value?.changes ?? []
  return list.find((c) => c.path === selectedDiffPath.value) ?? list[0] ?? null
})

const AUTHOR_LABELS: Record<string, string> = {
  user: '本人',
  human: '本人',
  ai: '站内 AI',
  api: '开放 API',
  api_key: '开放 API',
  migration: '历史迁移',
}

function formatAuthor(commit: ContentRepoCommitSummaryDto) {
  return commit.authorLabel || AUTHOR_LABELS[commit.authorType] || '本人'
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleString('zh-CN', { hour12: false })
}

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

async function loadCommits() {
  const seq = ++commitsSeq
  loading.value = true
  loadError.value = ''
  commits.value = []
  selectedCommitId.value = null
  diffData.value = null
  selectedDiffPath.value = null
  try {
    const result = await fetchStudioCommits(props.repoType, props.repoKey, {
      refName: scope.value === 'active' ? props.activeRef : undefined,
      limit: 60,
    })
    if (seq !== commitsSeq) return
    commits.value = result
    selectedCommitId.value = commits.value[0]?.commitId ?? null
  } catch (error) {
    if (seq !== commitsSeq) return
    loadError.value = getUserErrorMessage(error, '加载版本历史失败')
  } finally {
    if (seq === commitsSeq) loading.value = false
  }
}

async function loadDiff() {
  const seq = ++diffSeq
  diffError.value = ''
  const target = selectedCommit.value
  if (!target) {
    diffData.value = null
    diffLoading.value = false
    return
  }
  const from =
    diffBase.value === 'published' ? (props.publishedCommitId ?? '') : (target.parentCommitId ?? '')
  if (!from || from === target.commitId) {
    diffData.value = { fromCommitId: from || null, toCommitId: target.commitId, changes: [] }
    selectedDiffPath.value = null
    diffLoading.value = false
    return
  }
  diffLoading.value = true
  try {
    const result = await fetchStudioDiff(props.repoType, props.repoKey, from, target.commitId)
    if (seq !== diffSeq) return
    diffData.value = result
    selectedDiffPath.value = diffData.value.changes[0]?.path ?? null
  } catch (error) {
    if (seq !== diffSeq) return
    diffError.value = getUserErrorMessage(error, '加载版本差异失败')
  } finally {
    if (seq === diffSeq) diffLoading.value = false
  }
}

function confirmRestore(commit: ContentRepoCommitSummaryDto) {
  dialog.warning({
    title: `恢复到分支「${props.activeRef}」`,
    content: `将当前分支「${props.activeRef}」恢复为此版本，不影响当前线上版本。`,
    positiveText: '确认恢复',
    negativeText: '取消',
    onPositiveClick: () => {
      emit('restore', commit.commitId)
      show.value = false
    },
  })
}

function confirmPublish(commit: ContentRepoCommitSummaryDto) {
  dialog.warning({
    title: '发布此历史版本',
    content: `将线上版本切换为 ${formatTime(commit.createdAt)} 保存的版本。`,
    positiveText: '立即发布',
    negativeText: '取消',
    onPositiveClick: () => {
      emit('publish', commit.commitId)
      show.value = false
    },
  })
}

function confirmCheckout(commit: ContentRepoCommitSummaryDto) {
  const name = `from-${commit.commitId.slice(0, 8)}`
  if (props.isDirty) {
    dialog.warning({
      title: '基于此版本新建分支',
      content: `当前分支「${props.activeRef}」有未保存修改，切换到新分支「${name}」会丢弃未保存内容。`,
      positiveText: '丢弃并切换',
      negativeText: '取消',
      onPositiveClick: () => {
        emit('checkout', { name, commitId: commit.commitId })
        show.value = false
      },
    })
    return
  }
  emit('checkout', { name, commitId: commit.commitId })
  show.value = false
}

watch(
  [show, scope, () => props.repoType, () => props.repoKey],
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
    <DialogContent class="max-w-[min(1080px,95vw)] h-[min(740px,88dvh)] p-0 flex flex-col gap-0 overflow-hidden">
      <DialogHeader class="p-4 border-b flex flex-row items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-3 min-w-0">
          <DialogTitle class="text-base flex items-center gap-2 shrink-0">
            <History class="size-4 text-primary" />
            <span>{{ title }}</span>
          </DialogTitle>
          <ToggleGroup
            type="single"
            size="xs"
            :model-value="scope"
            aria-label="提交范围"
            @update:model-value="(val) => { if (val === 'all' || val === 'active') scope = val }"
          >
            <ToggleGroupItem value="all">全部分支</ToggleGroupItem>
            <ToggleGroupItem value="active">当前分支 ({{ activeRef }})</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </DialogHeader>

      <div class="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[300px_1fr] overflow-hidden">
        <ScrollArea class="border-r min-h-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
          <div class="p-3 space-y-2">
            <div
              v-if="loading"
              class="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground"
            >
              <Loader2 class="size-4 animate-spin" />
              <span>正在加载版本历史...</span>
            </div>
            <div
              v-else-if="loadError"
              class="py-10 text-center space-y-2"
            >
              <p class="text-xs text-destructive">{{ loadError }}</p>
              <Button
                variant="outline"
                size="xs"
                @click="loadCommits"
              >
                重试
              </Button>
            </div>
            <div
              v-else-if="!commits.length"
              class="py-12 text-center text-xs text-muted-foreground"
            >
              暂无历史版本
            </div>
            <button
              v-for="commit in commits"
              v-else
              :key="commit.commitId"
              type="button"
              class="w-full text-left rounded-md border p-2.5 transition-colors space-y-1.5"
              :class="
                selectedCommit?.commitId === commit.commitId
                  ? 'border-primary bg-primary/5'
                  : 'border-border/70 bg-card/50 hover:bg-accent/50'
              "
              @click="selectedCommitId = commit.commitId"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono text-[11px] font-medium text-foreground">
                  {{ commit.commitId.slice(0, 8) }}
                </span>
                <span class="text-[11px] text-muted-foreground tabular-nums">
                  {{ formatBytes(commit.totalBytes) }}
                </span>
              </div>
              <p class="text-xs font-medium text-foreground line-clamp-2">
                {{ commit.message || '保存更新' }}
              </p>
              <div class="flex items-center flex-wrap gap-1">
                <Badge
                  v-for="refName in commit.refs"
                  :key="refName"
                  :variant="refName === 'published' ? 'default' : 'secondary'"
                  class="text-[10px] px-1.5 py-0 font-mono"
                >
                  {{ refName === 'published' ? '线上' : refName }}
                </Badge>
              </div>
              <div class="text-[11px] text-muted-foreground flex items-center justify-between gap-2">
                <span class="truncate">{{ formatAuthor(commit) }}</span>
                <span class="shrink-0 tabular-nums">{{ formatTime(commit.createdAt) }}</span>
              </div>
            </button>
          </div>
        </ScrollArea>

        <div class="flex flex-col min-h-0 overflow-hidden">
          <template v-if="selectedCommit">
            <div class="px-4 py-3 border-b bg-muted/20 flex items-center justify-between gap-3 flex-wrap shrink-0">
              <div class="space-y-0.5 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-mono text-xs font-semibold">{{ selectedCommit.commitId.slice(0, 12) }}</span>
                  <span class="text-xs text-muted-foreground">{{ selectedCommit.fileCount }} 个文件</span>
                  <Badge
                    v-if="selectedCommit.commitId === publishedCommitId"
                    variant="default"
                    class="text-[10px] gap-1"
                  >
                    <CheckCircle2 class="size-3" />
                    当前线上
                  </Badge>
                </div>
                <p class="text-xs text-muted-foreground truncate">
                  {{ selectedCommit.message || '保存更新' }} · {{ formatTime(selectedCommit.createdAt) }}
                </p>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                <Button
                  v-if="showPreview"
                  variant="outline"
                  size="xs"
                  :disabled="loading"
                  @click="emit('preview', selectedCommit.commitId)"
                >
                  <ExternalLink class="size-3.5 mr-1" />
                  预览
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  :disabled="loading"
                  @click="confirmCheckout(selectedCommit)"
                >
                  <GitBranch class="size-3.5 mr-1" />
                  切出新分支
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  :disabled="loading"
                  @click="confirmRestore(selectedCommit)"
                >
                  <RotateCcw class="size-3.5 mr-1" />
                  恢复到当前分支
                </Button>
                <Button
                  v-if="selectedCommit.commitId !== publishedCommitId"
                  size="xs"
                  :disabled="loading"
                  @click="confirmPublish(selectedCommit)"
                >
                  <Upload class="size-3.5 mr-1" />
                  发布此版本
                </Button>
              </div>
            </div>

            <div class="px-4 py-2 border-b flex items-center justify-between gap-2 shrink-0">
              <div class="flex items-center gap-2 text-xs font-medium">
                <FileDiff class="size-3.5 text-muted-foreground" />
                <span>文件变更（{{ diffData?.changes.length ?? 0 }} 项）</span>
              </div>
              <ToggleGroup
                type="single"
                size="xs"
                :model-value="diffBase"
                aria-label="对比基准"
                @update:model-value="(val) => { if (val === 'parent' || val === 'published') diffBase = val }"
              >
                <ToggleGroupItem value="parent">对比上一版本</ToggleGroupItem>
                <ToggleGroupItem
                  value="published"
                  :disabled="!publishedCommitId"
                >
                  对比线上版本
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div
                v-if="diffLoading"
                class="flex-1 flex items-center justify-center gap-2 text-xs text-muted-foreground"
              >
                <Loader2 class="size-4 animate-spin" />
                <span>正在计算差异...</span>
              </div>
              <div
                v-else-if="diffError"
                class="flex-1 flex items-center justify-center text-xs text-destructive px-4"
              >
                {{ diffError }}
              </div>
              <div
                v-else-if="!diffData?.changes.length"
                class="flex-1 flex items-center justify-center text-xs text-muted-foreground"
              >
                {{
                  diffBase === 'published' && selectedCommit.commitId === publishedCommitId
                    ? '与当前线上版本一致'
                    : !selectedCommit.parentCommitId && diffBase === 'parent'
                      ? '首个版本，无上一版本可对比'
                      : '与所选基准相比无变更'
                }}
              </div>
              <template v-else>
                <div class="px-4 py-2 border-b flex items-center gap-1.5 flex-wrap shrink-0 bg-muted/10">
                  <Button
                    v-for="change in diffData.changes"
                    :key="change.path"
                    :variant="activeDiffChange?.path === change.path ? 'secondary' : 'ghost'"
                    size="xs"
                    class="font-mono text-[11px] gap-1.5"
                    @click="selectedDiffPath = change.path"
                  >
                    <span
                      class="size-1.5 rounded-full"
                      :class="
                        change.status === 'added'
                          ? 'bg-emerald-500'
                          : change.status === 'deleted'
                            ? 'bg-destructive'
                            : 'bg-amber-500'
                      "
                    />
                    {{ change.path }}
                  </Button>
                </div>
                <div
                  v-if="activeDiffChange"
                  class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x overflow-hidden"
                >
                  <div class="flex flex-col min-h-0 overflow-hidden">
                    <div class="px-3 py-1.5 text-[11px] font-medium text-muted-foreground border-b bg-muted/20 shrink-0">
                      变更前
                    </div>
                    <ScrollArea class="flex-1 min-h-0">
                      <pre class="p-3 text-[11px] leading-relaxed font-mono whitespace-pre-wrap break-all text-muted-foreground">{{ activeDiffChange.beforeContent ?? '（无内容）' }}</pre>
                    </ScrollArea>
                  </div>
                  <div class="flex flex-col min-h-0 overflow-hidden">
                    <div class="px-3 py-1.5 text-[11px] font-medium text-muted-foreground border-b bg-muted/20 shrink-0">
                      变更后
                    </div>
                    <ScrollArea class="flex-1 min-h-0">
                      <pre class="p-3 text-[11px] leading-relaxed font-mono whitespace-pre-wrap break-all text-foreground">{{ activeDiffChange.afterContent ?? '（已删除）' }}</pre>
                    </ScrollArea>
                  </div>
                </div>
              </template>
            </div>
          </template>
          <div
            v-else
            class="flex-1 flex items-center justify-center text-xs text-muted-foreground"
          >
            选择左侧版本查看详情与变更
          </div>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
