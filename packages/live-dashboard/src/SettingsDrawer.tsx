import {
  Badge,
  Button,
  FormField,
  Input,
  NumberField,
  Popconfirm,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Slider,
  Switch,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import { Download, RotateCcw, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'

import {
  countPersistedEventsByType,
  exportUserNotesToJson,
  importUserNotesFromJson,
  loadUserNotes,
  triggerTextDownload,
} from './db'
import {
  LAYOUT_PRESETS,
  type DashboardEventType,
  type DashboardSettings,
  type LayoutColumnCount,
  type LayoutPresetId,
  type UserNote,
} from './types'

export interface SettingsDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: DashboardSettings
  blockedUsersMap: ReadonlyMap<number, string>
  onUpdateSettings: (patch: Partial<DashboardSettings>) => void
  onSelectPreset: (presetId: LayoutPresetId) => void
  onResetPanelSizes: () => void
  onUnblockUid: (uid: number) => void
  onClearBlockedUids: () => void
  onClearLocalDb: () => Promise<void>
  onOpenExportModal: () => void
  onUserNotesImported: (notes: UserNote[]) => void
}

async function exportLocalNotesFile() {
  const notes = await loadUserNotes()
  const content = exportUserNotesToJson(notes)
  triggerTextDownload(
    `vtsuru-user-notes-${dayjs().format('YYYYMMDD-HHmmss')}.json`,
    content,
    'application/json',
  )
  toast.success(`已导出 ${notes.length} 条本地备注`)
}

export function SettingsDrawer({
  open,
  onOpenChange,
  settings,
  blockedUsersMap,
  onUpdateSettings,
  onSelectPreset,
  onResetPanelSizes,
  onUnblockUid,
  onClearBlockedUids,
  onClearLocalDb,
  onOpenExportModal,
  onUserNotesImported,
}: SettingsDrawerProps) {
  const [typeCounts, setTypeCounts] = useState<
    Array<{ type: DashboardEventType; label: string; count: number }>
  >([])
  const [noteCount, setNoteCount] = useState(0)
  const noteInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    let active = true
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const [counts, notes] = await Promise.all([countPersistedEventsByType(), loadUserNotes()])
          if (!active) return
          setTypeCounts(counts)
          setNoteCount(notes.length)
        } catch {
          // 忽略浏览器存储异常
        }
      })()
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [open])

  const totalDbEvents = typeCounts.reduce((sum, item) => sum + item.count, 0)
  const activePreset = LAYOUT_PRESETS[settings.layoutPreset]
  const currentColumns = settings.columnsOverride ?? activePreset.columns

  const handleExportNotes = exportLocalNotesFile

  const handleImportNotes = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const imported = await importUserNotesFromJson(text)
      setNoteCount((prev) => Math.max(prev, imported.length))
      onUserNotesImported(imported)
      toast.success(`已导入 ${imported.length} 条本地用户备注`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导入备注失败')
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
    >
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-[440px]"
      >
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle>中控台设置</SheetTitle>
          <SheetDescription>布局比例、弹幕显示、屏蔽名单与本地 IndexedDB 存储</SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 px-4 py-3">
          <div className="space-y-5 pb-6 text-xs">
            <section className="space-y-2">
              <div className="text-xs font-semibold text-foreground">布局与预设</div>
              <SettingRow
                variant="none"
                title="布局预设"
                description="切换预设后会恢复对应默认面板组合"
              >
                <Select
                  value={settings.layoutPreset}
                  onValueChange={(v) => {
                    if (v) onSelectPreset(v as LayoutPresetId)
                  }}
                >
                  <SelectTrigger className="w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(LAYOUT_PRESETS).map((preset) => (
                      <SelectItem
                        key={preset.id}
                        value={preset.id}
                      >
                        {preset.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </SettingRow>

              <SettingRow
                variant="none"
                title="工作区列数"
                description="可拖动列间分隔条自由调整宽度"
              >
                <div className="flex items-center gap-1">
                  {([1, 2, 3] as const).map((cols) => (
                    <Button
                      key={cols}
                      size="xs"
                      variant={currentColumns === cols ? 'default' : 'outline'}
                      onClick={() =>
                        onUpdateSettings({ columnsOverride: cols as LayoutColumnCount })
                      }
                    >
                      {cols} 列
                    </Button>
                  ))}
                </div>
              </SettingRow>

              <SettingRow
                variant="none"
                title="面板分割比例"
                description="清除当前预设保存的拖拽宽度记忆"
              >
                <Button
                  size="xs"
                  variant="outline"
                  onClick={onResetPanelSizes}
                >
                  <RotateCcw />
                  重置比例
                </Button>
              </SettingRow>
            </section>

            <section className="space-y-2 border-t border-border pt-4">
              <div className="text-xs font-semibold text-foreground">弹幕流显示</div>
              <SettingRow
                variant="none"
                title="显示用户头像"
              >
                <Switch
                  checked={settings.showAvatar}
                  onCheckedChange={(v) => onUpdateSettings({ showAvatar: v })}
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="显示粉丝勋章与房管标"
              >
                <Switch
                  checked={settings.showMedal}
                  onCheckedChange={(v) => onUpdateSettings({ showMedal: v })}
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="显示绝对时间（HH:mm:ss）"
              >
                <Switch
                  checked={settings.absoluteTime}
                  onCheckedChange={(v) => onUpdateSettings({ absoluteTime: v })}
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="合并连续重复弹幕"
              >
                <Switch
                  checked={settings.collapseRepeats}
                  onCheckedChange={(v) => onUpdateSettings({ collapseRepeats: v })}
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="显示热词脉冲与速率条"
              >
                <Switch
                  checked={settings.showDanmakuPulse}
                  onCheckedChange={(v) => onUpdateSettings({ showDanmakuPulse: v })}
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="显示底部进场 / 点赞条"
              >
                <Switch
                  checked={settings.showInteractionStrip}
                  onCheckedChange={(v) => onUpdateSettings({ showInteractionStrip: v })}
                />
              </SettingRow>

              <FormField label={`弹幕字号（${settings.fontSize}px）`}>
                <Slider
                  value={[settings.fontSize]}
                  min={11}
                  max={18}
                  step={1}
                  onValueChange={(val) => {
                    const next = Array.isArray(val) ? val[0] : val
                    if (typeof next === 'number') {
                      onUpdateSettings({ fontSize: next })
                    }
                  }}
                />
              </FormField>
            </section>

            <section className="space-y-2 border-t border-border pt-4">
              <div className="text-xs font-semibold text-foreground">卡片模式设置</div>
              <SettingRow
                variant="none"
                title="卡片槽位数"
                description="建议 12~36 格，按最久未刷新的槽位轮替"
              >
                <NumberField
                  value={settings.cardSize}
                  min={4}
                  max={48}
                  step={4}
                  onValueChange={(v) => onUpdateSettings({ cardSize: v ?? 24 })}
                  className="w-24"
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="刷屏词达到阈值后暂隐"
              >
                <Switch
                  checked={settings.cardAutoHide}
                  onCheckedChange={(v) => onUpdateSettings({ cardAutoHide: v })}
                />
              </SettingRow>
              {settings.cardAutoHide && (
                <div className="grid grid-cols-2 gap-2">
                  <FormField label="触发次数阈值">
                    <NumberField
                      value={settings.cardAutoHideThreshold}
                      min={3}
                      max={100}
                      onValueChange={(v) => onUpdateSettings({ cardAutoHideThreshold: v ?? 10 })}
                    />
                  </FormField>
                  <FormField label="暂隐时长（秒）">
                    <NumberField
                      value={settings.cardAutoHideSeconds}
                      min={10}
                      max={600}
                      onValueChange={(v) => onUpdateSettings({ cardAutoHideSeconds: v ?? 60 })}
                    />
                  </FormField>
                </div>
              )}
            </section>

            <section className="space-y-2 border-t border-border pt-4">
              <div className="text-xs font-semibold text-foreground">高光打点与弹幕触发</div>
              <FormField label="弹幕自动打点前缀（留空禁用）">
                <Input
                  value={settings.danmakuMarkPrefix}
                  onChange={(e) => onUpdateSettings({ danmakuMarkPrefix: e.target.value })}
                  placeholder="!mark"
                />
              </FormField>
              <SettingRow
                variant="none"
                title="允许触发弹幕打点权限"
              >
                <Select
                  value={settings.danmakuMarkRole}
                  onValueChange={(v) => {
                    if (v) {
                      onUpdateSettings({
                        danmakuMarkRole: v as DashboardSettings['danmakuMarkRole'],
                      })
                    }
                  }}
                >
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="owner">仅主播 / 房管</SelectItem>
                    <SelectItem value="guard">房管 + 大航海</SelectItem>
                    <SelectItem value="all">全部观众</SelectItem>
                  </SelectContent>
                </Select>
              </SettingRow>
              <SettingRow
                variant="none"
                title="打点时自动保存 OBS 回放缓存"
              >
                <Switch
                  checked={settings.autoSaveReplayOnMark}
                  onCheckedChange={(v) => onUpdateSettings({ autoSaveReplayOnMark: v })}
                />
              </SettingRow>
            </section>

            <section className="space-y-2 border-t border-border pt-4">
              <div className="flex-between">
                <span className="text-xs font-semibold text-foreground">
                  本场本地屏蔽 UID（{settings.blockedUids.length}）
                </span>
                {settings.blockedUids.length > 0 && (
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={onClearBlockedUids}
                  >
                    全部解除
                  </Button>
                )}
              </div>
              {settings.blockedUids.length === 0 ? (
                <div className="text-muted-foreground">暂无本地屏蔽观众</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {settings.blockedUids.map((uid) => {
                    const name = blockedUsersMap.get(uid)
                    return (
                      <Badge
                        key={uid}
                        variant="secondary"
                        className="gap-1"
                      >
                        <span>{name ? `${name} (${uid})` : uid}</span>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onUnblockUid(uid)}
                          aria-label={`解除屏蔽 ${uid}`}
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </Badge>
                    )
                  })}
                </div>
              )}
            </section>

            <section className="space-y-2.5 border-t border-border pt-4">
              <div className="text-xs font-semibold text-foreground">本地持久化与数据管理</div>
              <SettingRow
                variant="none"
                title="写入本机 IndexedDB"
                description="开启后自动保存弹幕流，刷新或开播可回溯历史"
              >
                <Switch
                  checked={settings.persistToDb}
                  onCheckedChange={(v) => onUpdateSettings({ persistToDb: v })}
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="启动默认回看时长（小时）"
              >
                <NumberField
                  value={settings.historyHours}
                  min={1}
                  max={168}
                  onValueChange={(v) => onUpdateSettings({ historyHours: v ?? 12 })}
                  className="w-24"
                />
              </SettingRow>

              <div className="rounded-md border border-border bg-muted/35 p-2.5">
                <div className="flex-between mb-1.5">
                  <span className="font-medium text-foreground">本机数据库统计</span>
                  <span className="tabular-nums text-muted-foreground">
                    共 {totalDbEvents} 条事件 · {noteCount} 条备注
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {typeCounts.map((item) => (
                    <Badge
                      key={item.type}
                      variant="outline"
                      size="xs"
                      className="tabular-nums"
                    >
                      {item.label} {item.count}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  size="xs"
                  variant="outline"
                  onClick={onOpenExportModal}
                >
                  <Download />
                  导出 / 导入记录
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => void handleExportNotes()}
                >
                  <Download />
                  导出用户备注
                </Button>
                <input
                  ref={noteInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => void handleImportNotes(e)}
                />
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => noteInputRef.current?.click()}
                >
                  <Upload />
                  导入用户备注
                </Button>
                <Popconfirm
                  title="确定清空本机保存的所有弹幕与高光打点历史吗？"
                  onConfirm={() => void onClearLocalDb()}
                >
                  <Button
                    size="xs"
                    variant="outline"
                    className="text-destructive"
                  >
                    <Trash2 />
                    清空本地弹幕
                  </Button>
                </Popconfirm>
              </div>
            </section>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  )
}
