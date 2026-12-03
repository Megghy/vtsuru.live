import { Link } from '@tanstack/react-router'
import { Button, buttonVariants, PageHeader, SettingRow, Switch } from '@vtsuru/ui'
import { Bell, MessageSquare } from 'lucide-react'

import { SectionCard } from '../components/SectionCard'
import { useDesktopSettings } from '../stores/settingsStore'
import { dispatchDesktopNotification } from '../tauri/notifications'

export function ClientTestPage() {
  const disabled = useDesktopSettings((s) => s.settings.devDisableDanmakuClient)
  const updateSettings = useDesktopSettings((s) => s.updateSettings)

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader title="开发与测试工具" />
      <SectionCard title="调试操作">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() =>
              void dispatchDesktopNotification({ title: '测试提问通知', body: '这是一条测试问题' })
            }
          >
            <Bell />
            测试触发提问通知
          </Button>
          <Link
            to="/danmaku-window-manage"
            className={buttonVariants({ variant: 'outline' })}
          >
            <MessageSquare />
            跳转弹幕机配置
          </Link>
        </div>
        <SettingRow title="启动时跳过弹幕连接">
          <Switch
            aria-label="启动时跳过弹幕连接"
            checked={disabled}
            onCheckedChange={(value) => void updateSettings({ devDisableDanmakuClient: value })}
          />
        </SettingRow>
      </SectionCard>
    </div>
  )
}
