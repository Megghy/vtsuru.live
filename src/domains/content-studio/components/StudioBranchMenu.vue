<script setup lang="ts">
import { Check, ExternalLink, GitBranch, History, Plus, Trash2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import type { ContentRepoRefDto } from '@/domains/content-studio/api'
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
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { useDialog } from '@/shared/utils'

const BRANCH_NAME_RE = /^[a-z0-9](?:[a-z0-9/_-]{0,62}[a-z0-9])?$/

const props = withDefaults(
  defineProps<{
    activeRef: string
    activeCommitId: string | null
    publishedCommitId: string | null
    refs: ContentRepoRefDto[]
    isDirty?: boolean
    disabled?: boolean
    showHistoryAction?: boolean
    showPreviewAction?: boolean
  }>(),
  {
    isDirty: false,
    disabled: false,
    showHistoryAction: true,
    showPreviewAction: true,
  },
)

const emit = defineEmits<{
  (event: 'switch', refName: string): void
  (event: 'create', name: string): void
  (event: 'delete', name: string): void
  (event: 'preview', refName: string): void
  (event: 'open-history'): void
}>()

const dialog = useDialog()
const createOpen = ref(false)
const newBranchName = ref('')

const editableRefs = computed(() => {
  const list = props.refs.filter((item) => item.name !== 'published')
  if (!list.some((item) => item.name === props.activeRef)) {
    return [
      {
        name: props.activeRef,
        commitId: props.activeCommitId ?? '',
        updatedAt: Date.now(),
        isProtected: false,
        message: '',
        authorType: 'user',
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
  if (props.refs.some((item) => item.name === name)) return '该分支名已存在'
  return ''
})

function handleSelect(name: string) {
  if (name === props.activeRef) return
  if (!props.isDirty) {
    emit('switch', name)
    return
  }
  dialog.warning({
    title: '切换分支',
    content: `当前分支「${props.activeRef}」有未保存修改，切换至「${name}」会丢弃未保存内容。`,
    positiveText: '丢弃并切换',
    negativeText: '取消',
    onPositiveClick: () => emit('switch', name),
  })
}

function openCreate() {
  newBranchName.value = ''
  createOpen.value = true
}

function submitCreate() {
  const name = newBranchName.value.trim()
  if (!name || branchNameError.value) return
  if (props.isDirty) {
    dialog.warning({
      title: `新建并切换至「${name}」`,
      content: `当前分支「${props.activeRef}」有未保存修改，新分支将基于已保存的最新版本创建，切换后会丢弃未保存内容。`,
      positiveText: '丢弃并创建',
      negativeText: '取消',
      onPositiveClick: () => {
        createOpen.value = false
        emit('create', name)
      },
    })
    return
  }
  createOpen.value = false
  emit('create', name)
}

function confirmDelete(name: string) {
  const currentDirty = name === props.activeRef && props.isDirty
  dialog.error({
    title: `删除分支「${name}」`,
    content: currentDirty
      ? '删除当前分支会丢弃未保存修改并切回默认草稿，历史版本记录仍会保留。'
      : '删除分支后，历史版本记录仍会保留。',
    positiveText: '确认删除',
    negativeText: '取消',
    onPositiveClick: () => emit('delete', name),
  })
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        variant="outline"
        size="xs"
        class="gap-1.5 max-w-[160px]"
        :disabled="disabled"
        aria-label="切换分支"
      >
        <GitBranch class="size-3.5 text-primary shrink-0" />
        <span class="truncate font-mono text-xs">{{ activeRef }}</span>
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
          class="flex-1 min-w-0 justify-between gap-2"
          @select="handleSelect(item.name)"
        >
          <span class="flex items-center gap-1.5 min-w-0">
            <Check
              class="size-3.5 shrink-0"
              :class="item.name === activeRef ? 'opacity-100 text-primary' : 'opacity-0'"
            />
            <span class="truncate font-mono text-xs">{{ item.name }}</span>
          </span>
          <Badge
            v-if="item.commitId && item.commitId === publishedCommitId"
            variant="secondary"
            class="text-[10px] px-1 py-0 shrink-0"
          >
            线上
          </Badge>
        </DropdownMenuItem>
        <Button
          v-if="showPreviewAction && item.commitId"
          variant="ghost"
          size="icon-xs"
          aria-label="预览分支"
          @click.stop="emit('preview', item.name)"
        >
          <ExternalLink class="size-3" />
        </Button>
        <Button
          v-if="item.name !== 'draft'"
          variant="ghost"
          size="icon-xs"
          class="text-destructive hover:text-destructive"
          aria-label="删除分支"
          @click.stop="confirmDelete(item.name)"
        >
          <Trash2 class="size-3" />
        </Button>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem @select="openCreate">
        <Plus class="size-3.5 mr-2" />
        <span>新建分支</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        v-if="showHistoryAction"
        @select="emit('open-history')"
      >
        <History class="size-3.5 mr-2" />
        <span>版本历史</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>

  <Dialog v-model:open="createOpen">
    <DialogContent class="max-w-md">
      <DialogHeader>
        <DialogTitle>新建分支</DialogTitle>
        <DialogDescription>
          基于「{{ activeRef }}」创建新分支，不影响当前线上版本。
        </DialogDescription>
      </DialogHeader>
      <div class="py-1">
        <FormField
          label="分支名称"
          :error="branchNameError"
        >
          <Input
            v-model="newBranchName"
            placeholder="例如：anniversary 或 theme/dark"
            @keydown.enter.prevent="submitCreate"
          />
        </FormField>
      </div>
      <DialogFooter>
        <Button
          variant="outline"
          @click="createOpen = false"
        >
          取消
        </Button>
        <Button
          :disabled="!newBranchName.trim() || Boolean(branchNameError)"
          @click="submitCreate"
        >
          创建并切换
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
