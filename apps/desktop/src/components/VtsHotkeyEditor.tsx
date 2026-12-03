import {
  Button,
  ColorPicker,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  SettingRow,
  Switch,
  toast,
} from '@vtsuru/ui'
import { ImagePlus } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import {
  readVtsHotkeyIcon,
  vtsHotkeyIcon,
  type VtsHotkeyCustomization,
} from '../stores/vtsHotkeyCustomizations'
import { useVtsStore } from '../stores/vtsStore'

type Props = { initial: VtsHotkeyCustomization; onClose: () => void }

export function VtsHotkeyEditor({ initial, onClose }: Props) {
  const [draft, setDraft] = useState(initial)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const prefix = useId()
  const save = useVtsStore((state) => state.saveHotkeyCustomization)
  const icon = vtsHotkeyIcon(draft.iconDataUrl)
  const color = draft.color?.trim()
  const validColor = !color || /^#[a-f0-9]{6}$/i.test(color)

  function patch(update: Partial<VtsHotkeyCustomization>) {
    setDraft((current) => ({ ...current, ...update }))
  }

  async function upload(image: File) {
    setBusy(true)
    try {
      patch({ iconDataUrl: await readVtsHotkeyIcon(image) })
    } catch (error) {
      toast.error('读取图标失败', { description: String(error) })
    } finally {
      setBusy(false)
    }
  }

  async function submit(reset = false) {
    setBusy(true)
    try {
      await save(
        draft.hotkeyID,
        reset
          ? undefined
          : {
              ...draft,
              displayName: draft.displayName?.trim() || undefined,
              group: draft.group?.trim() || undefined,
              color: color || undefined,
              iconDataUrl: icon,
            },
      )
      onClose()
    } catch (error) {
      toast.error('保存热键失败', { description: String(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>自定义热键外观</DialogTitle>
        </DialogHeader>
        <SettingRow
          title="置顶显示"
          variant="compact"
        >
          <Switch
            aria-label="置顶显示"
            checked={draft.pinned ?? false}
            onCheckedChange={(pinned) => patch({ pinned })}
          />
        </SettingRow>
        <div className="grid grid-cols-2 gap-3">
          <FormField
            label="显示别名"
            htmlFor={`${prefix}-name`}
          >
            <Input
              id={`${prefix}-name`}
              value={draft.displayName ?? ''}
              onChange={(event) => patch({ displayName: event.target.value })}
            />
          </FormField>
          <FormField
            label="自定义分组"
            htmlFor={`${prefix}-group`}
          >
            <Input
              id={`${prefix}-group`}
              value={draft.group ?? ''}
              onChange={(event) => patch({ group: event.target.value })}
            />
          </FormField>
        </div>
        <FormField
          label="色标颜色"
          error={validColor ? undefined : '请输入六位十六进制颜色'}
        >
          <ColorPicker
            ariaLabel="色标颜色"
            value={draft.color ?? ''}
            onChange={(next) => patch({ color: next })}
          />
        </FormField>
        <FormField label="自定义图标">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              ref={file}
              type="file"
              accept="image/*"
              hidden
              aria-label="热键图标文件"
              onChange={(event) => {
                const image = event.target.files?.[0]
                event.target.value = ''
                if (image) void upload(image)
              }}
            />
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => file.current?.click()}
            >
              <ImagePlus /> 选择图标
            </Button>
            {icon && (
              <Button
                variant="ghost"
                onClick={() => patch({ iconDataUrl: undefined })}
              >
                移除图标
              </Button>
            )}
            {icon && (
              <img
                src={icon}
                alt="图标预览"
                className="size-6 rounded-sm object-cover"
              />
            )}
          </div>
        </FormField>
        <DialogFooter>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => void submit(true)}
          >
            重置外观
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={onClose}
          >
            取消
          </Button>
          <Button
            disabled={busy || !validColor}
            onClick={() => void submit()}
          >
            保存热键
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
