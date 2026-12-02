import {
  Badge,
  Button,
  Checkbox,
  Empty,
  Input,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
} from '@vtsuru/ui'
import { Eye, Heart, ListChecks, ListPlus, RefreshCw, Search, X } from 'lucide-react'

import { formatRelativeTime, getQuestionSenderLabel, type QAItem, type QATagInfo } from './types'

export function QuestionDisplayQueuePanel({
  filteredQuestions,
  tags,
  displayId,
  isFetching,
  searchKeyword,
  filterTag,
  onlyUnread,
  onlyFavorite,
  onlyUnreplied,
  onlyPlaylist,
  playlistIds,
  onRefresh,
  onSearchKeywordChange,
  onFilterTagChange,
  onOnlyUnreadChange,
  onOnlyFavoriteChange,
  onOnlyUnrepliedChange,
  onToggleOnlyPlaylist,
  onClearPlaylist,
  onTogglePlaylistItem,
  onSelectQuestion,
  onClearCurrent,
  onToggleFavorite,
}: {
  filteredQuestions: QAItem[]
  tags: QATagInfo[]
  displayId: number | null
  isFetching: boolean
  searchKeyword: string
  filterTag: string
  onlyUnread: boolean
  onlyFavorite: boolean
  onlyUnreplied: boolean
  onlyPlaylist: boolean
  playlistIds: number[]
  onRefresh: () => void
  onSearchKeywordChange: (val: string) => void
  onFilterTagChange: (val: string) => void
  onOnlyUnreadChange: (val: boolean) => void
  onOnlyFavoriteChange: (val: boolean) => void
  onOnlyUnrepliedChange: (val: boolean) => void
  onToggleOnlyPlaylist: () => void
  onClearPlaylist: () => void
  onTogglePlaylistItem: (id: number) => void
  onSelectQuestion: (item: QAItem) => void
  onClearCurrent: () => void
  onToggleFavorite: (item: QAItem) => void
}) {
  return (
    <div className="flex flex-col h-full min-h-0 bg-card">
      <div className="flex-between p-3 border-b border-border">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-semibold text-foreground">提问队列</span>
          <span className="text-xs text-muted-foreground font-mono tabular-nums">
            ({filteredQuestions.length})
          </span>
        </div>
        <SimpleTooltip content="刷新提问队列">
          <Button
            variant="outline"
            size="icon-xs"
            aria-label="刷新提问队列"
            onClick={onRefresh}
          >
            <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </SimpleTooltip>
      </div>

      <div className="p-3 space-y-2 border-b border-border bg-muted/20 text-xs">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
          <Input
            value={searchKeyword}
            onChange={(e) => onSearchKeywordChange(e.target.value)}
            placeholder="搜索提问内容"
            className="pl-8"
          />
        </div>
        <Select
          value={filterTag}
          onValueChange={(v) => {
            if (v) onFilterTagChange(v)
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部话题</SelectItem>
            {tags.map((t) => (
              <SelectItem
                key={t.name}
                value={t.name}
              >
                #{t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-3 flex-wrap pt-0.5">
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <Checkbox
              checked={onlyUnread}
              onCheckedChange={(v) => onOnlyUnreadChange(Boolean(v))}
            />
            <span>未读</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <Checkbox
              checked={onlyFavorite}
              onCheckedChange={(v) => onOnlyFavoriteChange(Boolean(v))}
            />
            <span>收藏</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <Checkbox
              checked={onlyUnreplied}
              onCheckedChange={(v) => onOnlyUnrepliedChange(Boolean(v))}
            />
            <span>未回复</span>
          </label>
        </div>
        <div className="flex-between gap-1.5 pt-1 border-t border-border/50">
          <Button
            size="xs"
            variant={onlyPlaylist ? 'brand' : 'outline'}
            className="flex-1"
            onClick={onToggleOnlyPlaylist}
          >
            <ListChecks className="size-3.5" />
            本场待读 ({playlistIds.length})
          </Button>
          {playlistIds.length > 0 ? (
            <Button
              size="xs"
              variant="ghost"
              onClick={onClearPlaylist}
            >
              清空
            </Button>
          ) : null}
        </div>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        {filteredQuestions.length === 0 ? (
          <Empty
            title="暂无符合条件的提问"
            className="py-14 px-4"
          />
        ) : (
          <div className="p-2 space-y-2">
            {filteredQuestions.map((item) => {
              const isCurrent = item.id === displayId
              const inPlaylist = playlistIds.includes(item.id)
              return (
                <div
                  key={item.id}
                  className={`rounded-lg border p-2.5 text-xs flex gap-2 justify-between transition-colors ${
                    isCurrent
                      ? 'border-brand bg-brand-soft/40'
                      : 'border-border bg-background hover:border-brand/50'
                  }`}
                >
                  <Button
                    variant="ghost"
                    className="h-auto flex-1 min-w-0 p-0 text-left flex-col items-stretch justify-start font-normal"
                    onClick={() => (isCurrent ? onClearCurrent() : onSelectQuestion(item))}
                  >
                    <div className="flex-between gap-2 text-[11px] text-muted-foreground w-full">
                      <span className="font-semibold text-foreground truncate">
                        {getQuestionSenderLabel(item)}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {formatRelativeTime(item.sendAt)}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-xs text-foreground leading-relaxed break-words whitespace-normal mt-1">
                      {item.question.message}
                    </p>
                    <div className="flex items-center gap-1 flex-wrap mt-1.5">
                      {isCurrent ? <Badge variant="brand">正在投屏</Badge> : null}
                      {!isCurrent && !item.isReaded ? <Badge variant="warning">未读</Badge> : null}
                      {item.tag ? <Badge variant="outline">#{item.tag}</Badge> : null}
                    </div>
                  </Button>

                  <div className="flex flex-col items-center justify-between gap-0.5 border-l border-border/60 pl-1.5 shrink-0">
                    <SimpleTooltip content={isCurrent ? '清屏' : '投屏展示'}>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={isCurrent ? '清屏' : '投屏展示'}
                        onClick={() => (isCurrent ? onClearCurrent() : onSelectQuestion(item))}
                      >
                        {isCurrent ? (
                          <X className="size-3.5 text-destructive" />
                        ) : (
                          <Eye className="size-3.5 text-primary" />
                        )}
                      </Button>
                    </SimpleTooltip>
                    <SimpleTooltip content={inPlaylist ? '移出待读' : '加入待读'}>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label="切换本场待读"
                        onClick={() => onTogglePlaylistItem(item.id)}
                      >
                        {inPlaylist ? (
                          <ListChecks className="size-3.5 text-brand" />
                        ) : (
                          <ListPlus className="size-3.5 text-muted-foreground" />
                        )}
                      </Button>
                    </SimpleTooltip>
                    <SimpleTooltip content={item.isFavorite ? '取消收藏' : '收藏'}>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label="切换收藏"
                        onClick={() => onToggleFavorite(item)}
                      >
                        <Heart
                          className={`size-3.5 ${item.isFavorite ? 'fill-rose-500 text-rose-500' : 'text-muted-foreground'}`}
                        />
                      </Button>
                    </SimpleTooltip>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  )
}
