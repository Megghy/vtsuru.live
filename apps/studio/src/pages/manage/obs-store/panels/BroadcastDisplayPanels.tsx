import { getDefaultApiClient } from '@vtsuru/api'
import type {
  ResponseResultOfIEnumerableOfResponseVideoCollectModel,
  ResponseVideoCollectModel,
} from '@vtsuru/api/generated'
import {
  boolVal,
  numVal,
  recVal,
  strVal,
  type WidgetPanelProps,
} from '@vtsuru/obs-controls/panel-utils'
import {
  Badge,
  Button,
  ColorPicker,
  FormField,
  GoogleFontPicker,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { ChevronLeft, ChevronRight, Pause, Play, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'

import { OBS_WIDGET_THEME_OPTIONS } from '../types'

const LIVE_HUD_METRICS: Array<{ key: string; label: string }> = [
  { key: 'onlineRank', label: '高能/在线人数' },
  { key: 'totalLikes', label: '本场点赞数' },
  { key: 'watchedCount', label: '看过人数' },
  { key: 'fansCount', label: '粉丝总数' },
  { key: 'guardCount', label: '大航海人数' },
  { key: 'liveDuration', label: '开播时长' },
  { key: 'danmakuCount', label: '累计弹幕条数' },
]

function SharedStyleGrid({
  state,
  patchState,
  defaultAccent = '#38bdf8',
}: {
  state: Record<string, unknown>
  patchState: (patch: Record<string, unknown>) => void
  defaultAccent?: string
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <FormField label="视觉主题">
        <Select
          value={strVal(state, 'theme', 'card')}
          onValueChange={(v) => {
            if (v) patchState({ theme: v })
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OBS_WIDGET_THEME_OPTIONS.map((opt) => (
              <SelectItem
                key={opt.value}
                value={opt.value}
              >
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="强调色">
        <ColorPicker
          value={strVal(state, 'accentColor', defaultAccent)}
          onChange={(v) => patchState({ accentColor: v })}
        />
      </FormField>
      <FormField label="字体">
        <GoogleFontPicker
          value={strVal(state, 'fontFamily', '')}
          onChange={(v) => patchState({ fontFamily: v })}
        />
      </FormField>
    </div>
  )
}

export function LiveHudPanel({ state, patchState }: WidgetPanelProps) {
  const visibleMetrics = recVal(state, 'visibleMetrics')

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="布局形态">
          <Select
            value={strVal(state, 'layout', 'pill')}
            onValueChange={(v) => {
              if (v) patchState({ layout: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pill">横向胶囊 (Pill)</SelectItem>
              <SelectItem value="card">数据卡片 (Card)</SelectItem>
              <SelectItem value="vertical">竖向挂条 (Vertical)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="显示尺寸">
          <Select
            value={strVal(state, 'size', 'standard')}
            onValueChange={(v) => {
              if (v) patchState({ size: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="compact">紧凑 (Compact)</SelectItem>
              <SelectItem value="standard">标准 (Standard)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="开播角标文案">
          <Input
            value={strVal(state, 'liveLabel', 'LIVE')}
            onChange={(e) => patchState({ liveLabel: e.target.value })}
          />
        </FormField>
      </div>

      <SharedStyleGrid
        state={state}
        patchState={patchState}
      />

      <div className="space-y-1 pt-2 border-t border-border/60">
        <SettingRow
          title="显示呼吸直播指示点"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showLiveDot', true)}
            onCheckedChange={(v) => patchState({ showLiveDot: v })}
          />
        </SettingRow>
        <SettingRow
          title="未连接数据时展示示例数值"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'useSampleData', true)}
            onCheckedChange={(v) => patchState({ useSampleData: v })}
          />
        </SettingRow>
      </div>

      <div className="pt-2 border-t border-border/60 space-y-1">
        <div className="text-xs font-medium text-muted-foreground mb-1">展示指标开关</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          {LIVE_HUD_METRICS.map((item) => (
            <SettingRow
              key={item.key}
              title={item.label}
              variant="compact"
            >
              <Switch
                checked={visibleMetrics[item.key] !== false}
                onCheckedChange={(v) =>
                  patchState({
                    visibleMetrics: {
                      ...visibleMetrics,
                      [item.key]: v,
                    },
                  })
                }
              />
            </SettingRow>
          ))}
        </div>
      </div>
    </div>
  )
}

export function GiftBoardPanel({ state, patchState }: WidgetPanelProps) {
  const viewMode = strVal(state, 'viewMode', 'ranking')

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="默认视图">
          <Select
            value={viewMode}
            onValueChange={(v) => {
              if (v) patchState({ viewMode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ranking">投喂贡献榜</SelectItem>
              <SelectItem value="thanks">实时感谢流</SelectItem>
              <SelectItem value="guards">大航海列表</SelectItem>
              <SelectItem value="auto_cycle">自动轮播全部</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="轮播间隔 (秒)">
          <NumberField
            value={numVal(state, 'cycleIntervalSec', 10)}
            min={3}
            max={120}
            onValueChange={(v) => patchState({ cycleIntervalSec: v ?? 10 })}
          />
        </FormField>
        <FormField label="最大展示条目数">
          <NumberField
            value={numVal(state, 'maxItems', 8)}
            min={1}
            max={30}
            onValueChange={(v) => patchState({ maxItems: v ?? 8 })}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="投喂榜标题">
          <Input
            value={strVal(state, 'titleRanking', '本场投喂排行')}
            onChange={(e) => patchState({ titleRanking: e.target.value })}
          />
        </FormField>
        <FormField label="感谢流标题">
          <Input
            value={strVal(state, 'titleThanks', '实时感谢流')}
            onChange={(e) => patchState({ titleThanks: e.target.value })}
          />
        </FormField>
        <FormField label="大航海标题">
          <Input
            value={strVal(state, 'titleGuards', '本场大航海')}
            onChange={(e) => patchState({ titleGuards: e.target.value })}
          />
        </FormField>
      </div>

      <SharedStyleGrid
        state={state}
        patchState={patchState}
        defaultAccent="#f59e0b"
      />

      <div className="space-y-1 pt-2 border-t border-border/60">
        <SettingRow
          title="显示用户头像"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showAvatar', true)}
            onCheckedChange={(v) => patchState({ showAvatar: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示投喂金额/电池"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showPrice', true)}
            onCheckedChange={(v) => patchState({ showPrice: v })}
          />
        </SettingRow>
        <SettingRow
          title="列表超出时自动滚动"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'autoScroll', true)}
            onCheckedChange={(v) => patchState({ autoScroll: v })}
          />
        </SettingRow>
        <SettingRow
          title="无记录时显示示例数据"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showEmptySample', true)}
            onCheckedChange={(v) => patchState({ showEmptySample: v })}
          />
        </SettingRow>
      </div>

      <div className="flex justify-end pt-2 border-t border-border/60">
        <Button
          variant="outline"
          onClick={() => patchState({ ranking: [], thanks: [], guards: [] })}
        >
          清空当前场次记录
        </Button>
      </div>
    </div>
  )
}

export function SchedulePanel({ state, patchState }: WidgetPanelProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="主标题">
          <Input
            value={strVal(state, 'title', '本周直播日程')}
            onChange={(e) => patchState({ title: e.target.value })}
          />
        </FormField>
        <FormField label="副标题">
          <Input
            value={strVal(state, 'subtitle', '')}
            onChange={(e) => patchState({ subtitle: e.target.value })}
            placeholder="可选说明"
          />
        </FormField>
        <FormField label="排版布局">
          <Select
            value={strVal(state, 'layout', 'list')}
            onValueChange={(v) => {
              if (v) patchState({ layout: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="list">纵向清单 (List)</SelectItem>
              <SelectItem value="cards">网格卡片 (Cards)</SelectItem>
              <SelectItem value="strip">7 日横条 (Strip)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="空日程显示文案">
          <Input
            value={strVal(state, 'restDayText', '休息日')}
            onChange={(e) => patchState({ restDayText: e.target.value })}
          />
        </FormField>
      </div>

      <FormField label="自动拉取周期 (分钟)">
        <NumberField
          value={numVal(state, 'refreshIntervalMinutes', 10)}
          min={1}
          max={120}
          onValueChange={(v) => patchState({ refreshIntervalMinutes: v ?? 10 })}
        />
      </FormField>

      <SharedStyleGrid
        state={state}
        patchState={patchState}
      />

      <div className="space-y-1 pt-2 border-t border-border/60">
        <SettingRow
          title="高亮当日日程"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'highlightToday', true)}
            onCheckedChange={(v) => patchState({ highlightToday: v })}
          />
        </SettingRow>
        <SettingRow
          title="隐藏休息日"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'hideEmptyDays', false)}
            onCheckedChange={(v) => patchState({ hideEmptyDays: v })}
          />
        </SettingRow>
        <SettingRow
          title="无排班数据时展示示例"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'useSampleData', true)}
            onCheckedChange={(v) => patchState({ useSampleData: v })}
          />
        </SettingRow>
      </div>
    </div>
  )
}

export function NowPlayingPanel({ state, patchState }: WidgetPanelProps) {
  const source = strVal(state, 'source', 'manual')
  const isPlaying = boolVal(state, 'isPlaying', true)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="曲目数据源">
          <Select
            value={source}
            onValueChange={(v) => {
              if (v) patchState({ source: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="music_request">同步点歌机实时播放状态</SelectItem>
              <SelectItem value="manual">手动填写歌曲与 LRC 歌词</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="展现形态">
          <Select
            value={strVal(state, 'layout', 'vinyl')}
            onValueChange={(v) => {
              if (v) patchState({ layout: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="vinyl">黑胶唱片 (Vinyl)</SelectItem>
              <SelectItem value="bar">紧凑播放条 (Bar)</SelectItem>
              <SelectItem value="lyric">大字歌词条 (Lyric)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>

      {source === 'manual' ? (
        <div className="space-y-4 rounded-lg border border-border/70 p-3 bg-muted/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">手动曲目与时间轴控制</span>
            <div className="flex items-center gap-2">
              <Button
                variant={isPlaying ? 'outline' : 'default'}
                onClick={() => patchState({ isPlaying: !isPlaying })}
              >
                {isPlaying ? <Pause className="w-4 h-4 mr-1" /> : <Play className="w-4 h-4 mr-1" />}
                {isPlaying ? '暂停' : '播放'}
              </Button>
              <Button
                variant="outline"
                onClick={() => patchState({ elapsedSec: 0 })}
              >
                归零进度
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="歌曲名称">
              <Input
                value={strVal(state, 'title', '')}
                onChange={(e) => patchState({ title: e.target.value })}
              />
            </FormField>
            <FormField label="歌手 / 创作者">
              <Input
                value={strVal(state, 'artist', '')}
                onChange={(e) => patchState({ artist: e.target.value })}
              />
            </FormField>
            <FormField label="封面图 URL">
              <Input
                value={strVal(state, 'coverUrl', '')}
                onChange={(e) => patchState({ coverUrl: e.target.value })}
                placeholder="https://..."
              />
            </FormField>
            <FormField label="点歌人">
              <Input
                value={strVal(state, 'requester', '')}
                onChange={(e) => patchState({ requester: e.target.value })}
              />
            </FormField>
            <FormField label="总时长 (秒)">
              <NumberField
                value={numVal(state, 'durationSec', 260)}
                min={1}
                max={7200}
                onValueChange={(v) => patchState({ durationSec: v ?? 260 })}
              />
            </FormField>
            <FormField label="当前进度 (秒)">
              <NumberField
                value={numVal(state, 'elapsedSec', 0)}
                min={0}
                max={numVal(state, 'durationSec', 260)}
                onValueChange={(v) => patchState({ elapsedSec: v ?? 0 })}
              />
            </FormField>
          </div>

          <FormField
            label="LRC 时间轴歌词"
            description="支持标准 [mm:ss.xx] 格式逐行滚动"
          >
            <Textarea
              rows={5}
              value={strVal(state, 'lyricsText', '')}
              onChange={(e) => patchState({ lyricsText: e.target.value })}
            />
          </FormField>
        </div>
      ) : null}

      <SharedStyleGrid
        state={state}
        patchState={patchState}
      />

      <div className="space-y-1 pt-2 border-t border-border/60">
        <SettingRow
          title="循环播放时间轴"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'loopPlayback', true)}
            onCheckedChange={(v) => patchState({ loopPlayback: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示点歌人信息"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showRequester', true)}
            onCheckedChange={(v) => patchState({ showRequester: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示进度条与时间"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showProgress', true)}
            onCheckedChange={(v) => patchState({ showProgress: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示音频律动波形"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showVisualizer', true)}
            onCheckedChange={(v) => patchState({ showVisualizer: v })}
          />
        </SettingRow>
      </div>
    </div>
  )
}

export function PointShowcasePanel({ state, patchState }: WidgetPanelProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="展示模式">
          <Select
            value={strVal(state, 'mode', 'cycle')}
            onValueChange={(v) => {
              if (v) patchState({ mode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="cycle">商城与签到榜轮播</SelectItem>
              <SelectItem value="goods">仅积分商城商品</SelectItem>
              <SelectItem value="checkin">仅连续签到榜</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="标题">
          <Input
            value={strVal(state, 'title', '积分商城 · 签到榜')}
            onChange={(e) => patchState({ title: e.target.value })}
          />
        </FormField>
        <FormField label="底部引导文案">
          <Input
            value={strVal(state, 'ctaText', '直播间发送「签到」领积分兑换好礼')}
            onChange={(e) => patchState({ ctaText: e.target.value })}
          />
        </FormField>
        <FormField label="轮播切换秒数">
          <NumberField
            value={numVal(state, 'rotateIntervalSeconds', 8)}
            min={3}
            max={60}
            onValueChange={(v) => patchState({ rotateIntervalSeconds: v ?? 8 })}
          />
        </FormField>
        <FormField label="最大展示条数">
          <NumberField
            value={numVal(state, 'maxItems', 5)}
            min={1}
            max={20}
            onValueChange={(v) => patchState({ maxItems: v ?? 5 })}
          />
        </FormField>
      </div>

      <SharedStyleGrid
        state={state}
        patchState={patchState}
        defaultAccent="#f59e0b"
      />

      <SettingRow
        title="无积分商品/签到记录时使用示例数据"
        variant="compact"
      >
        <Switch
          checked={boolVal(state, 'useSampleData', true)}
          onCheckedChange={(v) => patchState({ useSampleData: v })}
        />
      </SettingRow>
    </div>
  )
}

export function VideoCollectPanel({ state, patchState, isDemoMode }: WidgetPanelProps) {
  const mode = strVal(state, 'mode', 'watch')
  const selectedTableId = strVal(state, 'selectedTableId', '')
  const currentIndex = numVal(state, 'currentIndex', 0)

  const [tables, setTables] = useState<ResponseVideoCollectModel[]>([])
  const [loadingTables, setLoadingTables] = useState(false)

  const loadTables = async () => {
    await Promise.resolve()
    if (isDemoMode) {
      setTables([
        {
          id: 'demo-vc-1',
          owner: { id: 0, name: '演示主播', isBiliAuthed: false },
          shortId: 'demo',
          name: '一周年活动视频征集',
          description: '演示视频征集表',
          createAt: 0,
          startAt: 0,
          endAt: 0,
          videoCount: 12,
          maxVideoCount: 100,
          minVideoDuration: 0,
          maxVideoDuration: 600,
          allowedPartitions: [],
          allowUnregisteredUser: true,
          maxVideoPerUser: 3,
          requireDescription: false,
          duplicatePolicy: 0,
          isFinish: false,
        },
      ])
      return
    }
    setLoadingTables(true)
    try {
      const res =
        await getDefaultApiClient().request<ResponseResultOfIEnumerableOfResponseVideoCollectModel>(
          '/api/video-collect/get-all',
          { method: 'GET' },
        )
      if (res.code === 200 && Array.isArray(res.data)) {
        setTables(res.data)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载视频征集列表失败')
    } finally {
      setLoadingTables(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      await Promise.resolve()
      if (cancelled) return
      if (isDemoMode) {
        setTables([
          {
            id: 'demo-vc-1',
            owner: { id: 0, name: '演示主播', isBiliAuthed: false },
            shortId: 'demo',
            name: '一周年活动视频征集',
            description: '演示视频征集表',
            createAt: 0,
            startAt: 0,
            endAt: 0,
            videoCount: 12,
            maxVideoCount: 100,
            minVideoDuration: 0,
            maxVideoDuration: 600,
            allowedPartitions: [],
            allowUnregisteredUser: true,
            maxVideoPerUser: 3,
            requireDescription: false,
            duplicatePolicy: 0,
            isFinish: false,
          },
        ])
        return
      }
      setLoadingTables(true)
      try {
        const res =
          await getDefaultApiClient().request<ResponseResultOfIEnumerableOfResponseVideoCollectModel>(
            '/api/video-collect/get-all',
            { method: 'GET' },
          )
        if (!cancelled && res.code === 200 && Array.isArray(res.data)) {
          setTables(res.data)
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : '加载视频征集列表失败')
        }
      } finally {
        if (!cancelled) setLoadingTables(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isDemoMode])

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="运行模式">
          <Select
            value={mode}
            onValueChange={(v) => {
              if (v) patchState({ mode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="watch">鉴赏卡片模式 (Watch)</SelectItem>
              <SelectItem value="summary">征集进度总览 (Summary)</SelectItem>
              <SelectItem value="manual">手动填写信息 (Manual)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="左上角徽标文案">
          <Input
            value={strVal(state, 'badgeLabel', '正在鉴赏')}
            onChange={(e) => patchState({ badgeLabel: e.target.value })}
          />
        </FormField>
      </div>

      {mode !== 'manual' ? (
        <div className="space-y-3 rounded-lg border border-border/70 p-3 bg-muted/20">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <FormField label="关联视频征集表">
                <Select
                  value={selectedTableId}
                  onValueChange={(v) => patchState({ selectedTableId: v ?? '' })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="请选择征集表（默认取最新开启项）" />
                  </SelectTrigger>
                  <SelectContent>
                    {tables.map((t) => (
                      <SelectItem
                        key={t.id}
                        value={t.id}
                      >
                        {t.name} ({t.videoCount} 稿)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </div>
            <Button
              variant="outline"
              disabled={loadingTables}
              onClick={() => void loadTables()}
            >
              <RefreshCw className="w-4 h-4 mr-1" />
              刷新
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <FormField label="当前序号索引">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => patchState({ currentIndex: Math.max(0, currentIndex - 1) })}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <NumberField
                  value={currentIndex}
                  min={0}
                  onValueChange={(v) => patchState({ currentIndex: v ?? 0 })}
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => patchState({ currentIndex: currentIndex + 1 })}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </FormField>
            <FormField label="指定 BV 号（优先于索引）">
              <Input
                value={strVal(state, 'currentBvid', '')}
                onChange={(e) => patchState({ currentBvid: e.target.value })}
                placeholder="例如 BV1xx411c7mD"
              />
            </FormField>
          </div>
          {tables.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {tables.slice(0, 4).map((t) => (
                <Badge
                  key={t.id}
                  variant={selectedTableId === t.id ? 'default' : 'outline'}
                >
                  {t.name} · {t.videoCount} 条
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-border/70 p-3 bg-muted/20">
          <FormField label="手动视频标题">
            <Input
              value={strVal(state, 'manualTitle', '')}
              onChange={(e) => patchState({ manualTitle: e.target.value })}
            />
          </FormField>
          <FormField label="序号角标">
            <Input
              value={strVal(state, 'manualIndexLabel', '1 / 12')}
              onChange={(e) => patchState({ manualIndexLabel: e.target.value })}
            />
          </FormField>
          <FormField label="投稿观众">
            <Input
              value={strVal(state, 'manualSender', '')}
              onChange={(e) => patchState({ manualSender: e.target.value })}
            />
          </FormField>
          <FormField label="原作者 UP 主">
            <Input
              value={strVal(state, 'manualUpName', '')}
              onChange={(e) => patchState({ manualUpName: e.target.value })}
            />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="推荐寄语">
              <Textarea
                rows={2}
                value={strVal(state, 'manualMessage', '')}
                onChange={(e) => patchState({ manualMessage: e.target.value })}
              />
            </FormField>
          </div>
        </div>
      )}

      <SharedStyleGrid
        state={state}
        patchState={patchState}
        defaultAccent="#ec4899"
      />

      <div className="space-y-1 pt-2 border-t border-border/60">
        <SettingRow
          title="显示观众推荐寄语"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showMessage', true)}
            onCheckedChange={(v) => patchState({ showMessage: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示原作 UP 主"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showUpName', true)}
            onCheckedChange={(v) => patchState({ showUpName: v })}
          />
        </SettingRow>
        <SettingRow
          title="无征集内容时使用示例"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'useSampleData', true)}
            onCheckedChange={(v) => patchState({ useSampleData: v })}
          />
        </SettingRow>
      </div>
    </div>
  )
}
