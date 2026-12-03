import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  SettingRow,
} from '@vtsuru/ui'
import { useState } from 'react'

import type { DesktopBackupPreview } from '../tauri/backupImport'

interface BackupRestoreDialogProps {
  preview: DesktopBackupPreview
  busy: boolean
  onClose: () => void
  onRestore: (selected: ReadonlySet<string>) => void
}

export function BackupRestoreDialog({
  preview,
  busy,
  onClose,
  onRestore,
}: BackupRestoreDialogProps) {
  const [selected, setSelected] = useState(() => new Set(preview.modules.map(({ id }) => id)))

  function toggleModule(id: string, checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>恢复备份</DialogTitle>
          <DialogDescription>
            {preview.legacy ? '旧版客户端备份。' : ''}
            请仅恢复可信来源的备份。选中模块内的同名配置会被覆盖。
            {preview.includesSensitiveCredentials ? ' 此文件包含凭据。' : ' 本机凭据会保留。'}
          </DialogDescription>
        </DialogHeader>
        <div className="divide-y">
          {preview.modules.map(({ id, label, entries }) => (
            <SettingRow
              key={id}
              variant="none"
              title={label}
              description={`${entries.length} 项记录`}
            >
              <Checkbox
                aria-label={label}
                checked={selected.has(id)}
                disabled={busy}
                onCheckedChange={(checked) => toggleModule(id, checked)}
              />
            </SettingRow>
          ))}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={busy}
            onClick={onClose}
          >
            取消
          </Button>
          <Button
            disabled={busy || selected.size === 0}
            onClick={() => onRestore(selected)}
          >
            恢复所选配置
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
