import { unwrapOk } from '@vtsuru/api'
import {
  type FanAnniversaryItem,
  type FanDetailResponse,
  type FanMemoryItem,
} from '@vtsuru/api/generated'
import {
  postApiFanProfileMemoryDelete,
  postApiFanProfileMemoryToTodo,
  postApiFanProfileMemoryUpdate,
  postApiFanProfileSave,
  postApiFanProfileTodoDelete,
  postApiFanProfileTodoToggle,
  postApiFanProfileTodoUpsert,
} from '@vtsuru/api/generated/fan-profile'
import {
  Badge,
  Button,
  Checkbox,
  Empty,
  Input,
  NumberField,
  Separator,
  SimpleTooltip,
  toast,
} from '@vtsuru/ui'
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
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { formatDateTime, normalizeFanDetail } from './types'

export function FanTodosAndNotesTab({
  detail,
  isDemoMode,
  onRefreshed,
  onChanged,
  onOpenBooklet,
}: {
  detail: FanDetailResponse
  isDemoMode: boolean
  onRefreshed: (nextDetail: FanDetailResponse) => void
  onChanged: () => void
  onOpenBooklet: () => void
}) {
  const [newTodoText, setNewTodoText] = useState('')
  const [newTodoDue, setNewTodoDue] = useState('')
  const [addingTodo, setAddingTodo] = useState(false)
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null)
  const [editingTodoText, setEditingTodoText] = useState('')
  const [editingTodoDue, setEditingTodoDue] = useState('')

  const [newAnnTitle, setNewAnnTitle] = useState('')
  const [newAnnDate, setNewAnnDate] = useState('')
  const [newAnnRepeat, setNewAnnRepeat] = useState(true)
  const [newAnnRemindDays, setNewAnnRemindDays] = useState(3)
  const [savingAnn, setSavingAnn] = useState(false)

  const [memoryKeyword, setMemoryKeyword] = useState('')
  const [editingMemId, setEditingMemId] = useState<string | null>(null)
  const [editingMemContent, setEditingMemContent] = useState('')

  const filteredMemories = useMemo(() => {
    const kw = memoryKeyword.trim().toLowerCase()
    if (!kw) return detail.memories
    return detail.memories.filter(
      (m) => m.content.toLowerCase().includes(kw) || (m.context ?? '').toLowerCase().includes(kw),
    )
  }, [detail.memories, memoryKeyword])

  const handleAddTodo = async () => {
    const content = newTodoText.trim()
    if (!content || addingTodo) return
    setAddingTodo(true)
    try {
      const created = isDemoMode
        ? {
            id: `todo-${Date.now()}`,
            content,
            dueDate: newTodoDue || null,
            done: false,
            createdAt: new Date().toISOString(),
          }
        : unwrapOk(
            await postApiFanProfileTodoUpsert({
              ouId: detail.canonicalOUId,
              uId: detail.uId ?? undefined,
              latestKnownName: detail.latestKnownName || undefined,
              content,
              dueDate: newTodoDue || null,
            }),
          )
      onRefreshed({ ...detail, todos: [created, ...detail.todos] })
      setNewTodoText('')
      setNewTodoDue('')
      onChanged()
      toast.success('已添加待办约定')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '添加失败')
    } finally {
      setAddingTodo(false)
    }
  }

  const handleToggleTodo = async (todoId: string, done: boolean) => {
    try {
      const updated = isDemoMode
        ? {
            ...detail.todos.find((t) => t.id === todoId)!,
            done,
            doneAt: done ? new Date().toISOString() : null,
          }
        : unwrapOk(await postApiFanProfileTodoToggle({ ouId: detail.canonicalOUId, todoId, done }))
      onRefreshed({
        ...detail,
        todos: detail.todos.map((t) => (t.id === todoId ? updated : t)),
      })
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新失败')
    }
  }

  const saveEditTodo = async () => {
    if (!editingTodoId || !editingTodoText.trim()) return
    try {
      const updated = isDemoMode
        ? {
            ...detail.todos.find((t) => t.id === editingTodoId)!,
            content: editingTodoText.trim(),
            dueDate: editingTodoDue || null,
          }
        : unwrapOk(
            await postApiFanProfileTodoUpsert({
              ouId: detail.canonicalOUId,
              todoId: editingTodoId,
              content: editingTodoText.trim(),
              dueDate: editingTodoDue || null,
            }),
          )
      onRefreshed({
        ...detail,
        todos: detail.todos.map((t) => (t.id === editingTodoId ? updated : t)),
      })
      setEditingTodoId(null)
      onChanged()
      toast.success('待办已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新失败')
    }
  }

  const handleDeleteTodo = async (todoId: string) => {
    try {
      if (!isDemoMode) {
        unwrapOk(await postApiFanProfileTodoDelete({ ouId: detail.canonicalOUId, todoId }))
      }
      onRefreshed({ ...detail, todos: detail.todos.filter((t) => t.id !== todoId) })
      onChanged()
      toast.success('已删除待办')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  const persistAnniversaries = async (nextList: FanAnniversaryItem[]) => {
    setSavingAnn(true)
    try {
      const nextDetail = isDemoMode
        ? { ...detail, anniversaries: nextList }
        : normalizeFanDetail(
            unwrapOk(
              await postApiFanProfileSave({
                ouId: detail.canonicalOUId,
                uId: detail.uId ?? undefined,
                anniversaries: nextList,
              }),
            ),
          )
      onRefreshed(nextDetail)
      onChanged()
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存纪念日失败')
      return false
    } finally {
      setSavingAnn(false)
    }
  }

  const handleAddAnniversary = async () => {
    const date = newAnnDate.trim()
    if (!date) {
      toast.warning('请选择纪念日日期')
      return
    }
    const next: FanAnniversaryItem[] = [
      ...detail.anniversaries.map((a) => ({ ...a, date: a.date.slice(0, 10) })),
      {
        id: `ann_${Date.now().toString(36)}`,
        title: newAnnTitle.trim() || '纪念日',
        date,
        repeatYearly: newAnnRepeat,
        remindDaysBefore: Math.max(0, Math.min(60, newAnnRemindDays || 3)),
      },
    ]
    if (await persistAnniversaries(next)) {
      setNewAnnTitle('')
      setNewAnnDate('')
      toast.success('已添加纪念日')
    }
  }

  const handleRemoveAnniversary = async (id: string) => {
    const next = detail.anniversaries
      .filter((a) => a.id !== id)
      .map((a) => ({ ...a, date: a.date.slice(0, 10) }))
    if (await persistAnniversaries(next)) {
      toast.success('已删除纪念日')
    }
  }

  const startEditMemory = (m: FanMemoryItem) => {
    setEditingMemId(m.id)
    setEditingMemContent(m.content)
  }

  const saveEditMemory = async () => {
    if (!editingMemId || !editingMemContent.trim()) return
    try {
      const updated = isDemoMode
        ? {
            ...detail.memories.find((m) => m.id === editingMemId)!,
            content: editingMemContent.trim(),
            updatedAt: new Date().toISOString(),
          }
        : unwrapOk(
            await postApiFanProfileMemoryUpdate({
              ouId: detail.canonicalOUId,
              memoryId: editingMemId,
              content: editingMemContent.trim(),
            }),
          )
      onRefreshed({
        ...detail,
        memories: detail.memories.map((m) => (m.id === editingMemId ? updated : m)),
      })
      setEditingMemId(null)
      toast.success('记录已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新失败')
    }
  }

  const handleConvertMemoryToTodo = async (memoryId: string) => {
    const mem = detail.memories.find((m) => m.id === memoryId)
    if (!mem) return
    try {
      const created = isDemoMode
        ? {
            id: `todo-${Date.now()}`,
            content: mem.content,
            done: false,
            createdAt: new Date().toISOString(),
          }
        : unwrapOk(await postApiFanProfileMemoryToTodo({ ouId: detail.canonicalOUId, memoryId }))
      onRefreshed({ ...detail, todos: [created, ...detail.todos] })
      onChanged()
      toast.success('已转为待办事项')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '转换失败')
    }
  }

  const handleDeleteMemory = async (memoryId: string) => {
    try {
      if (!isDemoMode) {
        unwrapOk(await postApiFanProfileMemoryDelete({ ouId: detail.canonicalOUId, memoryId }))
      }
      onRefreshed({ ...detail, memories: detail.memories.filter((m) => m.id !== memoryId) })
      onChanged()
      toast.success('已移除记录')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移除失败')
    }
  }

  return (
    <div className="space-y-4 p-4">
      <div className="space-y-2.5 rounded-lg border border-border bg-card p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <ListTodo className="size-3.5 text-primary" />
          约定与待办（未完 {detail.todos.filter((t) => !t.done).length} / 共 {detail.todos.length}）
        </div>

        <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[1fr_140px_auto]">
          <Input
            value={newTodoText}
            onChange={(e) => setNewTodoText(e.target.value)}
            placeholder="记录答应过的事（如：学唱《晴天》、寄舰长明信片）"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void handleAddTodo()
              }
            }}
          />
          <Input
            type="date"
            value={newTodoDue}
            onChange={(e) => setNewTodoDue(e.target.value)}
          />
          <Button
            variant="secondary"
            disabled={addingTodo || !newTodoText.trim()}
            onClick={() => void handleAddTodo()}
          >
            <Plus className="size-3.5" />
            添加待办
          </Button>
        </div>

        {detail.todos.length > 0 ? (
          <div className="space-y-1.5 pt-1">
            {detail.todos.map((todo) => (
              <div
                key={todo.id}
                className={`flex items-start gap-2 rounded-md border border-border px-2.5 py-2 text-xs ${
                  todo.done ? 'bg-muted/30 opacity-65' : 'bg-background'
                }`}
              >
                <Checkbox
                  className="mt-0.5"
                  checked={todo.done}
                  onCheckedChange={(v) => void handleToggleTodo(todo.id, Boolean(v))}
                />

                {editingTodoId === todo.id ? (
                  <div className="grid min-w-0 flex-1 grid-cols-1 items-center gap-1.5 sm:grid-cols-[1fr_132px_auto_auto]">
                    <Input
                      value={editingTodoText}
                      onChange={(e) => setEditingTodoText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void saveEditTodo()
                        }
                      }}
                    />
                    <Input
                      type="date"
                      value={editingTodoDue}
                      onChange={(e) => setEditingTodoDue(e.target.value)}
                    />
                    <Button
                      size="xs"
                      onClick={() => void saveEditTodo()}
                    >
                      <Check className="size-3" />
                      保存
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setEditingTodoId(null)}
                    >
                      取消
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p
                        className={`wrap-anywhere ${
                          todo.done
                            ? 'text-muted-foreground line-through'
                            : 'font-medium text-foreground'
                        }`}
                      >
                        {todo.content}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] tabular-nums text-muted-foreground">
                        {todo.dueDate ? <span>截止 {todo.dueDate.slice(0, 10)}</span> : null}
                        <span>创建于 {formatDateTime(todo.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <SimpleTooltip content="编辑待办">
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label="编辑待办"
                          className="text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setEditingTodoId(todo.id)
                            setEditingTodoText(todo.content)
                            setEditingTodoDue(todo.dueDate ? todo.dueDate.slice(0, 10) : '')
                          }}
                        >
                          <Pencil className="size-3" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="删除待办">
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label="删除待办"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => void handleDeleteTodo(todo.id)}
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Empty description="暂无约定与待办，底部输入栏勾选「记待办」也可快速录入" />
        )}
      </div>

      <div className="space-y-2.5 rounded-lg border border-border bg-card p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <CalendarHeart className="size-3.5 text-primary" />
          纪念日提醒（{detail.anniversaries.length}）
        </div>

        {detail.anniversaries.length > 0 ? (
          <div className="space-y-1.5">
            {detail.anniversaries.map((ann) => (
              <div
                key={ann.id}
                className="flex-between gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="truncate font-medium">{ann.title}</span>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {ann.date.slice(0, 10)}
                  </span>
                  {ann.repeatYearly ? (
                    <Badge
                      variant="secondary"
                      size="xs"
                    >
                      每年 · 提前 {ann.remindDaysBefore ?? 3} 天提醒
                    </Badge>
                  ) : null}
                </div>
                <SimpleTooltip content="删除纪念日">
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="删除纪念日"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    disabled={savingAnn}
                    onClick={() => void handleRemoveAnniversary(ann.id)}
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </SimpleTooltip>
              </div>
            ))}
          </div>
        ) : null}

        <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[1fr_132px_92px_auto_auto]">
          <Input
            value={newAnnTitle}
            onChange={(e) => setNewAnnTitle(e.target.value)}
            placeholder="名称（如：初见 / 16级灯牌）"
          />
          <Input
            type="date"
            value={newAnnDate}
            onChange={(e) => setNewAnnDate(e.target.value)}
          />
          <SimpleTooltip content="提前提醒天数">
            <div className="min-w-0">
              <NumberField
                value={newAnnRemindDays}
                min={0}
                max={60}
                showButtons={false}
                onValueChange={(v) => {
                  if (v !== null) setNewAnnRemindDays(v)
                }}
              />
            </div>
          </SimpleTooltip>
          <label className="inline-flex cursor-pointer items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
            <Checkbox
              checked={newAnnRepeat}
              onCheckedChange={(v) => setNewAnnRepeat(Boolean(v))}
            />
            <span>每年</span>
          </label>
          <Button
            variant="secondary"
            disabled={savingAnn}
            onClick={() => void handleAddAnniversary()}
          >
            <Plus className="size-3.5" />
            添加
          </Button>
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <BookmarkPlus className="size-3.5 text-[var(--brand)]" />
            关系手记 / 名场面（{detail.memories.length}）
          </div>
          {detail.memories.length > 2 ? (
            <div className="relative w-44">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={memoryKeyword}
                onChange={(e) => setMemoryKeyword(e.target.value)}
                className="pl-8"
                placeholder="搜索记录..."
              />
            </div>
          ) : null}
        </div>

        {filteredMemories.length > 0 ? (
          <div className="space-y-1.5">
            {filteredMemories.map((m) => (
              <div
                key={m.id}
                className="flex items-start justify-between gap-2 rounded-md border border-border bg-card p-2.5"
              >
                {editingMemId === m.id ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <Input
                      value={editingMemContent}
                      onChange={(e) => setEditingMemContent(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void saveEditMemory()
                        }
                      }}
                    />
                    <Button
                      size="xs"
                      onClick={() => void saveEditMemory()}
                    >
                      保存
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setEditingMemId(null)}
                    >
                      取消
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="wrap-anywhere text-xs text-foreground">{m.content}</p>
                      <div className="text-[11px] tabular-nums text-muted-foreground">
                        {formatDateTime(m.createdAt)}
                        {m.context ? <span> · {m.context}</span> : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <SimpleTooltip content="转为待办事项">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="转为待办事项"
                          className="text-muted-foreground hover:text-primary"
                          onClick={() => void handleConvertMemoryToTodo(m.id)}
                        >
                          <ArrowRightCircle className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="编辑记录">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="编辑记录"
                          className="text-muted-foreground hover:text-foreground"
                          onClick={() => startEditMemory(m)}
                        >
                          <Pencil className="size-3" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="删除记录">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="删除记录"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => void handleDeleteMemory(m.id)}
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Empty description="暂无手记记录，可在下方常驻输入栏随手回车记录" />
        )}
      </div>

      {detail.milestones && detail.milestones.length > 0 ? (
        <>
          <Separator />
          <div className="space-y-2">
            <div className="flex-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Sparkles className="size-3.5 text-primary" />
                一起经历的事（{detail.milestones.length}）
              </div>
              <Button
                size="xs"
                variant="ghost"
                onClick={onOpenBooklet}
              >
                生成纪念手册 →
              </Button>
            </div>
            <div className="space-y-2 border-l-2 border-primary/30 pl-3">
              {detail.milestones.map((ms) => (
                <div
                  key={ms.key}
                  className="relative text-xs"
                >
                  <span className="absolute top-1.5 -left-[17px] size-2 rounded-full bg-primary" />
                  <div className="flex-between gap-2">
                    <span className="font-medium text-foreground">{ms.title}</span>
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                      {ms.date.slice(0, 10)}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{ms.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
