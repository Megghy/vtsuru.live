import { useSettingDraft } from '@vtsuru/api'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  DraftSaveBar,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
  toast,
} from '@vtsuru/ui'
import { Plus, X } from 'lucide-react'
import { useState } from 'react'

import { saveAccountSetting } from '../../../auth/account'
import { createDefaultFullSongRequestSettings, type FullSongRequestSettings } from './types'

function normalizeFullSongRequest(
  raw: Partial<FullSongRequestSettings> | null | undefined,
): FullSongRequestSettings {
  const base = createDefaultFullSongRequestSettings()
  return {
    ...base,
    ...raw,
    orderPrefix: (raw?.orderPrefix ?? base.orderPrefix).trim() || '点歌',
    queueMaxSize: Math.max(1, raw?.queueMaxSize ?? base.queueMaxSize),
    maxSongsPerUserInQueue: Math.max(0, raw?.maxSongsPerUserInQueue ?? base.maxSongsPerUserInQueue),
    fanMedalMinLevel: Math.max(0, raw?.fanMedalMinLevel ?? base.fanMedalMinLevel),
    scMinPrice: Math.max(0, raw?.scMinPrice ?? base.scMinPrice),
    minGiftPrice: Math.max(0, raw?.minGiftPrice ?? base.minGiftPrice),
    cooldownSecond: Math.max(0, raw?.cooldownSecond ?? base.cooldownSecond),
    songNameBlacklist: [...(raw?.songNameBlacklist ?? base.songNameBlacklist)],
  }
}

export function LiveRequestSettingsTab({
  source,
  moduleEnabled,
  isDemoMode,
  onToggleModule,
  onSaved,
}: {
  source: FullSongRequestSettings
  moduleEnabled: boolean
  isDemoMode: boolean
  onToggleModule: (enabled: boolean) => Promise<void>
  onSaved: (next: FullSongRequestSettings) => void
}) {
  const [togglingModule, setTogglingModule] = useState(false)
  const [newBlacklistWord, setNewBlacklistWord] = useState('')

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } =
    useSettingDraft<FullSongRequestSettings>({
      source,
      normalize: normalizeFullSongRequest,
      onSave: async (normalized) => {
        await saveAccountSetting('SongRequest', normalized, isDemoMode)
        onSaved(normalized)
        toast.success('弹幕点播规则已保存')
        return true
      },
    })

  const handleModuleSwitch = async (checked: boolean) => {
    setTogglingModule(true)
    try {
      await onToggleModule(checked)
    } finally {
      setTogglingModule(false)
    }
  }

  const handleAddBlacklist = () => {
    const word = newBlacklistWord.trim()
    if (!word) return
    if (!draft.songNameBlacklist.includes(word)) {
      updateDraft((d) => {
        d.songNameBlacklist = [...d.songNameBlacklist, word]
      })
    }
    setNewBlacklistWord('')
  }

  const handleRemoveBlacklist = (word: string) => {
    updateDraft((d) => {
      d.songNameBlacklist = d.songNameBlacklist.filter((w) => w !== word)
    })
  }

  return (
    <div className="space-y-3.5">
      <Card>
        <CardHeader className="p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">基础开关、指令与队列上限</CardTitle>
        </CardHeader>
        <CardContent className="p-3.5 pt-2 space-y-3">
          <SettingRow
            title="启用弹幕点播模块"
            description="关闭后将暂停接收弹幕点歌与公开网页点歌请求（立即生效）"
            variant="compact"
          >
            <Switch
              checked={moduleEnabled}
              disabled={togglingModule}
              onCheckedChange={(checked) => void handleModuleSwitch(checked)}
            />
          </SettingRow>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FormField label="点播指令前缀">
              <Input
                value={draft.orderPrefix}
                onChange={(e) =>
                  updateDraft((d) => {
                    d.orderPrefix = e.target.value
                  })
                }
                placeholder="例如：点歌"
              />
            </FormField>
            <FormField label="最大等待队列长度">
              <NumberField
                min={1}
                max={300}
                value={draft.queueMaxSize}
                onValueChange={(v) => {
                  if (v !== null)
                    updateDraft((d) => {
                      d.queueMaxSize = v
                    })
                }}
              />
            </FormField>
            <FormField label="单人待唱上限（0 不限）">
              <NumberField
                min={0}
                max={30}
                value={draft.maxSongsPerUserInQueue}
                onValueChange={(v) => {
                  if (v !== null)
                    updateDraft((d) => {
                      d.maxSongsPerUserInQueue = v
                    })
                }}
              />
            </FormField>
            <FormField label="默认队列排序规则">
              <Select
                value={String(draft.sortType)}
                onValueChange={(v) => {
                  if (v !== null)
                    updateDraft((d) => {
                      d.sortType = Number(v)
                    })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">按点播时间顺序</SelectItem>
                  <SelectItem value="1">付费 / SC 优先</SelectItem>
                  <SelectItem value="0">大航海等级优先</SelectItem>
                  <SelectItem value="3">粉丝牌等级优先</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <SettingRow
              title="仅在开播时允许点播"
              description="下播期间自动拒收直播间弹幕点歌"
              variant="compact"
            >
              <Switch
                checked={draft.enableOnStreaming}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.enableOnStreaming = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="仅限歌单内曲目"
              description="仅接受主播公开歌单中已收录的歌曲名"
              variant="compact"
            >
              <Switch
                checked={draft.onlyAllowSongList}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.onlyAllowSongList = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="允许所有普通弹幕点播"
              description="关闭后仅符合下方舰长或粉丝牌条件的观众可点歌"
              variant="compact"
            >
              <Switch
                checked={draft.allowAllDanmaku}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.allowAllDanmaku = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="允许公开歌单页自助点歌"
              description="观众在公开歌单页点击按钮即可发起点播"
              variant="compact"
            >
              <Switch
                checked={draft.allowFromWeb}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.allowFromWeb = checked
                  })
                }
              />
            </SettingRow>
          </div>

          {!draft.allowAllDanmaku ? (
            <div className="rounded-lg border border-border/70 bg-muted/25 p-3 space-y-2.5 text-xs">
              <div className="flex items-center gap-4 flex-wrap">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={draft.needWearFanMedal}
                    onCheckedChange={(v) =>
                      updateDraft((d) => {
                        d.needWearFanMedal = Boolean(v)
                      })
                    }
                  />
                  <span>需要佩戴粉丝牌</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={draft.needJianzhang}
                    onCheckedChange={(v) =>
                      updateDraft((d) => {
                        d.needJianzhang = Boolean(v)
                      })
                    }
                  />
                  <span>允许舰长</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={draft.needTidu}
                    onCheckedChange={(v) =>
                      updateDraft((d) => {
                        d.needTidu = Boolean(v)
                      })
                    }
                  />
                  <span>允许提督</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={draft.needZongdu}
                    onCheckedChange={(v) =>
                      updateDraft((d) => {
                        d.needZongdu = Boolean(v)
                      })
                    }
                  />
                  <span>允许总督</span>
                </label>
              </div>
              {draft.needWearFanMedal ? (
                <FormField
                  label="最低粉丝牌等级"
                  className="max-w-52"
                >
                  <NumberField
                    min={0}
                    max={40}
                    value={draft.fanMedalMinLevel}
                    onValueChange={(v) => {
                      if (v !== null)
                        updateDraft((d) => {
                          d.fanMedalMinLevel = v
                        })
                    }}
                  />
                </FormField>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">SC 醒目留言、礼物与积分插队</CardTitle>
        </CardHeader>
        <CardContent className="p-3.5 pt-2 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <SettingRow
              title="允许 SuperChat (SC) 点播"
              description="醒目留言附带点播前缀时直接入队"
              variant="compact"
            >
              <Switch
                checked={draft.allowSC}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.allowSC = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="SC 优先插队且无视队列上限"
              description="SC 点歌跳过人数限制与普通门槛并优先排在队列前位"
              variant="compact"
            >
              <Switch
                checked={draft.scIgnoreLimit}
                disabled={!draft.allowSC}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.scIgnoreLimit = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="启用积分点播"
              description="观众发起点歌时扣除指定数量积分"
              variant="compact"
            >
              <Switch
                checked={draft.enablePointRequest}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.enablePointRequest = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="允许使用积分插队"
              description="支持发送插队关键词或在公开歌单页加价插队"
              variant="compact"
            >
              <Switch
                checked={draft.allowPointPriority}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.allowPointPriority = checked
                  })
                }
              />
            </SettingRow>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <FormField label="SC 最低金额（元）">
              <NumberField
                min={0}
                max={2000}
                step={10}
                disabled={!draft.allowSC}
                value={draft.scMinPrice}
                onValueChange={(v) => {
                  if (v !== null)
                    updateDraft((d) => {
                      d.scMinPrice = v
                    })
                }}
              />
            </FormField>
            <FormField label="点播消耗积分">
              <NumberField
                min={0}
                max={100000}
                step={10}
                disabled={!draft.enablePointRequest}
                value={draft.pointRequestCost}
                onValueChange={(v) => {
                  if (v !== null)
                    updateDraft((d) => {
                      d.pointRequestCost = v
                    })
                }}
              />
            </FormField>
            <FormField label="插队触发前缀">
              <Input
                disabled={!draft.allowPointPriority}
                value={draft.pointPriorityKeyword}
                onChange={(e) =>
                  updateDraft((d) => {
                    d.pointPriorityKeyword = e.target.value
                  })
                }
                placeholder="例如：插队"
              />
            </FormField>
            <FormField label="插队额外消耗积分">
              <NumberField
                min={0}
                max={100000}
                step={10}
                disabled={!draft.allowPointPriority}
                value={draft.pointPriorityCost}
                onValueChange={(v) => {
                  if (v !== null)
                    updateDraft((d) => {
                      d.pointPriorityCost = v
                    })
                }}
              />
            </FormField>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">冷却时间、防刷策略与禁点词</CardTitle>
        </CardHeader>
        <CardContent className="p-3.5 pt-2 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <SettingRow
              title="启用弹幕点播冷却"
              description="限制同一观众两次弹幕点歌之间的间隔秒数"
              variant="compact"
            >
              <Switch
                checked={draft.enableCooldown}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.enableCooldown = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="今日已唱防重复"
              description="拦截当天已经唱完的同名曲目"
              variant="compact"
            >
              <Switch
                checked={draft.preventSameSongToday}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.preventSameSongToday = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="允许队列内重复点同一首歌"
              description="开启后多名观众可同时在队列里点相同歌名"
              variant="compact"
            >
              <Switch
                checked={draft.allowReorderSong}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.allowReorderSong = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="开播自动清空上次残留队列"
              description="检测到新场次开播时自动清理上场未唱曲目"
              variant="compact"
            >
              <Switch
                checked={draft.autoClearOnLiveStart}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.autoClearOnLiveStart = checked
                  })
                }
              />
            </SettingRow>
          </div>

          {draft.enableCooldown ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <FormField label="普通观众冷却（秒）">
                <NumberField
                  min={0}
                  max={7200}
                  step={10}
                  value={draft.cooldownSecond}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.cooldownSecond = v
                      })
                  }}
                />
              </FormField>
              <FormField label="舰长冷却（秒）">
                <NumberField
                  min={0}
                  max={7200}
                  step={10}
                  value={draft.jianzhangCooldownSecond}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.jianzhangCooldownSecond = v
                      })
                  }}
                />
              </FormField>
              <FormField label="提督冷却（秒）">
                <NumberField
                  min={0}
                  max={7200}
                  step={10}
                  value={draft.tiduCooldownSecond}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.tiduCooldownSecond = v
                      })
                  }}
                />
              </FormField>
              <FormField label="总督冷却（秒）">
                <NumberField
                  min={0}
                  max={7200}
                  step={10}
                  value={draft.zongduCooldownSecond}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.zongduCooldownSecond = v
                      })
                  }}
                />
              </FormField>
            </div>
          ) : null}

          <FormField label="禁点歌名关键词黑名单">
            <div className="space-y-2">
              <div className="flex items-center gap-2 max-w-md">
                <Input
                  value={newBlacklistWord}
                  onChange={(e) => setNewBlacklistWord(e.target.value)}
                  placeholder="输入禁点关键词并回车添加"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddBlacklist()
                  }}
                />
                <Button
                  variant="outline"
                  disabled={!newBlacklistWord.trim()}
                  onClick={handleAddBlacklist}
                >
                  <Plus />
                  添加
                </Button>
              </div>
              {draft.songNameBlacklist.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {draft.songNameBlacklist.map((word) => (
                    <Badge
                      key={word}
                      variant="destructive"
                      className="gap-1 pr-1"
                    >
                      <span>{word}</span>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`移除 ${word}`}
                        className="size-4 p-0 text-current hover:bg-black/15"
                        onClick={() => handleRemoveBlacklist(word)}
                      >
                        <X className="size-2.5" />
                      </Button>
                    </Badge>
                  ))}
                </div>
              ) : null}
            </div>
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">OBS 叠加层标题与展示字段</CardTitle>
        </CardHeader>
        <CardContent className="p-3.5 pt-2 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="标准点播 OBS 标题">
              <Input
                value={draft.obsTitle}
                onChange={(e) =>
                  updateDraft((d) => {
                    d.obsTitle = e.target.value
                  })
                }
                placeholder="点播队列"
              />
            </FormField>
            <FormField label="今日已唱 OBS 标题">
              <Input
                value={draft.obsTitleToday}
                onChange={(e) =>
                  updateDraft((d) => {
                    d.obsTitleToday = e.target.value
                  })
                }
                placeholder="今日已唱"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            <SettingRow
              title="显示底部点播规则说明"
              variant="compact"
            >
              <Switch
                checked={draft.showRequireInfo}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.showRequireInfo = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="显示点播观众昵称"
              variant="compact"
            >
              <Switch
                checked={draft.showUserName}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.showUserName = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="显示粉丝牌与等级"
              variant="compact"
            >
              <Switch
                checked={draft.showFanMadelInfo}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.showFanMadelInfo = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="显示 SC / 礼物金额"
              variant="compact"
            >
              <Switch
                checked={draft.showPrice}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.showPrice = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="队列为空时自动隐藏"
              variant="compact"
            >
              <Switch
                checked={draft.hideWhenEmpty}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.hideWhenEmpty = checked
                  })
                }
              />
            </SettingRow>
          </div>
        </CardContent>
      </Card>

      <DraftSaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        statusText="点播规则存在未保存更改"
        onSave={saveDraft}
        onReset={resetDraft}
      />
    </div>
  )
}
