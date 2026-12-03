import { unwrapOk } from '@vtsuru/api'
import { GoodsStatus } from '@vtsuru/api/generated'
import { getApiPointGetGoods } from '@vtsuru/api/generated/point'
import {
  Button,
  Checkbox,
  FormField,
  Input,
  NumberField,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Spin,
  Switch,
} from '@vtsuru/ui'
import { ChevronDown, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'

import { withAsParam } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import {
  asArr,
  asBool,
  asNum,
  asStr,
  type BlockEditorProps,
  ListItemShell,
  moveArrayItem,
  withRowKeys,
} from './inspectorShared'

const DEMO_POINT_GOODS: Array<{ id: number; name: string; price: number }> = [
  { id: 101, name: '限定语音包', price: 300 },
  { id: 102, name: '亲签明信片', price: 1200 },
  { id: 103, name: '房管体验卡 (7天)', price: 2500 },
  { id: 104, name: '点歌优先券', price: 500 },
]

function FeaturedGoodsInspector({ block, setProp }: BlockEditorProps) {
  const { account, isDemoMode } = useAccount()
  const p = block.props
  const [goods, setGoods] = useState<Array<{ id: number; name: string; price: number }>>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      if (isDemoMode) {
        queueMicrotask(() => {
          if (!cancelled) setGoods(DEMO_POINT_GOODS)
        })
        return
      }
      const userId = account?.id
      if (!userId) return
      setLoading(true)
      try {
        const response = await getApiPointGetGoods({ id: String(userId) }, withAsParam())
        if (cancelled) return
        const valid = (unwrapOk(response) ?? [])
          .filter((item) => item.status === GoodsStatus.Normal)
          .map((item) => ({ id: item.id, name: item.name, price: item.price }))
        setGoods(valid)
      } catch {
        if (!cancelled) setGoods([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [account?.id, isDemoMode])

  const selectedIds = asArr<number>(p.goodsIds).filter((id) => typeof id === 'number')
  const count = asNum(p.limit ?? p.count, 4)

  const toggleGood = (id: number) => {
    if (selectedIds.includes(id)) {
      setProp(
        'goodsIds',
        selectedIds.filter((item) => item !== id),
      )
    } else if (selectedIds.length < 6) {
      setProp('goodsIds', [...selectedIds, id])
    }
  }

  return (
    <div className="space-y-3">
      <FormField label="区块标题">
        <Input
          value={asStr(p.title, '推荐积分商品')}
          onChange={(e) => setProp('title', e.target.value)}
        />
      </FormField>
      <div className="grid grid-cols-2 gap-2">
        <FormField label="自动展示数量">
          <Select
            value={String(count)}
            onValueChange={(v) => {
              const num = Number(v)
              if (Number.isFinite(num)) {
                setProp('limit', num)
                setProp('count', num)
              }
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[3, 4, 5, 6].map((n) => (
                <SelectItem
                  key={n}
                  value={String(n)}
                >
                  {n} 个
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="排序策略">
          <Select
            value={asStr(p.selection, 'pinned')}
            onValueChange={(v) => {
              if (v) setProp('selection', v)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pinned">优先置顶商品</SelectItem>
              <SelectItem value="available">优先有库存</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <FormField label="手动指定展示商品（最多 6 个）">
        <Popover>
          <PopoverTrigger
            render={
              <Button
                variant="outline"
                className="w-full justify-between font-normal"
              />
            }
          >
            <span className="truncate">
              {selectedIds.length > 0
                ? `已指定 ${selectedIds.length} 个商品`
                : '不指定时按上方策略自动选取'}
            </span>
            <ChevronDown className="size-3.5 opacity-60 shrink-0" />
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-64 p-2 space-y-1 max-h-60 overflow-y-auto scrollbar-thin"
          >
            {loading ? (
              <div className="py-4 flex-center">
                <Spin label="加载商品..." />
              </div>
            ) : goods.length === 0 ? (
              <div className="py-4 text-center text-xs text-muted-foreground">暂无上架积分商品</div>
            ) : (
              goods.map((item) => {
                const checked = selectedIds.includes(item.id)
                return (
                  <div
                    key={item.id}
                    onClick={() => toggleGood(item.id)}
                    className="flex items-center gap-2 rounded px-2 py-1.5 text-xs cursor-pointer hover:bg-muted"
                  >
                    <Checkbox checked={checked} />
                    <span className="flex-1 truncate text-foreground">{item.name}</span>
                    <span className="text-muted-foreground shrink-0 tabular-nums">
                      {item.price} 积分
                    </span>
                  </div>
                )
              })
            )}
          </PopoverContent>
        </Popover>
      </FormField>

      <SettingRow
        variant="compact"
        title="显示商品说明"
      >
        <Switch
          size="sm"
          checked={p.showDescription !== false}
          onCheckedChange={(checked) => setProp('showDescription', checked)}
        />
      </SettingRow>
      <SettingRow
        variant="compact"
        title="显示库存状态"
      >
        <Switch
          size="sm"
          checked={p.showStock !== false}
          onCheckedChange={(checked) => setProp('showStock', checked)}
        />
      </SettingRow>
    </div>
  )
}

export function DataBlockInspectorRouter(props: BlockEditorProps) {
  const { block, setProp } = props
  const p = block.props

  switch (block.type) {
    case 'featuredGoods':
      return <FeaturedGoodsInspector {...props} />

    case 'biliVideos':
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, 'B 站最新投稿')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="展示数量">
              <NumberField
                min={1}
                max={24}
                value={asNum(p.limit ?? p.count, 4)}
                onValueChange={(v) => {
                  if (typeof v === 'number') {
                    setProp('limit', v)
                    setProp('count', v)
                  }
                }}
              />
            </FormField>
            <FormField label="每行列数">
              <NumberField
                min={1}
                max={4}
                value={asNum(p.columns, 2)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('columns', v)
                }}
              />
            </FormField>
          </div>
          <FormField label="标题关键词过滤（可选）">
            <Input
              value={asStr(p.keyword)}
              placeholder="例如：翻唱、切片"
              onChange={(e) => setProp('keyword', e.target.value)}
            />
          </FormField>
          <FormField label="指定合集 ID（可选，0 为全部）">
            <NumberField
              min={0}
              value={asNum(p.seasonId, 0)}
              onValueChange={(v) => {
                if (typeof v === 'number') setProp('seasonId', v)
              }}
            />
          </FormField>
        </div>
      )

    case 'biliInfo':
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, 'B 站频道概览')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="展示风格">
            <Select
              value={asStr(p.variant, 'card')}
              onValueChange={(v) => {
                if (v) setProp('variant', v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="card">大卡片</SelectItem>
                <SelectItem value="compact">紧凑</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <SettingRow
            variant="compact"
            title="显示头像与昵称"
          >
            <Switch
              size="sm"
              checked={p.showAvatar !== false}
              onCheckedChange={(checked) => {
                setProp('showAvatar', checked)
                setProp('showName', checked)
              }}
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="显示空间签名"
          >
            <Switch
              size="sm"
              checked={p.showSign !== false}
              onCheckedChange={(checked) => setProp('showSign', checked)}
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="显示粉丝 / 投币数据"
          >
            <Switch
              size="sm"
              checked={p.showStats !== false}
              onCheckedChange={(checked) => setProp('showStats', checked)}
            />
          </SettingRow>
          <FormField label="B 站个人空间 URL（可选）">
            <Input
              value={asStr(p.spaceUrl)}
              placeholder="https://space.bilibili.com/..."
              onChange={(e) => setProp('spaceUrl', e.target.value)}
            />
          </FormField>
        </div>
      )

    case 'biliDynamics':
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, 'B 站最新动态')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="展示条数">
            <NumberField
              min={1}
              max={15}
              value={asNum(p.limit ?? p.count, 3)}
              onValueChange={(v) => {
                if (typeof v === 'number') {
                  setProp('limit', v)
                  setProp('count', v)
                }
              }}
            />
          </FormField>
          <SettingRow
            variant="compact"
            title="展示动态配图"
          >
            <Switch
              size="sm"
              checked={p.showImages !== false}
              onCheckedChange={(checked) => setProp('showImages', checked)}
            />
          </SettingRow>
        </div>
      )

    case 'videoList': {
      const source = asStr(p.source, 'manual')
      const items = asArr<Record<string, unknown>>(Array.isArray(p.items) ? p.items : p.videos)
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '推荐视频列表')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="数据源">
              <Select
                value={source}
                onValueChange={(v) => {
                  if (v) setProp('source', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">手动维护清单</SelectItem>
                  <SelectItem value="userIndex">同步主页近期视频</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="最多展示">
              <NumberField
                min={1}
                max={50}
                value={asNum(p.maxItems, 6)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('maxItems', v)
                }}
              />
            </FormField>
          </div>
          {source === 'manual' ? (
            <div className="space-y-2">
              <div className="flex-between">
                <span className="text-xs font-medium">视频条目 ({items.length})</span>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    const next = [
                      ...items,
                      { title: '', bvid: '', url: 'https://www.bilibili.com/video/' },
                    ]
                    setProp('items', next)
                    setProp('videos', next)
                  }}
                >
                  <Plus className="size-3" />
                  添加视频
                </Button>
              </div>
              {withRowKeys(items, 'vid').map(({ item, rowKey, pos: idx }) => (
                <ListItemShell
                  key={rowKey}
                  title={asStr(item.title || item.bvid, `视频 ${idx + 1}`)}
                  index={idx}
                  total={items.length}
                  onMoveUp={() => setProp('items', moveArrayItem(items, idx, -1))}
                  onMoveDown={() => setProp('items', moveArrayItem(items, idx, 1))}
                  onDelete={() =>
                    setProp(
                      'items',
                      items.filter((_, i) => i !== idx),
                    )
                  }
                >
                  <Input
                    value={asStr(item.title)}
                    placeholder="视频标题"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, title: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                  <Input
                    value={asStr(item.url)}
                    placeholder="https://www.bilibili.com/video/BV..."
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, url: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                </ListItemShell>
              ))}
            </div>
          ) : null}
        </div>
      )
    }

    case 'songList':
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '精选歌单')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="展示风格">
              <Select
                value={asStr(p.variant, 'compact')}
                onValueChange={(v) => {
                  if (v) setProp('variant', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="compact">紧凑</SelectItem>
                  <SelectItem value="full">完整</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="最多展示曲目">
              <NumberField
                min={3}
                max={30}
                value={asNum(p.limit ?? p.maxItems, 8)}
                onValueChange={(v) => {
                  if (typeof v === 'number') {
                    setProp('limit', v)
                    setProp('maxItems', v)
                  }
                }}
              />
            </FormField>
          </div>
          <SettingRow
            variant="compact"
            title="显示搜索栏"
          >
            <Switch
              size="sm"
              checked={p.showSearch !== false}
              onCheckedChange={(checked) => setProp('showSearch', checked)}
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="显示点歌状态与快捷点歌"
          >
            <Switch
              size="sm"
              checked={p.allowQuickRequest !== false}
              onCheckedChange={(checked) => {
                setProp('allowQuickRequest', checked)
                setProp('showRequestStatus', checked)
              }}
            />
          </SettingRow>
        </div>
      )

    case 'checkInRanking':
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '签到排行')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="展示人数">
            <Select
              value={String(asNum(p.limit ?? p.count, 5))}
              onValueChange={(v) => {
                const n = Number(v)
                if (Number.isFinite(n)) {
                  setProp('limit', n)
                  setProp('count', n)
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="3">前 3 名</SelectItem>
                <SelectItem value="5">前 5 名</SelectItem>
                <SelectItem value="10">前 10 名</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <SettingRow
            variant="compact"
            title="显示本月签到榜"
          >
            <Switch
              size="sm"
              checked={p.showMonthly !== false}
              onCheckedChange={(checked) => setProp('showMonthly', checked)}
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="显示历史累计榜"
          >
            <Switch
              size="sm"
              checked={asBool(p.showTotal, false)}
              onCheckedChange={(checked) => setProp('showTotal', checked)}
            />
          </SettingRow>
        </div>
      )

    case 'videoCollect':
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '进行中的视频征集')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="最多展示活动数">
            <NumberField
              min={1}
              max={6}
              value={asNum(p.count, 3)}
              onValueChange={(v) => {
                if (typeof v === 'number') setProp('count', v)
              }}
            />
          </FormField>
          <SettingRow
            variant="compact"
            title="显示征集说明"
          >
            <Switch
              size="sm"
              checked={p.showDescription !== false}
              onCheckedChange={(checked) => setProp('showDescription', checked)}
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="显示投稿进度"
          >
            <Switch
              size="sm"
              checked={p.showProgress !== false}
              onCheckedChange={(checked) => setProp('showProgress', checked)}
            />
          </SettingRow>
        </div>
      )

    case 'nowPlaying':
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '当前点歌队列')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <SettingRow
            variant="compact"
            title="显示点歌观众昵称"
          >
            <Switch
              size="sm"
              checked={p.showRequester !== false}
              onCheckedChange={(checked) => setProp('showRequester', checked)}
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="展开待唱队列"
          >
            <Switch
              size="sm"
              checked={p.showQueue !== false}
              onCheckedChange={(checked) => setProp('showQueue', checked)}
            />
          </SettingRow>
          {p.showQueue !== false ? (
            <FormField label="待唱显示数量">
              <NumberField
                min={1}
                max={10}
                value={asNum(p.queueLimit, 5)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('queueLimit', v)
                }}
              />
            </FormField>
          ) : null}
        </div>
      )

    case 'liveStatus':
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '直播间状态')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="卡片样式">
            <Select
              value={asStr(p.variant, 'card')}
              onValueChange={(v) => {
                if (v) setProp('variant', v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="card">标准卡片</SelectItem>
                <SelectItem value="compact">紧凑条</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <SettingRow
            variant="compact"
            title="显示直播间标题"
          >
            <Switch
              size="sm"
              checked={p.showTitle !== false}
              onCheckedChange={(checked) => setProp('showTitle', checked)}
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="显示直播分区"
          >
            <Switch
              size="sm"
              checked={p.showArea !== false}
              onCheckedChange={(checked) => setProp('showArea', checked)}
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="显示快捷跳转按钮"
          >
            <Switch
              size="sm"
              checked={p.showButtons !== false}
              onCheckedChange={(checked) => setProp('showButtons', checked)}
            />
          </SettingRow>
        </div>
      )

    case 'streamSchedule':
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '本周直播日程')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="布局样式">
              <Select
                value={asStr(p.layout, 'list')}
                onValueChange={(v) => {
                  if (v) setProp('layout', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="list">日程列表</SelectItem>
                  <SelectItem value="table">周历表格</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="展示周数">
              <NumberField
                min={1}
                max={8}
                value={asNum(p.weeksCount, 1)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('weeksCount', v)
                }}
              />
            </FormField>
          </div>
          <SettingRow
            variant="compact"
            title="显示日历订阅 (ICS)"
          >
            <Switch
              size="sm"
              checked={p.showIcsAction !== false && p.showIcs !== false}
              onCheckedChange={(checked) => {
                setProp('showIcsAction', checked)
                setProp('showIcs', checked)
              }}
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="高亮今日排期"
          >
            <Switch
              size="sm"
              checked={p.highlightToday !== false}
              onCheckedChange={(checked) => setProp('highlightToday', checked)}
            />
          </SettingRow>
        </div>
      )

    case 'danmakuVote':
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '弹幕实时投票')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="投票卡片风格">
              <Select
                value={asStr(p.theme, 'glass')}
                onValueChange={(v) => {
                  if (v) setProp('theme', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="glass">磨砂玻璃</SelectItem>
                  <SelectItem value="neon">霓虹炫彩</SelectItem>
                  <SelectItem value="minimal">极简纯净</SelectItem>
                  <SelectItem value="duel">双人对决</SelectItem>
                  <SelectItem value="light">浅色通透</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="最多展示选项">
              <NumberField
                min={2}
                max={10}
                value={asNum(p.maxDisplay, 6)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('maxDisplay', v)
                }}
              />
            </FormField>
          </div>
          <SettingRow
            variant="compact"
            title="无投票时显示提示"
          >
            <Switch
              size="sm"
              checked={p.showWhenIdle !== false}
              onCheckedChange={(checked) => setProp('showWhenIdle', checked)}
            />
          </SettingRow>
          {p.showWhenIdle !== false ? (
            <FormField label="空闲提示文案">
              <Input
                value={asStr(p.idleText, '当前暂无进行中的弹幕投票')}
                onChange={(e) => setProp('idleText', e.target.value)}
              />
            </FormField>
          ) : null}
        </div>
      )

    case 'queueStatus':
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '实时排队状态')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <SettingRow
            variant="compact"
            title="显示「排队详情」跳转入口"
          >
            <Switch
              size="sm"
              checked={p.showLink !== false}
              onCheckedChange={(checked) => setProp('showLink', checked)}
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="显示等待人数统计"
          >
            <Switch
              size="sm"
              checked={p.showWaitingCount !== false}
              onCheckedChange={(checked) => setProp('showWaitingCount', checked)}
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="紧凑模式"
          >
            <Switch
              size="sm"
              checked={asBool(p.compact, false)}
              onCheckedChange={(checked) => setProp('compact', checked)}
            />
          </SettingRow>
        </div>
      )

    default:
      return null
  }
}
