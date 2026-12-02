import {
  Badge,
  Button,
  Checkbox,
  CopyButton,
  Empty,
  Input,
  Progress,
  SimpleTooltip,
  StatusBadge,
  cn,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import {
  Bookmark,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Dices,
  Film,
  HelpCircle,
  ListChecks,
  Mic,
  Music,
  Pin,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Ticket,
  Trash2,
  Users,
  Vote,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { deletePersistedNote, loadPersistedNotes, savePersistedNote } from './db'
import {
  INITIAL_CHECKLIST,
  INITIAL_QUESTIONS,
  INITIAL_QUEUE,
  INITIAL_REDEEMS,
  INITIAL_SONGS,
  INITIAL_TODOS,
  INITIAL_TRANSCRIPTS,
  INITIAL_VIDEOS,
  INITIAL_VOTE_OPTIONS,
  type ChecklistItem,
  type PointRedeemItem,
  type QuestionBoxItem,
  type QueueMemberItem,
  type SongRequestItem,
  type TodoItem,
  type TranscriptLine,
  type VideoCollectItem,
  type VoteOptionItem,
} from './demoStream'
import type { DashboardEvent, PanelId } from './types'

export type ToolPanelId = Exclude<PanelId, 'danmaku' | 'sc' | 'gift'>

export interface ToolPanelBodyProps {
  panelId: ToolPanelId
  events: readonly DashboardEvent[]
  onQuickMark: (label: string, note?: string) => void
}

function VotePanelBody() {
  const [options, setOptions] = useState<VoteOptionItem[]>(INITIAL_VOTE_OPTIONS)
  const [isOpen, setIsOpen] = useState(true)
  const [draft, setDraft] = useState('')

  const totalVotes = useMemo(() => options.reduce((sum, item) => sum + item.votes, 0), [options])

  const handleAddOption = () => {
    const label = draft.trim()
    if (!label) return
    setOptions((prev) => [...prev, { id: `v-${Date.now()}`, label, votes: 0 }])
    setDraft('')
  }

  return (
    <div className="flex flex-col gap-2.5 p-3">
      <div className="flex-between gap-2">
        <StatusBadge tone={isOpen ? 'success' : 'neutral'}>
          {isOpen ? '投票进行中' : '已封票'} · 共 {totalVotes} 票
        </StatusBadge>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="xs"
            onClick={() => setIsOpen((v) => !v)}
          >
            {isOpen ? '封票' : '重开'}
          </Button>
          <SimpleTooltip content="清零票数">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => setOptions((prev) => prev.map((item) => ({ ...item, votes: 0 })))}
              aria-label="清零票数"
            >
              <RotateCcw />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      <div className="space-y-2">
        {options.map((item, idx) => {
          const pct = totalVotes > 0 ? Math.round((item.votes / totalVotes) * 100) : 0
          return (
            <div
              key={item.id}
              className="space-y-1 rounded-md border border-border/70 bg-muted/20 p-2"
            >
              <div className="flex-between gap-2 text-xs">
                <span className="truncate font-medium text-foreground">
                  {idx + 1}. {item.label}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="tabular-nums text-muted-foreground">
                    {item.votes} ({pct}%)
                  </span>
                  {isOpen && (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() =>
                        setOptions((prev) =>
                          prev.map((opt) =>
                            opt.id === item.id ? { ...opt, votes: opt.votes + 1 } : opt,
                          ),
                        )
                      }
                      aria-label="增加一票"
                    >
                      <Plus />
                    </Button>
                  )}
                </div>
              </div>
              <Progress value={pct} />
            </div>
          )
        })}
      </div>

      <div className="flex items-center gap-1.5">
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') handleAddOption()
          }}
          placeholder="新增投票选项"
        />
        <Button
          variant="outline"
          size="sm"
          disabled={!draft.trim()}
          onClick={handleAddOption}
        >
          <Plus />
          添加
        </Button>
      </div>
    </div>
  )
}

function SongRequestPanelBody() {
  const [songs, setSongs] = useState<SongRequestItem[]>(INITIAL_SONGS)
  const [songDraft, setSongDraft] = useState('')

  const handleAddSong = () => {
    const name = songDraft.trim()
    if (!name) return
    setSongs((prev) => [
      ...prev,
      {
        id: `song-${Date.now()}`,
        songName: name,
        artist: '手动添加',
        requester: '主播',
        source: 'free',
        status: 'waiting',
      },
    ])
    setSongDraft('')
  }

  const handleNextSong = () => {
    setSongs((prev) => {
      let promoted = false
      return prev.map((item) => {
        if (item.status === 'singing') {
          return { ...item, status: 'done' }
        }
        if (!promoted && item.status === 'waiting') {
          promoted = true
          return { ...item, status: 'singing' }
        }
        return item
      })
    })
  }

  return (
    <div className="flex flex-col gap-2.5 p-3">
      <div className="flex items-center gap-1.5">
        <Input
          value={songDraft}
          onChange={(event) => setSongDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') handleAddSong()
          }}
          placeholder="添加点歌曲目"
        />
        <Button
          variant="outline"
          size="sm"
          disabled={!songDraft.trim()}
          onClick={handleAddSong}
        >
          <Plus />
          入队
        </Button>
        <SimpleTooltip content="完成当前曲目并切换下一首">
          <Button
            variant="brand"
            size="sm"
            onClick={handleNextSong}
          >
            <SkipForward />
            切歌
          </Button>
        </SimpleTooltip>
      </div>

      <div className="scrollbar-thin max-h-60 space-y-1.5 overflow-y-auto">
        {songs.map((song) => (
          <div
            key={song.id}
            className={cn(
              'flex-between gap-2 rounded-md border border-border/70 px-2.5 py-2 text-xs',
              song.status === 'singing' && 'border-[var(--brand)]/50 bg-[var(--brand)]/8',
              song.status === 'done' && 'opacity-50',
            )}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-medium text-foreground">{song.songName}</span>
                {song.source === 'sc' && <Badge variant="destructive">SC</Badge>}
                {song.source === 'guard' && <Badge variant="secondary">舰长</Badge>}
                {song.status === 'singing' && <StatusBadge tone="info">演唱中</StatusBadge>}
              </div>
              <div className="truncate text-[11px] text-muted-foreground">
                {song.artist} · 点歌人：{song.requester}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {song.status !== 'singing' && (
                <SimpleTooltip content="设为正在演唱">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() =>
                      setSongs((prev) =>
                        prev.map((item) =>
                          item.id === song.id
                            ? { ...item, status: 'singing' }
                            : item.status === 'singing'
                              ? { ...item, status: 'done' }
                              : item,
                        ),
                      )
                    }
                    aria-label="设为正在演唱"
                  >
                    <Play />
                  </Button>
                </SimpleTooltip>
              )}
              <SimpleTooltip content="移除曲目">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSongs((prev) => prev.filter((item) => item.id !== song.id))}
                  aria-label="移除曲目"
                >
                  <Trash2 />
                </Button>
              </SimpleTooltip>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function QueuePanelBody() {
  const [queue, setQueue] = useState<QueueMemberItem[]>(INITIAL_QUEUE)
  const [nameDraft, setNameDraft] = useState('')

  const handleCallNext = () => {
    setQueue((prev) => {
      let called = false
      return prev.map((member) => {
        if (member.status === 'active') return { ...member, status: 'done' }
        if (!called && member.status === 'waiting') {
          called = true
          return { ...member, status: 'active' }
        }
        return member
      })
    })
  }

  const handleAddMember = () => {
    const username = nameDraft.trim()
    if (!username) return
    setQueue((prev) => [
      ...prev,
      {
        id: `q-${Date.now()}`,
        uid: Math.floor(200000 + Math.random() * 90000),
        username,
        note: '手动加入',
        status: 'waiting',
      },
    ])
    setNameDraft('')
  }

  return (
    <div className="flex flex-col gap-2.5 p-3">
      <div className="flex items-center gap-1.5">
        <Input
          value={nameDraft}
          onChange={(event) => setNameDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') handleAddMember()
          }}
          placeholder="手动添加排队观众"
        />
        <Button
          variant="outline"
          size="sm"
          disabled={!nameDraft.trim()}
          onClick={handleAddMember}
        >
          <Plus />
          加入
        </Button>
        <Button
          variant="brand"
          size="sm"
          onClick={handleCallNext}
        >
          <SkipForward />
          下一位
        </Button>
      </div>

      <div className="scrollbar-thin max-h-56 space-y-1.5 overflow-y-auto">
        {queue.map((member, index) => (
          <div
            key={member.id}
            className={cn(
              'flex-between gap-2 rounded-md border border-border/70 px-2.5 py-2 text-xs',
              member.status === 'active' && 'border-emerald-500/40 bg-emerald-500/8',
              member.status === 'done' && 'opacity-50',
            )}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <Badge variant="outline">#{index + 1}</Badge>
                <span className="truncate font-medium text-foreground">{member.username}</span>
                {member.status === 'active' && <StatusBadge tone="success">当前互动</StatusBadge>}
              </div>
              <div className="truncate text-[11px] text-muted-foreground">{member.note}</div>
            </div>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => setQueue((prev) => prev.filter((item) => item.id !== member.id))}
              aria-label="移出队列"
            >
              <Trash2 />
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}

function TodoPanelBody() {
  const [todos, setTodos] = useState<TodoItem[]>(INITIAL_TODOS)
  const [draft, setDraft] = useState('')

  useEffect(() => {
    let active = true
    const loadNotes = async () => {
      try {
        const notes = await loadPersistedNotes()
        if (!active || notes.length === 0) return
        setTodos(
          notes.map((note) => ({
            id: note.id,
            text: note.content || note.title,
            done: note.pinned,
          })),
        )
      } catch {
        // 无 IndexedDB 环境时保留内存态
      }
    }
    void loadNotes()
    return () => {
      active = false
    }
  }, [])

  const handleAdd = () => {
    const text = draft.trim()
    if (!text) return
    const nextItem: TodoItem = { id: `todo-${Date.now()}`, text, done: false }
    setTodos((prev) => [nextItem, ...prev])
    void savePersistedNote({
      id: nextItem.id,
      title: text.slice(0, 24),
      content: text,
      pinned: false,
      updatedAt: Date.now(),
    })
    setDraft('')
  }

  return (
    <div className="flex flex-col gap-2.5 p-3">
      <div className="flex items-center gap-1.5">
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') handleAdd()
          }}
          placeholder="记录口播或场控事项"
        />
        <Button
          variant="outline"
          size="sm"
          disabled={!draft.trim()}
          onClick={handleAdd}
        >
          <Plus />
          新增
        </Button>
      </div>

      <div className="scrollbar-thin max-h-56 space-y-1.5 overflow-y-auto">
        {todos.map((item) => (
          <div
            key={item.id}
            className="flex-between gap-2 rounded-md border border-border/60 px-2.5 py-2 text-xs"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Checkbox
                checked={item.done}
                onCheckedChange={(checked) => {
                  const done = Boolean(checked)
                  setTodos((prev) =>
                    prev.map((todo) => (todo.id === item.id ? { ...todo, done } : todo)),
                  )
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
                setTodos((prev) => prev.filter((todo) => todo.id !== item.id))
                void deletePersistedNote(item.id)
              }}
              aria-label="删除待办"
            >
              <Trash2 />
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}

function QuestionBoxPanelBody() {
  const [questions, setQuestions] = useState<QuestionBoxItem[]>(INITIAL_QUESTIONS)

  const sorted = useMemo(
    () =>
      questions.toSorted(
        (a, b) =>
          Number(a.answered) - Number(b.answered) ||
          Number(b.pinned) - Number(a.pinned) ||
          b.createdAt - a.createdAt,
      ),
    [questions],
  )

  return (
    <div className="scrollbar-thin max-h-64 space-y-2 overflow-y-auto p-3">
      {sorted.length === 0 ? (
        <Empty
          icon={<HelpCircle className="size-5" />}
          title="暂无提问"
        />
      ) : (
        sorted.map((item) => (
          <div
            key={item.id}
            className={cn(
              'space-y-1.5 rounded-md border border-border/70 p-2.5 text-xs',
              item.pinned && !item.answered && 'border-[var(--brand)]/50 bg-[var(--brand)]/8',
              item.answered && 'opacity-55',
            )}
          >
            <div className="flex-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-foreground">{item.author}</span>
                {item.pinned && <Badge variant="secondary">置顶</Badge>}
                {item.answered && <Badge variant="outline">已答</Badge>}
              </div>
              <div className="flex items-center gap-1">
                <SimpleTooltip content={item.pinned ? '取消置顶' : '置顶此提问'}>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() =>
                      setQuestions((prev) =>
                        prev.map((q) => (q.id === item.id ? { ...q, pinned: !q.pinned } : q)),
                      )
                    }
                    aria-label="置顶提问"
                  >
                    <Pin className={cn(item.pinned && 'text-[var(--brand)]')} />
                  </Button>
                </SimpleTooltip>
                <SimpleTooltip content={item.answered ? '恢复为未答' : '标记为已答'}>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() =>
                      setQuestions((prev) =>
                        prev.map((q) => (q.id === item.id ? { ...q, answered: !q.answered } : q)),
                      )
                    }
                    aria-label="标记已答"
                  >
                    <Check className={cn(item.answered && 'text-emerald-500')} />
                  </Button>
                </SimpleTooltip>
              </div>
            </div>
            <p className="m-0 leading-relaxed text-foreground/90">{item.content}</p>
          </div>
        ))
      )}
    </div>
  )
}

function PointRedeemPanelBody() {
  const [redeems, setRedeems] = useState<PointRedeemItem[]>(INITIAL_REDEEMS)

  return (
    <div className="scrollbar-thin max-h-60 space-y-1.5 overflow-y-auto p-3">
      {redeems.map((item) => (
        <div
          key={item.id}
          className={cn(
            'flex-between gap-2 rounded-md border border-border/70 px-2.5 py-2 text-xs',
            item.fulfilled && 'opacity-55',
          )}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-foreground">{item.username}</span>
              <Badge variant="secondary">{item.costPoints} 积分</Badge>
            </div>
            <div className="truncate text-[11px] text-muted-foreground">{item.rewardName}</div>
          </div>
          <Button
            variant={item.fulfilled ? 'outline' : 'brand'}
            size="xs"
            onClick={() =>
              setRedeems((prev) =>
                prev.map((r) => (r.id === item.id ? { ...r, fulfilled: !r.fulfilled } : r)),
              )
            }
          >
            {item.fulfilled ? '已核销' : '核销'}
          </Button>
        </div>
      ))}
    </div>
  )
}

function VideoCollectPanelBody() {
  const [videos, setVideos] = useState<VideoCollectItem[]>(INITIAL_VIDEOS)

  return (
    <div className="scrollbar-thin max-h-60 space-y-2 overflow-y-auto p-3">
      {videos.map((video) => (
        <div
          key={video.id}
          className="space-y-1.5 rounded-md border border-border/70 p-2.5 text-xs"
        >
          <div className="flex-between gap-2">
            <span className="truncate font-medium text-foreground">{video.title}</span>
            <StatusBadge
              tone={
                video.status === 'approved'
                  ? 'success'
                  : video.status === 'rejected'
                    ? 'danger'
                    : 'warning'
              }
            >
              {video.status === 'approved'
                ? '已通过'
                : video.status === 'rejected'
                  ? '已驳回'
                  : '待审核'}
            </StatusBadge>
          </div>
          <div className="flex-between gap-2 text-[11px] text-muted-foreground">
            <span>
              {video.author} · {video.bvid} · {video.duration}
            </span>
            <div className="flex items-center gap-1">
              <CopyButton
                text={video.bvid}
                variant="ghost"
                iconOnly
                tooltip="复制 BV 号"
              />
              <SimpleTooltip content="通过投稿">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() =>
                    setVideos((prev) =>
                      prev.map((v) => (v.id === video.id ? { ...v, status: 'approved' } : v)),
                    )
                  }
                  aria-label="通过投稿"
                >
                  <CheckCircle2 className="text-emerald-500" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="驳回投稿">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() =>
                    setVideos((prev) =>
                      prev.map((v) => (v.id === video.id ? { ...v, status: 'rejected' } : v)),
                    )
                  }
                  aria-label="驳回投稿"
                >
                  <XCircle className="text-destructive" />
                </Button>
              </SimpleTooltip>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function LotteryPanelBody({ events }: { events: readonly DashboardEvent[] }) {
  const [keyword, setKeyword] = useState('好听')
  const [winners, setWinners] = useState<Array<{ uid: number; username: string; drawnAt: number }>>(
    [],
  )

  const participants = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    const unique = new Map<number, string>()
    for (const ev of events) {
      if (ev.type !== 'danmaku' || !ev.message) continue
      if (kw.length === 0 || ev.message.toLowerCase().includes(kw)) {
        unique.set(ev.uid, ev.username)
      }
    }
    return Array.from(unique.entries()).map(([uid, username]) => ({ uid, username }))
  }, [events, keyword])

  const handleDraw = () => {
    const winnerUids = new Set(winners.map((w) => w.uid))
    const pool = participants.filter((p) => !winnerUids.has(p.uid))
    if (pool.length === 0) {
      toast.info('当前符合口令条件的未中奖观众为空')
      return
    }
    const picked = pool[Math.floor(Math.random() * pool.length)]
    if (!picked) return
    setWinners((prev) => [{ ...picked, drawnAt: Date.now() }, ...prev])
    toast.success(`中奖观众：${picked.username}`)
  }

  return (
    <div className="flex flex-col gap-2.5 p-3">
      <div className="flex items-center gap-1.5">
        <Input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="输入参与口令（留空表示全部弹幕用户）"
        />
        <Button
          variant="brand"
          size="sm"
          onClick={handleDraw}
        >
          <Dices />
          抽取
        </Button>
      </div>

      <div className="flex-between text-[11px] text-muted-foreground">
        <span>当前符合条件观众：{participants.length} 人</span>
        {winners.length > 0 && (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setWinners([])}
          >
            重置结果
          </Button>
        )}
      </div>

      {winners.length > 0 ? (
        <div className="space-y-1.5">
          {winners.map((winner, idx) => (
            <div
              key={`${winner.uid}-${winner.drawnAt}`}
              className="flex-between rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-xs"
            >
              <span className="font-medium text-foreground">
                #{winners.length - idx} {winner.username}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                UID {winner.uid}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-border px-3 py-4 text-center text-[11px] text-muted-foreground">
          设置口令后点击「抽取」从当前场次弹幕池中随机开奖
        </div>
      )}
    </div>
  )
}

function ChecklistPanelBody() {
  const [items, setItems] = useState<ChecklistItem[]>(INITIAL_CHECKLIST)
  const completed = items.filter((item) => item.checked).length
  const pct = items.length > 0 ? Math.round((completed / items.length) * 100) : 0

  return (
    <div className="flex flex-col gap-2.5 p-3">
      <div className="flex-between gap-2 text-xs">
        <span className="tabular-nums text-muted-foreground">
          已完成 {completed}/{items.length} ({pct}%)
        </span>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setItems((prev) => prev.map((item) => ({ ...item, checked: false })))}
        >
          <RotateCcw />
          重置
        </Button>
      </div>
      <Progress value={pct} />

      <div className="space-y-1.5">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-center gap-2 rounded-md border border-border/60 px-2.5 py-2 text-xs"
          >
            <Checkbox
              checked={item.checked}
              onCheckedChange={(checked) =>
                setItems((prev) =>
                  prev.map((row) =>
                    row.id === item.id ? { ...row, checked: Boolean(checked) } : row,
                  ),
                )
              }
            />
            <Badge variant="outline">{item.group}</Badge>
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-foreground',
                item.checked && 'text-muted-foreground line-through',
              )}
            >
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function TranscriptPanelBody({
  onQuickMark,
}: {
  onQuickMark: (label: string, note?: string) => void
}) {
  const [lines, setLines] = useState<TranscriptLine[]>(INITIAL_TRANSCRIPTS)

  return (
    <div className="scrollbar-thin max-h-60 space-y-1.5 overflow-y-auto p-3">
      {lines.map((line) => (
        <div
          key={line.id}
          className={cn(
            'flex items-start justify-between gap-2 rounded-md border border-border/60 px-2.5 py-2 text-xs',
            line.marked && 'border-amber-500/40 bg-amber-500/10',
          )}
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {dayjs(line.timestamp).format('HH:mm:ss')}
            </span>
            <p className="m-0 leading-relaxed text-foreground/90">{line.text}</p>
          </div>
          <SimpleTooltip content="将此句转为高光打点">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => {
                setLines((prev) =>
                  prev.map((item) => (item.id === line.id ? { ...item, marked: true } : item)),
                )
                onQuickMark('转写高光', line.text)
              }}
              aria-label="转为高光打点"
            >
              <Bookmark className={cn(line.marked && 'text-amber-500')} />
            </Button>
          </SimpleTooltip>
        </div>
      ))}
    </div>
  )
}

export function getToolPanelIcon(panelId: ToolPanelId) {
  switch (panelId) {
    case 'vote':
      return <Vote className="size-3.5" />
    case 'song_request':
      return <Music className="size-3.5" />
    case 'queue':
      return <Users className="size-3.5" />
    case 'todo':
      return <ListChecks className="size-3.5" />
    case 'question_box':
      return <HelpCircle className="size-3.5" />
    case 'point_redeem':
      return <Ticket className="size-3.5" />
    case 'video_collect':
      return <Film className="size-3.5" />
    case 'lottery':
      return <Dices className="size-3.5" />
    case 'checklist':
      return <ClipboardCheck className="size-3.5" />
    case 'transcript':
      return <Mic className="size-3.5" />
  }
}

export function ToolPanelBody({ panelId, events, onQuickMark }: ToolPanelBodyProps) {
  switch (panelId) {
    case 'vote':
      return <VotePanelBody />
    case 'song_request':
      return <SongRequestPanelBody />
    case 'queue':
      return <QueuePanelBody />
    case 'todo':
      return <TodoPanelBody />
    case 'question_box':
      return <QuestionBoxPanelBody />
    case 'point_redeem':
      return <PointRedeemPanelBody />
    case 'video_collect':
      return <VideoCollectPanelBody />
    case 'lottery':
      return <LotteryPanelBody events={events} />
    case 'checklist':
      return <ChecklistPanelBody />
    case 'transcript':
      return <TranscriptPanelBody onQuickMark={onQuickMark} />
  }
}
