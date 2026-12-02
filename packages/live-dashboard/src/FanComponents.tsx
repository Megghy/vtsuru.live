import type { FanReminderItem } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ScrollArea,
} from '@vtsuru/ui'
import {
  Cake,
  CloudUpload,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  Lock,
  Sparkles,
  Tag,
  X,
} from 'lucide-react'
import { useState, type MouseEvent } from 'react'

import type { DashboardEvent } from './types'
import type { FanLiveAlert } from './useFanProfiles'

export function FanAlertStrip({
  alerts,
  unsyncedLocalNoteCount,
  syncingNotes,
  privacyMode,
  onSyncNotes,
  onDismissAlert,
  onOpenAlertUser,
}: {
  alerts: readonly FanLiveAlert[]
  unsyncedLocalNoteCount: number
  syncingNotes: boolean
  privacyMode: boolean
  onSyncNotes: () => void
  onDismissAlert: (id: string) => void
  onOpenAlertUser: (event: DashboardEvent, e: MouseEvent) => void
}) {
  if (alerts.length === 0 && unsyncedLocalNoteCount === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius)] border border-border bg-muted/40 px-2.5 py-1.5 text-xs">
      {unsyncedLocalNoteCount > 0 && (
        <div className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1">
          <CloudUpload className="size-3.5 shrink-0 text-brand" />
          <span className="text-muted-foreground">
            发现 {unsyncedLocalNoteCount} 条本机旧备注尚未同步云端
          </span>
          <Button
            variant="secondary"
            size="xs"
            disabled={syncingNotes}
            onClick={onSyncNotes}
          >
            {syncingNotes ? '同步中...' : '一键同步'}
          </Button>
        </div>
      )}

      {alerts.map((alert) => (
        <div
          key={alert.id}
          className="inline-flex max-w-[340px] items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1"
        >
          {alert.kind === 'birthday' && <Cake className="size-3.5 shrink-0 text-amber-500" />}
          {alert.kind === 'anniversary' && <Sparkles className="size-3.5 shrink-0 text-brand" />}
          {alert.kind === 'dormant' && <History className="size-3.5 shrink-0 text-brand" />}
          {alert.kind === 'renamed' && <Tag className="size-3.5 shrink-0 text-brand" />}
          <Button
            variant="link"
            size="xs"
            className="truncate px-0 font-medium text-foreground"
            onClick={(e) => {
              e.stopPropagation()
              onOpenAlertUser(alert.event, e)
            }}
          >
            {alert.title}
          </Button>
          <span className="truncate text-[11px] text-muted-foreground">
            {privacyMode ? '已开启防露屏遮罩' : alert.detail}
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => onDismissAlert(alert.id)}
            aria-label="关闭提醒"
          >
            <X />
          </Button>
        </div>
      ))}
    </div>
  )
}

export function FanTodayReminderDialog({
  open,
  onOpenChange,
  reminders,
  privacyMode,
  onTogglePrivacyMode,
  onNavigateManage,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  reminders: readonly FanReminderItem[]
  privacyMode: boolean
  onTogglePrivacyMode: () => void
  onNavigateManage?: (path: string) => void
}) {
  const [dismissedToday, setDismissedToday] = useState(() => {
    if (typeof localStorage === 'undefined') return false
    const today = new Date().toISOString().slice(0, 10)
    return localStorage.getItem('vtsuru:fan:today-reminder-dismissed') === today
  })

  const openFanProfile = (item: FanReminderItem) => {
    const path = item.canonicalOUId
      ? `/manage/fans?ouid=${encodeURIComponent(item.canonicalOUId)}`
      : item.uId && item.uId > 0
        ? `/manage/fans?uid=${item.uId}`
        : '/manage/fans'
    if (onNavigateManage) {
      onNavigateManage(path)
    } else {
      window.open(path, '_blank', 'noopener,noreferrer')
    }
  }

  const handleDismissToday = () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        'vtsuru:fan:today-reminder-dismissed',
        new Date().toISOString().slice(0, 10),
      )
    }
    setDismissedToday(true)
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-6">
            <DialogTitle className="flex items-center gap-1.5 text-sm">
              <Cake className="size-4 text-amber-500" />
              今日粉丝关怀提醒
            </DialogTitle>
            <Button
              variant={privacyMode ? 'default' : 'outline'}
              size="xs"
              onClick={onTogglePrivacyMode}
            >
              {privacyMode ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
              {privacyMode ? '防露屏开' : '防露屏关'}
            </Button>
          </div>
          <DialogDescription className="flex items-center gap-1.5 text-xs">
            <Lock className="size-3 shrink-0" />
            仅主播中控台可见，绝不透出到 OBS 或公开页面。今日有 {reminders.length} 条特别日提醒。
          </DialogDescription>
        </DialogHeader>

        {reminders.length > 0 ? (
          <ScrollArea className="max-h-[340px]">
            <div className="space-y-2 pr-2">
              {reminders.map((item) => (
                <div
                  key={`${item.profileId}-${item.kind}-${item.title}`}
                  className="flex items-center gap-2.5 rounded-md border border-border bg-card p-2.5"
                >
                  <div
                    className={
                      item.kind === 'birthday'
                        ? 'flex-center size-8 shrink-0 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : 'flex-center size-8 shrink-0 rounded-full bg-primary/10 text-primary'
                    }
                  >
                    {item.kind === 'birthday' ? (
                      <Cake className="size-4" />
                    ) : (
                      <Sparkles className="size-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-foreground">
                        {item.displayName}
                      </span>
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        {item.kind === 'birthday' ? '今天生日' : item.title || '纪念日'}
                      </Badge>
                      {item.years && item.years > 0 && (
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          满 {item.years} 年
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                      日期：
                      {privacyMode
                        ? '••月••日'
                        : item.kind === 'birthday'
                          ? `${item.month ?? ''}月${item.day ?? ''}日`
                          : item.dateLabel}
                    </div>
                  </div>

                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => openFanProfile(item)}
                  >
                    <ExternalLink className="size-3" />
                    档案
                  </Button>
                </div>
              ))}
            </div>
          </ScrollArea>
        ) : (
          <div className="py-6 text-center text-xs text-muted-foreground">
            今天暂无粉丝生日或纪念日提醒。
          </div>
        )}

        <DialogFooter className="gap-1.5">
          {!dismissedToday && (
            <Button
              variant="outline"
              onClick={handleDismissToday}
            >
              今天不再提醒
            </Button>
          )}
          <Button onClick={() => onOpenChange(false)}>开始直播</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
