import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CopyButton,
  DraftSaveBar,
  Empty,
  FormField,
  Input,
  NumberField,
  OverlaySurface,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  Slider,
  Switch,
  toast,
  type OverlaySurfaceStyle,
} from '@vtsuru/ui'
import { ExternalLink, Music2, Play, Plus, X } from 'lucide-react'
import { useState } from 'react'

import {
  getPlatformLabel,
  OBS_STYLE_OPTIONS,
  SEARCH_PLATFORM_OPTIONS,
  type FullMusicRequestSettings,
  type MusicSearchPlatform,
  type WaitingMusicItem,
} from './types'

export function MusicRulesTab({
  draft,
  isDirty,
  isSaving,
  obsStyle,
  obsUrl,
  previewWaiting,
  onObsStyleChange,
  onUpdateDraft,
  onSave,
  onReset,
}: {
  draft: FullMusicRequestSettings
  isDirty: boolean
  isSaving: boolean
  obsStyle: OverlaySurfaceStyle
  obsUrl: string
  previewWaiting: WaitingMusicItem[]
  onObsStyleChange: (style: OverlaySurfaceStyle) => void
  onUpdateDraft: (updater: (d: FullMusicRequestSettings) => void) => void
  onSave: () => Promise<boolean>
  onReset: () => void
}) {
  const [newBlacklistWord, setNewBlacklistWord] = useState('')

  const handleAddBlacklist = () => {
    const kw = newBlacklistWord.trim()
    if (!kw) return
    if (draft.blacklist.includes(kw)) {
      toast.warning('该关键词已在黑名单中')
      setNewBlacklistWord('')
      return
    }
    onUpdateDraft((d) => {
      d.blacklist = [...d.blacklist, kw]
    })
    setNewBlacklistWord('')
  }

  const handleRemoveBlacklist = (kw: string) => {
    onUpdateDraft((d) => {
      d.blacklist = d.blacklist.filter((item) => item !== kw)
    })
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="p-3.5 pb-2">
            <CardTitle className="text-xs font-semibold">弹幕接单与播放规则</CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-1 space-y-3">
            <SettingRow
              title="开启弹幕点歌接单"
              description="关闭后暂停响应观众点歌、切歌与取消弹幕，不影响当前背景播放"
              variant="none"
            >
              <Switch
                checked={draft.enabled}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.enabled = checked
                  })
                }
              />
            </SettingRow>

            <FormField
              label="点歌弹幕前缀"
              description="观众发送「前缀 + 歌名」触发，例如：点歌 晴天"
            >
              <Input
                value={draft.orderPrefix}
                onChange={(e) =>
                  onUpdateDraft((d) => {
                    d.orderPrefix = e.target.value
                  })
                }
                placeholder="点歌"
              />
            </FormField>

            <FormField label="主搜索平台">
              <div className="grid grid-cols-4 gap-1.5">
                {SEARCH_PLATFORM_OPTIONS.map((opt) => (
                  <Button
                    key={opt.value}
                    size="xs"
                    variant={draft.platform === opt.value ? 'brand' : 'outline'}
                    onClick={() =>
                      onUpdateDraft((d) => {
                        d.platform = opt.value as MusicSearchPlatform
                      })
                    }
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            </FormField>

            <SettingRow
              title="主平台无结果时自动回退备用平台"
              description="优先使用主平台，无版权或搜不到时尝试其他可用平台"
              variant="none"
            >
              <Switch
                checked={draft.autoFallbackPlatform}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.autoFallbackPlatform = checked
                  })
                }
              />
            </SettingRow>

            <Separator />

            <SettingRow
              title="优先播放观众点歌"
              description="当前正在播闲置曲库时，收到观众点歌后立即切播"
              variant="none"
            >
              <Switch
                checked={draft.orderMusicFirst}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.orderMusicFirst = checked
                  })
                }
              />
            </SettingRow>

            <SettingRow
              title="空闲时自动播放闲置曲库"
              description="待播点歌播完后自动切回闲置曲库轮播"
              variant="none"
            >
              <Switch
                checked={draft.playMusicWhenFree}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.playMusicWhenFree = checked
                  })
                }
              />
            </SettingRow>

            <SettingRow
              title="闲置歌单轮播同步至 OBS"
              description="开启后空闲播放曲库 BGM 时也在 OBS 展示歌名与歌词"
              variant="none"
            >
              <Switch
                checked={draft.showIdlePlaybackInObs}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.showIdlePlaybackInObs = checked
                  })
                }
              />
            </SettingRow>

            <FormField
              label="默认播放音量"
              extra={`${Math.round(draft.volume * 100)}%`}
            >
              <Slider
                min={0}
                max={100}
                value={Math.round(draft.volume * 100)}
                onValueChange={(val) => {
                  const pct = Array.isArray(val) ? (val[0] ?? 50) : val
                  onUpdateDraft((d) => {
                    d.volume = Math.min(1, Math.max(0, pct / 100))
                  })
                }}
              />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-3.5 pb-2">
            <CardTitle className="text-xs font-semibold">观众门槛与弹幕指令</CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-1 space-y-3">
            <SettingRow
              title="仅允许点播闲置曲库内歌曲"
              description="开启后不再在线搜索外部曲库，只匹配已收录歌曲"
              variant="none"
            >
              <Switch
                checked={draft.onlyAllowLibrary}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.onlyAllowLibrary = checked
                  })
                }
              />
            </SettingRow>

            <SettingRow
              title="要求佩戴粉丝牌"
              description="未佩戴粉丝牌的观众无法点歌（大航海默认放行）"
              variant="none"
            >
              <Switch
                checked={draft.requireFansMedal}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.requireFansMedal = checked
                  })
                }
              />
            </SettingRow>

            <FormField
              label="最低粉丝牌等级"
              description="设为 0 表示不限制牌子等级"
            >
              <NumberField
                min={0}
                max={40}
                value={draft.minFansMedalLevel}
                onValueChange={(v) => {
                  if (v !== null)
                    onUpdateDraft((d) => {
                      d.minFansMedalLevel = v
                    })
                }}
              />
            </FormField>

            <Separator />

            <SettingRow
              title="大航海免冷却"
              description="舰长 / 提督 / 总督不受个人点歌冷却限制"
              variant="none"
            >
              <Switch
                checked={draft.guardIgnoreCooldown}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.guardIgnoreCooldown = checked
                  })
                }
              />
            </SettingRow>

            <SettingRow
              title="大航海点歌自动置顶"
              description="大航海入队时自动置顶到下一首优先播放"
              variant="none"
            >
              <Switch
                checked={draft.guardAutoPin}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.guardAutoPin = checked
                  })
                }
              />
            </SettingRow>

            <Separator />

            <SettingRow
              title="允许观众撤回自己点的歌"
              description="观众发送取消指令可撤回自己最近入队的歌曲"
              variant="none"
            >
              <Switch
                checked={draft.allowCancelCommand}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.allowCancelCommand = checked
                  })
                }
              />
            </SettingRow>

            {draft.allowCancelCommand ? (
              <FormField label="取消点歌指令">
                <Input
                  value={draft.cancelPrefix}
                  onChange={(e) =>
                    onUpdateDraft((d) => {
                      d.cancelPrefix = e.target.value
                    })
                  }
                  placeholder="取消点歌"
                />
              </FormField>
            ) : null}

            <SettingRow
              title="允许弹幕切歌指令"
              description="仅当前点歌人本人、主播或大航海可触发切歌"
              variant="none"
            >
              <Switch
                checked={draft.allowSkipCommand}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.allowSkipCommand = checked
                  })
                }
              />
            </SettingRow>

            {draft.allowSkipCommand ? (
              <FormField label="切歌指令">
                <Input
                  value={draft.skipPrefix}
                  onChange={(e) =>
                    onUpdateDraft((d) => {
                      d.skipPrefix = e.target.value
                    })
                  }
                  placeholder="切歌"
                />
              </FormField>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-3.5 pb-2">
            <CardTitle className="text-xs font-semibold">防刷限频与 OBS 展示</CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-1 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField
                label="个人冷却 (秒)"
                description="0 为不限频"
              >
                <NumberField
                  min={0}
                  max={3600}
                  step={30}
                  value={draft.orderCooldown}
                  onValueChange={(v) => {
                    if (v !== null)
                      onUpdateDraft((d) => {
                        d.orderCooldown = v
                      })
                  }}
                />
              </FormField>
              <FormField
                label="队列总上限"
                description="0 为不限制"
              >
                <NumberField
                  min={0}
                  max={200}
                  value={draft.maxWaitingSize}
                  onValueChange={(v) => {
                    if (v !== null)
                      onUpdateDraft((d) => {
                        d.maxWaitingSize = v
                      })
                  }}
                />
              </FormField>
              <FormField
                label="单人排队上限"
                description="0 为不限制"
              >
                <NumberField
                  min={0}
                  max={20}
                  value={draft.maxSongsPerUser}
                  onValueChange={(v) => {
                    if (v !== null)
                      onUpdateDraft((d) => {
                        d.maxSongsPerUser = v
                      })
                  }}
                />
              </FormField>
            </div>

            <SettingRow
              title="禁止队列内重复点播同首歌"
              description="当前正在播放或待播中已存在该曲目时自动拦截"
              variant="none"
            >
              <Switch
                checked={draft.preventDuplicateInQueue}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.preventDuplicateInQueue = checked
                  })
                }
              />
            </SettingRow>

            <Separator />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="OBS 舞台标题">
                <Input
                  value={draft.obsTitle}
                  onChange={(e) =>
                    onUpdateDraft((d) => {
                      d.obsTitle = e.target.value
                    })
                  }
                  placeholder="点歌机"
                />
              </FormField>
              <FormField
                label="OBS 最多展示待播条数"
                description="0 表示全部展示"
              >
                <NumberField
                  min={0}
                  max={50}
                  value={draft.obsMaxDisplayCount}
                  onValueChange={(v) => {
                    if (v !== null)
                      onUpdateDraft((d) => {
                        d.obsMaxDisplayCount = v
                      })
                  }}
                />
              </FormField>
            </div>

            <SettingRow
              title="OBS 无点歌时自动隐藏"
              description="当前无观众点歌且待播为空时隐藏独立 OBS 源面板"
              variant="none"
            >
              <Switch
                checked={draft.hideWhenEmpty}
                onCheckedChange={(checked) =>
                  onUpdateDraft((d) => {
                    d.hideWhenEmpty = checked
                  })
                }
              />
            </SettingRow>

            <Separator />

            <FormField
              label="歌曲关键词黑名单"
              description="命中歌名或歌手关键词的弹幕点歌将被拦截"
            >
              <div className="flex items-center gap-2">
                <Input
                  value={newBlacklistWord}
                  onChange={(e) => setNewBlacklistWord(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddBlacklist()
                  }}
                  placeholder="输入禁点歌名或歌手关键词"
                  className="flex-1 min-w-0"
                />
                <Button
                  variant="outline"
                  onClick={handleAddBlacklist}
                >
                  <Plus className="size-3.5" />
                  添加
                </Button>
              </div>
            </FormField>

            {draft.blacklist.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {draft.blacklist.map((kw) => (
                  <Badge
                    key={kw}
                    variant="destructive"
                    className="gap-1 pr-1"
                  >
                    <span>{kw}</span>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={`移除关键词 ${kw}`}
                      onClick={() => handleRemoveBlacklist(kw)}
                    >
                      <X className="size-2.5" />
                    </Button>
                  </Badge>
                ))}
              </div>
            ) : (
              <Empty
                title="黑名单当前为空"
                className="py-3"
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-3.5 pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold">OBS 浏览器源预览</CardTitle>
            <div className="flex items-center gap-1.5">
              <CopyButton
                text={obsUrl}
                label="复制地址"
                toastMessage="OBS 点歌机地址已复制"
              />
              <Button
                size="xs"
                variant="outline"
                onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="size-3" />
                新窗口打开
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-3.5 pt-1 space-y-3">
            <FormField label="叠加样式预设">
              <Select
                value={obsStyle}
                onValueChange={(val) => {
                  if (val) onObsStyleChange(val as OverlaySurfaceStyle)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OBS_STYLE_OPTIONS.map((opt) => (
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

            <div className="rounded-lg border border-border bg-zinc-900 p-3 min-h-60 flex flex-col">
              <OverlaySurface
                overlayStyle={obsStyle}
                padding="none"
                className="flex flex-1 flex-col overflow-hidden"
              >
                <div className="flex-between px-3.5 py-2.5 border-b border-white/10">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Music2 className="size-3.5 text-brand" />
                    <span>{draft.obsTitle || '点歌机'}</span>
                  </div>
                  <Badge variant="secondary">{previewWaiting.length} 首</Badge>
                </div>
                <div className="p-2.5 space-y-1.5">
                  {previewWaiting.length === 0 ? (
                    <div className="py-10 text-center text-xs opacity-60">点歌队列为空</div>
                  ) : (
                    previewWaiting.slice(0, 5).map((item, idx) => (
                      <div
                        key={item.requestId}
                        className="flex items-center gap-2 rounded-md bg-white/5 px-2.5 py-1.5 text-xs"
                      >
                        <span className="w-4 text-center font-mono">
                          {idx === 0 ? <Play className="size-3 inline fill-current" /> : idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-medium truncate">{item.music.name}</div>
                          <div className="text-[11px] opacity-70 truncate">
                            {item.music.author.join('/') || getPlatformLabel(item.music.from)} ·
                            点歌：
                            {item.from.name}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </OverlaySurface>
            </div>
          </CardContent>
        </Card>
      </div>

      <DraftSaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        onSave={() => void onSave()}
        onReset={onReset}
      />
    </div>
  )
}
