import { unwrapOk } from '@vtsuru/api'
import { type FanDetailResponse } from '@vtsuru/api/generated'
import {
  getApiFanProfileDetail,
  postApiFanProfileAiSummarize,
  postApiFanProfileFactResolve,
  postApiFanProfileSongDelete,
  postApiFanProfileSongUpsert,
} from '@vtsuru/api/generated/fan-profile'
import {
  Badge,
  Button,
  Empty,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  toast,
} from '@vtsuru/ui'
import { AlertTriangle, Check, Loader2, Music, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { formatDateTime, normalizeFanDetail } from './types'

const SCENE_TAGS = ['常点', '代表曲', '学唱中', '进场']

export function FanSongsAndAiTab({
  detail,
  isDemoMode,
  onRefreshed,
  onChanged,
}: {
  detail: FanDetailResponse
  isDemoMode: boolean
  onRefreshed: (nextDetail: FanDetailResponse) => void
  onChanged: () => void
}) {
  const [newSongName, setNewSongName] = useState('')
  const [newSongArtist, setNewSongArtist] = useState('')
  const [newSongScene, setNewSongScene] = useState('常点')
  const [addingSong, setAddingSong] = useState(false)
  const [summarizing, setSummarizing] = useState(false)

  const frequentRequestedSongs = useMemo(() => {
    const counts = new Map<string, number>()
    for (const s of detail.recentSongRequests) {
      const name = s.songName?.trim()
      if (!name) continue
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    const boundNames = new Set(detail.exclusiveSongs.map((s) => s.songName.toLowerCase()))
    return [...counts.entries()]
      .filter(([name]) => !boundNames.has(name.toLowerCase()))
      .toSorted((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([songName, count]) => ({ songName, count }))
  }, [detail.exclusiveSongs, detail.recentSongRequests])

  const handleAddSong = async (songNameOverride?: string) => {
    const name = (songNameOverride ?? newSongName).trim()
    if (!name || addingSong) return
    setAddingSong(true)
    try {
      const created = isDemoMode
        ? {
            id: `song-${Date.now()}`,
            songName: name,
            artist: songNameOverride ? null : newSongArtist.trim() || null,
            sceneTag: newSongScene,
            createdAt: new Date().toISOString(),
          }
        : unwrapOk(
            await postApiFanProfileSongUpsert({
              ouId: detail.canonicalOUId,
              uId: detail.uId ?? undefined,
              latestKnownName: detail.latestKnownName || undefined,
              songName: name,
              artist: songNameOverride ? undefined : newSongArtist.trim() || undefined,
              sceneTag: newSongScene,
            }),
          )
      const exists = detail.exclusiveSongs.some((s) => s.id === created.id)
      const nextSongs = exists
        ? detail.exclusiveSongs.map((s) => (s.id === created.id ? created : s))
        : [created, ...detail.exclusiveSongs]
      onRefreshed({ ...detail, exclusiveSongs: nextSongs })
      if (!songNameOverride) {
        setNewSongName('')
        setNewSongArtist('')
      }
      onChanged()
      toast.success('已关联曲目')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '关联失败')
    } finally {
      setAddingSong(false)
    }
  }

  const handleDeleteSong = async (songId: string) => {
    try {
      if (!isDemoMode) {
        unwrapOk(await postApiFanProfileSongDelete({ ouId: detail.canonicalOUId, songId }))
      }
      onRefreshed({
        ...detail,
        exclusiveSongs: detail.exclusiveSongs.filter((s) => s.id !== songId),
      })
      onChanged()
      toast.success('已移除关联曲目')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移除失败')
    }
  }

  const handleSummarize = async () => {
    if (summarizing) return
    setSummarizing(true)
    try {
      const nextDetail = isDemoMode
        ? {
            ...detail,
            aiSummary:
              detail.aiSummary ||
              '稳定支持的忠实观众，善于在歌回中互动点歌，建议开播后主动问候并留意其喜欢的日系曲目。',
            aiStyle: detail.aiStyle || '温和长陪型',
            aiPersonaTags:
              detail.aiPersonaTags.length > 0 ? detail.aiPersonaTags : ['歌回常客', '高活跃'],
            aiUpdatedAt: new Date().toISOString(),
          }
        : normalizeFanDetail(
            unwrapOk(
              await postApiFanProfileAiSummarize({
                ouId: detail.canonicalOUId,
                uId: detail.uId ?? undefined,
                latestKnownName: detail.latestKnownName || undefined,
              }),
            ),
          )
      onRefreshed(nextDetail)
      toast.success('AI 粉丝画像已刷新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI 画像生成失败')
    } finally {
      setSummarizing(false)
    }
  }

  const handleResolveFact = async (factId: string, accept: boolean) => {
    try {
      let nextDetail: FanDetailResponse
      if (isDemoMode) {
        nextDetail = {
          ...detail,
          pendingFacts: detail.pendingFacts.filter((f) => f.id !== factId),
        }
      } else {
        unwrapOk(
          await postApiFanProfileFactResolve({
            ouId: detail.canonicalOUId,
            factId,
            accept,
          }),
        )
        nextDetail = normalizeFanDetail(
          unwrapOk(await getApiFanProfileDetail({ ouid: detail.canonicalOUId })),
        )
      }
      onRefreshed(nextDetail)
      onChanged()
      toast.success(accept ? '已采纳并写入档案' : '已忽略该条情报')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    }
  }

  return (
    <div className="space-y-4 p-4">
      <div className="space-y-3 rounded-lg border border-border bg-card p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Music className="size-3.5 text-primary" />
          专属关联曲目（{detail.exclusiveSongs.length}）
        </div>

        <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[1fr_110px_100px_auto]">
          <Input
            value={newSongName}
            onChange={(e) => setNewSongName(e.target.value)}
            placeholder="歌曲名称（如：下一个天亮）"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void handleAddSong()
              }
            }}
          />
          <Input
            value={newSongArtist}
            onChange={(e) => setNewSongArtist(e.target.value)}
            placeholder="歌手（选填）"
          />
          <Select
            value={newSongScene}
            onValueChange={(v) => {
              if (v) setNewSongScene(v)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCENE_TAGS.map((t) => (
                <SelectItem
                  key={t}
                  value={t}
                >
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="secondary"
            disabled={addingSong || !newSongName.trim()}
            onClick={() => void handleAddSong()}
          >
            <Plus className="size-3.5" />
            关联
          </Button>
        </div>

        {frequentRequestedSongs.length > 0 ? (
          <div className="space-y-1">
            <div className="text-[11px] text-muted-foreground">
              近期点过的歌（点击一键加入关联曲目）：
            </div>
            <div className="flex flex-wrap gap-1.5">
              {frequentRequestedSongs.map((item) => (
                <Button
                  key={item.songName}
                  size="xs"
                  variant="outline"
                  onClick={() => void handleAddSong(item.songName)}
                >
                  <Plus className="size-3 text-muted-foreground" />
                  {item.songName}
                  {item.count > 1 ? (
                    <span className="ml-1 text-[10px] tabular-nums text-muted-foreground">
                      ×{item.count}
                    </span>
                  ) : null}
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        {detail.exclusiveSongs.length > 0 ? (
          <div className="space-y-1.5">
            {detail.exclusiveSongs.map((song) => (
              <div
                key={song.id}
                className="flex-between gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Badge
                    variant="secondary"
                    size="xs"
                  >
                    {song.sceneTag}
                  </Badge>
                  <span className="truncate font-medium">{song.songName}</span>
                  {song.artist ? (
                    <span className="truncate text-[11px] text-muted-foreground">
                      {song.artist}
                    </span>
                  ) : null}
                </div>
                <SimpleTooltip content="移除关联">
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="移除关联曲目"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => void handleDeleteSong(song.id)}
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </SimpleTooltip>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-card p-3.5">
        <div className="flex-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Sparkles className="size-4 text-[var(--brand)]" />
            AI 粉丝画像归纳
          </div>
          <div className="flex items-center gap-2">
            {detail.aiUpdatedAt ? (
              <span className="text-[11px] tabular-nums text-muted-foreground">
                更新于 {formatDateTime(detail.aiUpdatedAt)}
              </span>
            ) : null}
            <Button
              size="xs"
              variant="secondary"
              disabled={summarizing}
              onClick={() => void handleSummarize()}
            >
              {summarizing ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Sparkles className="size-3 text-[var(--brand)]" />
              )}
              {detail.aiSummary ? '刷新画像' : '生成画像'}
            </Button>
          </div>
        </div>

        {detail.aiSummary ? (
          <>
            <p className="wrap-anywhere text-xs leading-relaxed text-foreground">
              {detail.aiSummary}
            </p>
            {detail.aiStyle ? (
              <div className="text-[11px] text-muted-foreground">
                互动风格：<span className="font-medium text-foreground">{detail.aiStyle}</span>
              </div>
            ) : null}
            {detail.aiPersonaTags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {detail.aiPersonaTags.map((t) => (
                  <Badge
                    key={t}
                    variant="secondary"
                  >
                    {t}
                  </Badge>
                ))}
              </div>
            ) : null}
            {detail.aiSharedMemes.length > 0 ? (
              <div className="space-y-1 border-t border-border pt-1">
                <div className="text-[11px] font-medium text-muted-foreground">
                  共同梗 / 常聊话题
                </div>
                <ul className="list-disc space-y-1 pl-4 text-xs text-foreground">
                  {detail.aiSharedMemes.map((meme) => (
                    <li key={meme}>{meme}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        ) : (
          <Empty description="点击右上角「生成画像」即可基于本直播间弹幕与自填名片自动归纳印象与共同话题" />
        )}
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <AlertTriangle className="size-3.5 text-amber-500" />
          待确认 AI 候选情报（{detail.pendingFacts.length}）
        </div>
        <p className="text-[11px] text-muted-foreground">
          AI 从弹幕/SC
          中提取出的可核实线索（生日、读音、喜好、约定待办、雷区），点击「采纳」后正式入档。
        </p>

        {detail.pendingFacts.length > 0 ? (
          <div className="space-y-2">
            {detail.pendingFacts.map((fact) => (
              <div
                key={fact.id}
                className="space-y-1.5 rounded-md border border-border bg-card p-3"
              >
                <div className="flex-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className="shrink-0"
                    >
                      {fact.label || fact.kind}
                    </Badge>
                    <span className="truncate text-xs font-medium text-foreground">
                      {fact.value}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => void handleResolveFact(fact.id, true)}
                    >
                      <Check className="size-3" />
                      采纳
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-muted-foreground"
                      onClick={() => void handleResolveFact(fact.id, false)}
                    >
                      忽略
                    </Button>
                  </div>
                </div>
                {fact.evidence ? (
                  <p className="wrap-anywhere rounded bg-muted/50 px-2 py-1 text-[11px] text-muted-foreground">
                    原话：「{fact.evidence}」
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <Empty description="暂无待审核的新情报" />
        )}
      </div>
    </div>
  )
}
