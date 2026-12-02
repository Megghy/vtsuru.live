import {
  Badge,
  Button,
  Checkbox,
  Empty,
  FormField,
  Input,
  NumberField,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SettingRow,
  SimpleTooltip,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  cn,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import {
  Check,
  CheckCheck,
  Crown,
  HelpCircle,
  ListTodo,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState, type MouseEvent } from 'react'

import { deletePersistedNote, loadPersistedNotes, savePersistedNote } from '../db'
import { INITIAL_TODOS, type TodoItem } from '../demoStream'

function rankTodoKind(k: 'guard' | 'sc' | 'question'): number {
  return k === 'guard' ? 0 : k === 'sc' ? 1 : 2
}
import { isQuestionMessage } from '../search'
import { guardLevelLabel, type DashboardEvent } from '../types'

interface TodoQueueConfig {
  includeGuards: boolean
  includeSc: boolean
  scMinPrice: number
  includeQuestions: boolean
  customKeywords: string
}

const CONFIG_STORAGE_KEY = 'vtsuru:live-dashboard:todo-queue-config'

const DEFAULT_CONFIG: TodoQueueConfig = {
  includeGuards: true,
  includeSc: true,
  scMinPrice: 30,
  includeQuestions: true,
  customKeywords: '',
}

function readConfig(): TodoQueueConfig {
  if (typeof localStorage === 'undefined') return DEFAULT_CONFIG
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY)
    if (!raw) return DEFAULT_CONFIG
    return { ...DEFAULT_CONFIG, ...(JSON.parse(raw) as Partial<TodoQueueConfig>) }
  } catch {
    return DEFAULT_CONFIG
  }
}

interface AggregatedTodoItem {
  event: DashboardEvent
  kind: 'guard' | 'sc' | 'question'
  tag: string
}

export function TodoPanel({
  events,
  onMarkRead,
  onOpenUserMenu,
}: {
  events: readonly DashboardEvent[]
  onMarkRead: (ids: readonly string[], read: boolean) => void
  onOpenUserMenu: (event: DashboardEvent, e?: MouseEvent) => void
}) {
  const [config, setConfig] = useState<TodoQueueConfig>(readConfig)
  const [tab, setTab] = useState<'all' | 'thanks' | 'question' | 'memo'>('all')
  const [memos, setMemos] = useState<TodoItem[]>(INITIAL_TODOS)
  const [memoDraft, setMemoDraft] = useState('')

  useEffect(() => {
    if (typeof localStorage === 'undefined') return
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config))
    } catch {
      // 忽略配额限制
    }
  }, [config])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const notes = await loadPersistedNotes()
        if (!active || notes.length === 0) return
        setMemos(
          notes.map((n) => ({
            id: n.id,
            text: n.content || n.title,
            done: n.pinned,
          })),
        )
      } catch {
        // 忽略无 IndexedDB 环境
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const customKeywords = useMemo(
    () =>
      config.customKeywords
        .split(/[,，\n]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    [config.customKeywords],
  )

  const aggregated = useMemo<AggregatedTodoItem[]>(() => {
    const result: AggregatedTodoItem[] = []
    const seen = new Set<string>()

    for (const ev of events) {
      if (ev.read || seen.has(ev.id)) continue
      if (ev.type === 'guard' && config.includeGuards) {
        seen.add(ev.id)
        result.push({
          event: ev,
          kind: 'guard',
          tag: guardLevelLabel(ev.guardLevel) || '大航海',
        })
      } else if (ev.type === 'sc' && config.includeSc && (ev.price ?? 0) >= config.scMinPrice) {
        seen.add(ev.id)
        result.push({
          event: ev,
          kind: 'sc',
          tag: `SC ¥${(ev.price ?? 0).toFixed(0)}`,
        })
      } else if (
        ev.type === 'danmaku' &&
        !ev.emojiUrl &&
        ev.message &&
        (config.includeQuestions || customKeywords.length > 0)
      ) {
        const msg = ev.message.trim()
        const lower = msg.toLowerCase()
        const hitKw = customKeywords.find((k) => lower.includes(k))
        const hitQuestion = config.includeQuestions && isQuestionMessage(msg)
        if (hitKw || hitQuestion) {
          seen.add(ev.id)
          result.push({
            event: ev,
            kind: 'question',
            tag: hitKw ? `关键词: ${hitKw}` : '提问',
          })
        }
      }
    }

    return result.toSorted(
      (a, b) =>
        rankTodoKind(a.kind) - rankTodoKind(b.kind) || b.event.timestamp - a.event.timestamp,
    )
  }, [
    config.includeGuards,
    config.includeQuestions,
    config.includeSc,
    config.scMinPrice,
    customKeywords,
    events,
  ])

  const filteredEvents = useMemo(() => {
    if (tab === 'thanks') {
      return aggregated.filter((item) => item.kind === 'guard' || item.kind === 'sc')
    }
    if (tab === 'question') {
      return aggregated.filter((item) => item.kind === 'question')
    }
    return aggregated
  }, [aggregated, tab])

  const thanksCount = useMemo(
    () => aggregated.filter((item) => item.kind !== 'question').length,
    [aggregated],
  )
  const questionCount = useMemo(
    () => aggregated.filter((item) => item.kind === 'question').length,
    [aggregated],
  )

  const handleAddMemo = () => {
    const text = memoDraft.trim()
    if (!text) return
    const nextItem: TodoItem = { id: `todo-${Date.now()}`, text, done: false }
    setMemos((prev) => [nextItem, ...prev])
    void savePersistedNote({
      id: nextItem.id,
      title: text.slice(0, 24),
      content: text,
      pinned: false,
      updatedAt: Date.now(),
    })
    setMemoDraft('')
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5 text-xs">
      <div className="flex items-center gap-1.5">
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as typeof tab)}
          className="min-w-0 flex-1"
        >
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="all">全部 ({aggregated.length})</TabsTrigger>
            <TabsTrigger value="thanks">待感谢 ({thanksCount})</TabsTrigger>
            <TabsTrigger value="question">提问 ({questionCount})</TabsTrigger>
            <TabsTrigger value="memo">备忘 ({memos.filter((m) => !m.done).length})</TabsTrigger>
          </TabsList>
        </Tabs>

        <Popover>
          <PopoverTrigger
            render={
              <Button
                variant="outline"
                size="icon-xs"
                aria-label="待处理聚合规则"
              />
            }
          >
            <Settings2 />
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-64 space-y-2.5 p-3 text-xs"
          >
            <div className="font-semibold text-foreground">待处理聚合规则</div>
            <SettingRow
              variant="none"
              title="收录未读大航海"
            >
              <Switch
                checked={config.includeGuards}
                onCheckedChange={(v) => setConfig((prev) => ({ ...prev, includeGuards: v }))}
              />
            </SettingRow>
            <SettingRow
              variant="none"
              title="收录未读醒目留言 (SC)"
            >
              <Switch
                checked={config.includeSc}
                onCheckedChange={(v) => setConfig((prev) => ({ ...prev, includeSc: v }))}
              />
            </SettingRow>
            {config.includeSc && (
              <FormField label="SC 最低金额（元）">
                <NumberField
                  value={config.scMinPrice}
                  min={0}
                  step={10}
                  onValueChange={(v) => setConfig((prev) => ({ ...prev, scMinPrice: v ?? 0 }))}
                />
              </FormField>
            )}
            <SettingRow
              variant="none"
              title="自动提取提问弹幕"
            >
              <Switch
                checked={config.includeQuestions}
                onCheckedChange={(v) => setConfig((prev) => ({ ...prev, includeQuestions: v }))}
              />
            </SettingRow>
            <FormField label="额外关键词（逗号分隔）">
              <Input
                value={config.customKeywords}
                onChange={(e) => setConfig((prev) => ({ ...prev, customKeywords: e.target.value }))}
                placeholder="例如：主播,点歌,报错"
              />
            </FormField>
          </PopoverContent>
        </Popover>

        {tab !== 'memo' && filteredEvents.length > 0 && (
          <SimpleTooltip content="将当前筛选待处理项全部标为已读">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() =>
                onMarkRead(
                  filteredEvents.map((i) => i.event.id),
                  true,
                )
              }
              aria-label="全部标为已处理"
            >
              <CheckCheck />
            </Button>
          </SimpleTooltip>
        )}
      </div>

      {tab === 'memo' ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <Input
              value={memoDraft}
              onChange={(e) => setMemoDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddMemo()
              }}
              placeholder="记录临时口播或场控备忘..."
            />
            <Button
              variant="outline"
              size="sm"
              disabled={!memoDraft.trim()}
              onClick={handleAddMemo}
            >
              <Plus />
              新增
            </Button>
          </div>
          <div className="scrollbar-thin flex-1 space-y-1.5 overflow-y-auto">
            {memos.map((item) => (
              <div
                key={item.id}
                className="flex-between gap-2 rounded-md border border-border/70 px-2.5 py-2"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Checkbox
                    checked={item.done}
                    onCheckedChange={(checked) => {
                      const done = Boolean(checked)
                      setMemos((prev) => prev.map((m) => (m.id === item.id ? { ...m, done } : m)))
                      void savePersistedNote({
                        id: item.id,
                        title: item.text.slice(0, 24),
                        content: item.text,
                        pinned: done,
                        updatedAt: Date.now(),
                      })
                    }}
                  />
                  <span
                    className={cn(
                      'truncate text-foreground',
                      item.done && 'text-muted-foreground line-through',
                    )}
                  >
                    {item.text}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => {
                    setMemos((prev) => prev.filter((m) => m.id !== item.id))
                    void deletePersistedNote(item.id)
                  }}
                  aria-label="删除备忘"
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="scrollbar-thin flex-1 space-y-1.5 overflow-y-auto">
          {filteredEvents.length === 0 ? (
            <Empty
              icon={<ListTodo className="size-5" />}
              title="当前没有待感谢或待回复条目"
              description="可切换到「备忘」页签记录自定义口播事项"
            />
          ) : (
            filteredEvents.map((item) => (
              <div
                key={item.event.id}
                className={cn(
                  'space-y-1 rounded-md border p-2 transition-colors',
                  item.kind === 'guard' && 'border-amber-500/40 bg-amber-500/8',
                  item.kind === 'sc' && 'border-primary/40 bg-primary/8',
                  item.kind === 'question' && 'border-border bg-card/70',
                )}
              >
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="link"
                    size="xs"
                    className="truncate px-0 font-semibold text-foreground"
                    onClick={(e) => onOpenUserMenu(item.event, e)}
                  >
                    {item.event.username}
                  </Button>
                  <Badge
                    variant={
                      item.kind === 'guard' ? 'warning' : item.kind === 'sc' ? 'brand' : 'secondary'
                    }
                    size="xs"
                  >
                    {item.kind === 'guard' && <Crown />}
                    {item.kind === 'sc' && <Sparkles />}
                    {item.kind === 'question' && <HelpCircle />}
                    {item.tag}
                  </Badge>
                  <span className="ml-auto shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
                    {dayjs(item.event.timestamp).format('HH:mm:ss')}
                  </span>
                </div>
                <div className="flex items-start gap-1.5">
                  <p className="m-0 flex-1 break-words leading-snug text-foreground/95">
                    {item.event.message || (item.kind === 'guard' ? `开通了 ${item.tag}` : '')}
                  </p>
                  <SimpleTooltip content="念完 / 标为已处理">
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      className="shrink-0 text-muted-foreground hover:text-emerald-500"
                      onClick={() => onMarkRead([item.event.id], true)}
                      aria-label="标为已处理"
                    >
                      <Check />
                    </Button>
                  </SimpleTooltip>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
