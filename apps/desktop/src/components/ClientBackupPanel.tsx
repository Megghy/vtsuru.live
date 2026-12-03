import {
  Alert,
  AlertDescription,
  Button,
  Input,
  Label,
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
import { Download, FolderOpen, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useStore } from 'zustand'

import { opsStore } from '../stores/opsStore'
import { settingsStore, useDesktopSettings } from '../stores/settingsStore'
import { buildDesktopBackupArchive, restoreDesktopBackup } from '../tauri/backupArchive'
import { inspectDesktopBackup, type DesktopBackupPreview } from '../tauri/backupImport'
import {
  backupIntervalHours,
  createDesktopBackup,
  desktopBackupState,
  pickDesktopBackupDirectory,
} from '../tauri/desktopBackup'
import { isTauriRuntime } from '../tauri/runtime'
import { BackupRestoreDialog } from './BackupRestoreDialog'
import { SectionCard } from './SectionCard'

const backupPresets = [0, 6, 12, 24, 72] as const

function BackupPresetRow() {
  const presetHours = useDesktopSettings((state) => state.settings.backup.presetHours)
  const updateBackup = useDesktopSettings((state) => state.updateBackup)
  return (
    <SettingRow
      variant="none"
      title="预设周期"
    >
      <Select
        value={String(presetHours)}
        onValueChange={(value) => {
          const preset = backupPresets.find((hours) => String(hours) === value)
          if (preset !== undefined) void updateBackup({ presetHours: preset })
        }}
      >
        <SelectTrigger aria-label="预设周期">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {backupPresets.map((hours) => (
            <SelectItem
              key={hours}
              value={String(hours)}
            >
              {hours === 0 ? '关闭预设' : `每 ${hours} 小时`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </SettingRow>
  )
}

function NativeBackupSettings() {
  const backup = useDesktopSettings((state) => state.settings.backup)
  const updateBackup = useDesktopSettings((state) => state.updateBackup)
  const busy = useStore(desktopBackupState, (state) => state.busy)
  const interval = backupIntervalHours(backup)

  return (
    <>
      <SettingRow
        variant="none"
        title="备份目录"
        description={<span className="wrap-anywhere">{backup.directory || '尚未选择目录'}</span>}
      >
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            void pickDesktopBackupDirectory().catch((error) =>
              toast.error(`选择目录失败：${String(error)}`),
            )
          }
        >
          <FolderOpen />
          选择目录
        </Button>
      </SettingRow>
      <SettingRow
        variant="none"
        title="启用定时备份"
        description={interval === null ? '请设置备份周期' : `每 ${interval} 小时备份一次`}
      >
        <Switch
          aria-label="启用定时备份"
          checked={backup.scheduleEnabled}
          onCheckedChange={(value) => void updateBackup({ scheduleEnabled: value })}
        />
      </SettingRow>
      <BackupPresetRow />
      <SettingRow
        variant="none"
        title={<Label htmlFor="desktop-backup-custom-hours">自定义周期（小时）</Label>}
        description="留空时使用预设周期"
      >
        <NumberField
          id="desktop-backup-custom-hours"
          value={backup.customHours}
          min={1}
          onValueChange={(value) => void updateBackup({ customHours: value })}
        />
      </SettingRow>
      <SettingRow
        variant="none"
        title={<Label htmlFor="desktop-backup-keep-count">最多保留份数</Label>}
        description="超过上限时，清理目录中最旧的客户端备份"
      >
        <NumberField
          id="desktop-backup-keep-count"
          value={backup.keepCount}
          min={1}
          max={999}
          onValueChange={(value) => {
            if (value !== null) void updateBackup({ keepCount: value })
          }}
        />
      </SettingRow>
    </>
  )
}

async function downloadBrowserBackup(includeSensitive: boolean) {
  const zip = await buildDesktopBackupArchive(includeSensitive)
  const blob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `vtsuru-desktop-backup-${Date.now()}.zip`
  anchor.click()
  URL.revokeObjectURL(url)
}

function BackupActions() {
  const native = isTauriRuntime()
  const busy = useStore(desktopBackupState, (state) => state.busy)
  const backup = useDesktopSettings((state) => state.settings.backup)
  const inputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<DesktopBackupPreview | null>(null)
  const [restoring, setRestoring] = useState(false)
  const [restartNeeded, setRestartNeeded] = useState(false)

  async function restore(archive: DesktopBackupPreview, selected: ReadonlySet<string>) {
    setRestoring(true)
    try {
      const importedKeys = await restoreDesktopBackup(archive, selected)
      await settingsStore.getState().init()
      await opsStore.getState().init()
      setPreview(null)
      setRestartNeeded(true)
      toast.success(`已恢复 ${importedKeys} 项配置`)
    } catch (error) {
      toast.error(`恢复失败：${String(error)}`)
    } finally {
      setRestoring(false)
    }
  }

  async function chooseFile(file: File) {
    setRestoring(true)
    try {
      setPreview(await inspectDesktopBackup(file))
    } catch (error) {
      toast.error(`无法读取备份：${String(error)}`)
    } finally {
      setRestoring(false)
    }
  }

  async function saveBackup() {
    try {
      if (native) await createDesktopBackup()
      else await downloadBrowserBackup(backup.includeSensitiveCredentials)
      toast.success('已保存客户端配置备份')
    } catch (error) {
      toast.error(`备份失败：${String(error)}`)
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        disabled={busy || restoring || (native && !backup.directory.trim())}
        onClick={() => void saveBackup()}
      >
        <Download />
        {native ? '立即备份' : '导出配置 ZIP'}
      </Button>
      <Button
        variant="outline"
        disabled={busy || restoring}
        onClick={() => inputRef.current?.click()}
      >
        <Upload />从 ZIP 恢复配置
      </Button>
      <Input
        ref={inputRef}
        type="file"
        accept=".zip,application/zip"
        className="sr-only"
        aria-label="备份 ZIP 文件"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void chooseFile(file)
        }}
      />
      {preview && (
        <BackupRestoreDialog
          preview={preview}
          busy={restoring}
          onClose={() => setPreview(null)}
          onRestore={(selected) => void restore(preview, selected)}
        />
      )}
      {restartNeeded && (
        <Button
          variant="outline"
          onClick={() => window.location.reload()}
        >
          重新加载以应用全部设置
        </Button>
      )}
    </div>
  )
}

export function ClientBackupPanel() {
  const backup = useDesktopSettings((state) => state.settings.backup)
  const updateBackup = useDesktopSettings((state) => state.updateBackup)
  const error = useStore(desktopBackupState, (state) => state.error)
  const native = isTauriRuntime()

  return (
    <SectionCard title="配置备份与恢复">
      <div className="flex flex-col gap-3">
        {native && <NativeBackupSettings />}
        <SettingRow
          variant="none"
          title="备份中包含敏感凭据"
          description="开启后，备份将包含 Cookie、API 密钥等凭据"
        >
          <Switch
            aria-label="备份中包含敏感凭据"
            checked={backup.includeSensitiveCredentials}
            onCheckedChange={(value) => void updateBackup({ includeSensitiveCredentials: value })}
          />
        </SettingRow>
        {native && (
          <p
            className="text-sm text-muted-foreground break-all"
            role="status"
          >
            {backup.lastBackupAt && backup.lastBackupFile
              ? `上次备份 ${new Date(backup.lastBackupAt).toLocaleString()} · ${backup.lastBackupFile}`
              : '尚未备份'}
          </p>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertDescription>备份失败：{error}</AlertDescription>
          </Alert>
        )}
        <BackupActions />
      </div>
    </SectionCard>
  )
}
