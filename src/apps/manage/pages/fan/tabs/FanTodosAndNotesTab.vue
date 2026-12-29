<script setup lang="ts">
import {
  ArrowRightCircle,
  BookmarkPlus,
  CalendarHeart,
  Check,
  ListTodo,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

import {
  convertFanMemoryToTodo,
  deleteFanMemory,
  deleteFanTodo,
  type FanAnniversaryItem,
  type FanDetailResponse,
  type FanMemoryItem,
  saveFanProfile,
  toggleFanTodo,
  updateFanMemory,
  upsertFanTodo,
} from '@/api/fanProfile'
import { broadcastFanProfileSync } from '@/shared/composables/useFanProfileSync'
import { getUserErrorMessage } from '@/shared/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Separator } from '@/shared/ui/separator'
import { SimpleTooltip } from '@/shared/ui/tooltip'

const props = withDefaults(
  defineProps<{
    detail: FanDetailResponse
    wide?: boolean
  }>(),
  {
    wide: false,
  },
)

const emit = defineEmits<{
  refreshed: [detail: FanDetailResponse]
  changed: []
  openBooklet: []
}>()

// 约定与待办
const newTodoText = ref('')
const newTodoDue = ref('')
const addingTodo = ref(false)
const editingTodoId = ref<string | null>(null)
const editingTodoText = ref('')
const editingTodoDue = ref('')

// 自定义纪念日
const newAnnTitle = ref('')
const newAnnDate = ref('')
const newAnnRepeat = ref(true)
const newAnnRemindDays = ref(3)
const savingAnn = ref(false)

// 记忆搜索与行内编辑
const memoryKeyword = ref('')
const editingMemId = ref<string | null>(null)
const editingMemContent = ref('')

const filteredMemories = computed(() => {
  const kw = memoryKeyword.value.trim().toLowerCase()
  if (!kw) return props.detail.memories
  return props.detail.memories.filter(
    (m) => m.content.toLowerCase().includes(kw) || (m.context ?? '').toLowerCase().includes(kw),
  )
})

async function handleAddTodo() {
  const content = newTodoText.value.trim()
  if (!content || addingTodo.value) return
  addingTodo.value = true
  try {
    const res = await upsertFanTodo({
      oUId: props.detail.canonicalOUId,
      uId: props.detail.uId ?? undefined,
      latestKnownName: props.detail.latestKnownName || undefined,
      content,
      dueDate: newTodoDue.value || null,
    })
    if (res.code === 200 && res.data) {
      props.detail.todos.unshift(res.data)
      newTodoText.value = ''
      newTodoDue.value = ''
      emit('changed')
      broadcastFanProfileSync('updated', props.detail.canonicalOUId)
      toast.success('已添加待办约定')
    } else {
      toast.error(getUserErrorMessage(res.message, '添加失败'))
    }
  } finally {
    addingTodo.value = false
  }
}

async function handleToggleTodo(todoId: string, done: boolean) {
  const res = await toggleFanTodo({
    oUId: props.detail.canonicalOUId,
    todoId,
    done,
  })
  if (res.code === 200 && res.data) {
    const idx = props.detail.todos.findIndex((t) => t.id === todoId)
    if (idx >= 0) props.detail.todos[idx] = res.data
    emit('changed')
    broadcastFanProfileSync('updated', props.detail.canonicalOUId)
  }
}

function startEditTodo(id: string, content: string, dueDate?: string | null) {
  editingTodoId.value = id
  editingTodoText.value = content
  editingTodoDue.value = dueDate ? dueDate.slice(0, 10) : ''
}

async function saveEditTodo() {
  if (!editingTodoId.value || !editingTodoText.value.trim()) return
  const res = await upsertFanTodo({
    oUId: props.detail.canonicalOUId,
    todoId: editingTodoId.value,
    content: editingTodoText.value.trim(),
    dueDate: editingTodoDue.value || null,
  })
  if (res.code === 200 && res.data) {
    const idx = props.detail.todos.findIndex((t) => t.id === editingTodoId.value)
    if (idx >= 0) props.detail.todos[idx] = res.data
    editingTodoId.value = null
    emit('changed')
    broadcastFanProfileSync('updated', props.detail.canonicalOUId)
    toast.success('待办已更新')
  }
}

async function handleDeleteTodo(todoId: string) {
  const res = await deleteFanTodo({ oUId: props.detail.canonicalOUId, todoId })
  if (res.code === 200 && res.data) {
    props.detail.todos = props.detail.todos.filter((t) => t.id !== todoId)
    emit('changed')
    broadcastFanProfileSync('updated', props.detail.canonicalOUId)
    toast.success('已删除待办')
  }
}

async function persistAnniversaries(nextList: FanAnniversaryItem[]) {
  savingAnn.value = true
  try {
    const res = await saveFanProfile({
      oUId: props.detail.canonicalOUId,
      uId: props.detail.uId ?? undefined,
      anniversaries: nextList,
    })
    if (res.code === 200 && res.data) {
      emit('refreshed', res.data)
      broadcastFanProfileSync('updated', res.data.canonicalOUId)
    } else {
      toast.error(getUserErrorMessage(res.message, '保存纪念日失败'))
    }
  } finally {
    savingAnn.value = false
  }
}

async function handleAddAnniversary() {
  const date = newAnnDate.value.trim()
  if (!date) {
    toast.warning('请选择纪念日日期')
    return
  }
  const next: FanAnniversaryItem[] = [
    ...props.detail.anniversaries.map((a) => ({ ...a, date: a.date.slice(0, 10) })),
    {
      id: `ann_${Date.now().toString(36)}`,
      title: newAnnTitle.value.trim() || '纪念日',
      date,
      repeatYearly: newAnnRepeat.value,
      remindDaysBefore: Math.max(0, Math.min(60, newAnnRemindDays.value || 3)),
    },
  ]
  newAnnTitle.value = ''
  newAnnDate.value = ''
  await persistAnniversaries(next)
  toast.success('已添加纪念日')
}

async function handleRemoveAnniversary(id: string) {
  const next = props.detail.anniversaries
    .filter((a) => a.id !== id)
    .map((a) => ({ ...a, date: a.date.slice(0, 10) }))
  await persistAnniversaries(next)
  toast.success('已删除纪念日')
}

function startEditMemory(m: FanMemoryItem) {
  editingMemId.value = m.id
  editingMemContent.value = m.content
}

async function saveEditMemory() {
  if (!editingMemId.value || !editingMemContent.value.trim()) return
  const res = await updateFanMemory({
    oUId: props.detail.canonicalOUId,
    memoryId: editingMemId.value,
    content: editingMemContent.value.trim(),
  })
  if (res.code === 200 && res.data) {
    const idx = props.detail.memories.findIndex((m) => m.id === editingMemId.value)
    if (idx >= 0) props.detail.memories[idx] = res.data
    editingMemId.value = null
    toast.success('记录已更新')
  }
}

async function handleConvertMemoryToTodo(memoryId: string) {
  const res = await convertFanMemoryToTodo({
    oUId: props.detail.canonicalOUId,
    memoryId,
  })
  if (res.code === 200 && res.data) {
    props.detail.todos.unshift(res.data)
    emit('changed')
    broadcastFanProfileSync('updated', props.detail.canonicalOUId)
    toast.success('已转为待办事项')
  }
}

async function handleDeleteMemory(memoryId: string) {
  const res = await deleteFanMemory({ oUId: props.detail.canonicalOUId, memoryId })
  if (res.code === 200 && res.data) {
    props.detail.memories = props.detail.memories.filter((m) => m.id !== memoryId)
    emit('changed')
    broadcastFanProfileSync('updated', props.detail.canonicalOUId)
    toast.success('已移除记录')
  }
}

function formatDate(iso?: string | null) {
  if (!iso) return '-'
  return iso.replace('T', ' ').slice(0, 16)
}
</script>

<template>
  <div
    class="p-4"
    :class="wide ? 'grid grid-cols-1 xl:grid-cols-2 gap-5 items-start' : 'space-y-4'"
  >
    <div class="space-y-4 min-w-0">
    <!-- 约定与待办 -->
    <div class="space-y-2.5 rounded-lg border border-border bg-card p-3">
      <div class="flex-between gap-2">
        <div class="text-xs font-semibold text-foreground flex items-center gap-1.5">
          <ListTodo class="size-3.5 text-primary" />
          约定与待办（未完 {{ detail.todos.filter((t) => !t.done).length }} / 共 {{ detail.todos.length }}）
        </div>
      </div>

      <div class="space-y-1.5">
        <Input
          v-model="newTodoText"
          placeholder="记录答应过的事（如：学唱《晴天》、寄舰长明信片）"
          @keyup.enter.prevent="handleAddTodo"
        />
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="flex items-center gap-1.5">
            <span class="text-[11px] text-muted-foreground shrink-0">截止</span>
            <Input
              v-model="newTodoDue"
              type="date"
              class="w-36"
            />
          </div>
          <Button
            variant="secondary"
            :disabled="addingTodo || !newTodoText.trim()"
            @click="handleAddTodo"
          >
            <Plus class="size-3.5 mr-1" />
            添加待办
          </Button>
        </div>
      </div>

      <div
        v-if="detail.todos.length > 0"
        class="space-y-1.5 pt-1"
      >
        <div
          v-for="todo in detail.todos"
          :key="todo.id"
          class="rounded-md border border-border px-2.5 py-2 flex items-start gap-2 text-xs"
          :class="todo.done ? 'bg-muted/30 opacity-65' : 'bg-background'"
        >
          <Checkbox
            class="mt-0.5"
            :model-value="todo.done"
            @update:model-value="handleToggleTodo(todo.id, Boolean($event))"
          />

          <template v-if="editingTodoId === todo.id">
            <div class="flex-1 min-w-0 space-y-1.5">
              <Input
                v-model="editingTodoText"
                @keyup.enter.prevent="saveEditTodo"
              />
              <div class="flex flex-wrap items-center justify-between gap-1.5">
                <Input
                  v-model="editingTodoDue"
                  type="date"
                  class="w-36"
                />
                <div class="flex items-center gap-1">
                  <Button
                    size="xs"
                    @click="saveEditTodo"
                  >
                    <Check class="size-3 mr-1" />
                    保存
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    @click="editingTodoId = null"
                  >
                    取消
                  </Button>
                </div>
              </div>
            </div>
          </template>
          <template v-else>
            <div class="flex-1 min-w-0 space-y-0.5">
              <p
                class="wrap-anywhere"
                :class="todo.done ? 'line-through text-muted-foreground' : 'text-foreground font-medium'"
              >
                {{ todo.content }}
              </p>
              <div class="text-[11px] text-muted-foreground tabular-nums flex items-center gap-2">
                <span v-if="todo.dueDate">截止 {{ todo.dueDate.slice(0, 10) }}</span>
                <span>创建于 {{ formatDate(todo.createdAt) }}</span>
              </div>
            </div>
            <div class="flex items-center gap-0.5 shrink-0">
              <SimpleTooltip content="编辑待办">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="编辑待办"
                  class="text-muted-foreground hover:text-foreground"
                  @click="startEditTodo(todo.id, todo.content, todo.dueDate)"
                >
                  <Pencil class="size-3" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="删除待办">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="删除待办"
                  class="text-muted-foreground hover:text-destructive"
                  @click="handleDeleteTodo(todo.id)"
                >
                  <Trash2 class="size-3" />
                </Button>
              </SimpleTooltip>
            </div>
          </template>
        </div>
      </div>
      <Empty
        v-else
        description="暂无约定与待办，底部输入栏勾选「记待办」也可快速录入"
      />
    </div>

    <!-- 自定义纪念日（支持提前提醒天数） -->
    <div class="space-y-2.5 rounded-lg border border-border bg-card p-3">
      <div class="text-xs font-semibold flex items-center gap-1.5">
        <CalendarHeart class="size-3.5 text-primary" />
        纪念日提醒（{{ detail.anniversaries.length }}）
      </div>

      <div
        v-if="detail.anniversaries.length > 0"
        class="space-y-1.5"
      >
        <div
          v-for="ann in detail.anniversaries"
          :key="ann.id"
          class="rounded-md border border-border bg-background px-2.5 py-1.5 flex-between gap-2 text-xs"
        >
          <div class="flex items-center gap-2 min-w-0 flex-wrap">
            <span class="font-medium truncate">{{ ann.title }}</span>
            <span class="text-[11px] text-muted-foreground tabular-nums">{{ ann.date.slice(0, 10) }}</span>
            <Badge
              v-if="ann.repeatYearly"
              variant="secondary"
              class="text-[10px]"
            >
              每年 · 提前 {{ ann.remindDaysBefore ?? 3 }} 天提醒
            </Badge>
          </div>
          <SimpleTooltip content="删除纪念日">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="删除纪念日"
              class="text-muted-foreground hover:text-destructive shrink-0"
              :disabled="savingAnn"
              @click="handleRemoveAnniversary(ann.id)"
            >
              <Trash2 class="size-3" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      <div class="space-y-1.5">
        <Input
          v-model="newAnnTitle"
          placeholder="纪念日名称（如：初见 / 16级灯牌）"
        />
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <Input
              v-model="newAnnDate"
              type="date"
              class="w-36"
            />
            <SimpleTooltip content="提前提醒天数">
              <div class="flex items-center gap-1 shrink-0">
                <span class="text-[11px] text-muted-foreground whitespace-nowrap">提前</span>
                <div class="w-16">
                  <NumberField
                    v-model="newAnnRemindDays"
                    :min="0"
                    :max="60"
                    :show-buttons="false"
                  />
                </div>
                <span class="text-[11px] text-muted-foreground whitespace-nowrap">天</span>
              </div>
            </SimpleTooltip>
            <label class="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer whitespace-nowrap shrink-0 select-none">
              <Checkbox
                :model-value="newAnnRepeat"
                @update:model-value="newAnnRepeat = Boolean($event)"
              />
              <span>每年</span>
            </label>
          </div>
          <Button
            variant="secondary"
            class="shrink-0"
            :disabled="savingAnn"
            @click="handleAddAnniversary"
          >
            <Plus class="size-3.5 mr-1" />
            添加
          </Button>
        </div>
      </div>
    </div>
    </div>

    <div class="space-y-4 min-w-0">
    <!-- 关系记录 / 记忆片段（支持搜索、编辑、一键转待办） -->
    <div class="space-y-2.5">
      <div class="flex-between gap-2 flex-wrap">
        <div class="text-xs font-semibold text-foreground flex items-center gap-1.5">
          <BookmarkPlus class="size-3.5 text-brand" />
          关系手记 / 名场面（{{ detail.memories.length }}）
        </div>
        <div
          v-if="detail.memories.length > 2"
          class="relative w-44"
        >
          <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            v-model="memoryKeyword"
            class="pl-8"
            placeholder="搜索记录..."
          />
        </div>
      </div>

      <div
        v-if="filteredMemories.length > 0"
        class="space-y-1.5"
      >
        <div
          v-for="m in filteredMemories"
          :key="m.id"
          class="rounded-md border border-border bg-card p-2.5 flex items-start justify-between gap-2"
        >
          <template v-if="editingMemId === m.id">
            <div class="flex-1 min-w-0 flex gap-1.5 items-center">
              <Input
                v-model="editingMemContent"
                @keyup.enter.prevent="saveEditMemory"
              />
              <Button
                size="xs"
                @click="saveEditMemory"
              >
                保存
              </Button>
              <Button
                size="xs"
                variant="ghost"
                @click="editingMemId = null"
              >
                取消
              </Button>
            </div>
          </template>
          <template v-else>
            <div class="min-w-0 space-y-0.5 flex-1">
              <p class="text-xs text-foreground wrap-anywhere">{{ m.content }}</p>
              <div class="text-[11px] text-muted-foreground tabular-nums">
                {{ formatDate(m.createdAt) }}
                <span v-if="m.context"> · {{ m.context }}</span>
              </div>
            </div>
            <div class="flex items-center gap-0.5 shrink-0">
              <SimpleTooltip content="转为待办事项">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="转为待办事项"
                  class="text-muted-foreground hover:text-primary"
                  @click="handleConvertMemoryToTodo(m.id)"
                >
                  <ArrowRightCircle class="size-3.5" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="编辑记录">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="编辑记录"
                  class="text-muted-foreground hover:text-foreground"
                  @click="startEditMemory(m)"
                >
                  <Pencil class="size-3" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="删除记录">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="删除记录"
                  class="text-muted-foreground hover:text-destructive"
                  @click="handleDeleteMemory(m.id)"
                >
                  <Trash2 class="size-3" />
                </Button>
              </SimpleTooltip>
            </div>
          </template>
        </div>
      </div>
      <Empty
        v-else
        description="暂无手记记录，可在下方常驻输入栏随手回车记录"
      />
    </div>

    <!-- 自动里程碑 -->
    <template v-if="detail.milestones && detail.milestones.length > 0">
      <Separator />
      <div class="space-y-2">
        <div class="flex-between">
          <div class="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <Sparkles class="size-3.5 text-primary" />
            一起经历的事（{{ detail.milestones.length }}）
          </div>
          <Button
            size="xs"
            variant="ghost"
            @click="emit('openBooklet')"
          >
            生成纪念手册 →
          </Button>
        </div>
        <div class="border-l-2 border-primary/30 pl-3 space-y-2">
          <div
            v-for="ms in detail.milestones"
            :key="ms.key"
            class="relative text-xs"
          >
            <span class="absolute -left-[17px] top-1.5 size-2 rounded-full bg-primary" />
            <div class="flex-between gap-2">
              <span class="font-medium text-foreground">{{ ms.title }}</span>
              <span class="text-[11px] text-muted-foreground tabular-nums shrink-0">{{ ms.date.slice(0, 10) }}</span>
            </div>
            <p class="text-[11px] text-muted-foreground">{{ ms.detail }}</p>
          </div>
        </div>
      </div>
    </template>
    </div>
  </div>
</template>
