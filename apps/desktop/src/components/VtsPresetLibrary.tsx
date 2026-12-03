import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  NumberField,
  SimpleTooltip,
  toast,
} from '@vtsuru/ui'
import { Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'

import { useVtsStore, type VtsPreset } from '../stores/vtsStore'
import { VtsPresetStage, type VtsTransform } from './VtsPresetStage'

const fields = [
  ['positionX', '水平 X', -1.2, 1.2, 0.05],
  ['positionY', '垂直 Y', -1.2, 1.2, 0.05],
  ['size', '缩放', -100, 100, 2],
  ['rotation', '旋转（°）', -180, 180, 5],
] as const

function PresetEditor({
  value,
  onChange,
  onSave,
  onClose,
  saving,
}: {
  value: VtsPreset
  onChange: (patch: Partial<VtsPreset>) => void
  onSave: () => void
  onClose: () => void
  saving: boolean
}) {
  const prefix = useId()
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>编辑机位预设</DialogTitle>
        </DialogHeader>
        <div className="grid min-w-0 items-start gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <VtsPresetStage
            value={value}
            onChange={(patch: Partial<VtsTransform>) => onChange(patch)}
          />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
            <FormField
              label="机位名称"
              htmlFor={`${prefix}-name`}
              className="col-span-2 sm:col-span-1"
            >
              <Input
                id={`${prefix}-name`}
                value={value.name}
                onChange={(event) => onChange({ name: event.target.value })}
              />
            </FormField>
            {fields.map(([key, label, min, max, step]) => (
              <FormField
                key={key}
                label={label}
                htmlFor={`${prefix}-${key}`}
              >
                <NumberField
                  id={`${prefix}-${key}`}
                  value={value[key]}
                  min={min}
                  max={max}
                  step={step}
                  onValueChange={(next) => {
                    if (next != null) onChange({ [key]: next })
                  }}
                />
              </FormField>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={saving}
            onClick={onClose}
          >
            取消
          </Button>
          <Button
            disabled={saving || !value.name.trim()}
            onClick={onSave}
          >
            保存预设
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function VtsPresetLibrary() {
  const presets = useVtsStore((state) => state.presets)
  const transform = useVtsStore((state) => state.currentModelTransform)
  const save = useVtsStore((state) => state.savePreset)
  const apply = useVtsStore((state) => state.applyPreset)
  const remove = useVtsStore((state) => state.deletePreset)
  const [draft, setDraft] = useState<VtsPreset | null>(null)
  const [saving, setSaving] = useState(false)

  function createPreset() {
    const { positionX, positionY, size, rotation } = transform
    setDraft({
      id: `vtp-${crypto.randomUUID()}`,
      name: `机位 ${presets.length + 1}`,
      positionX,
      positionY,
      size,
      rotation,
      timeInSeconds: 0.4,
    })
  }

  async function saveDraft(value: VtsPreset) {
    setSaving(true)
    try {
      await save({ ...value, name: value.name.trim() })
      setDraft(null)
    } catch (error) {
      toast.error('保存机位失败', { description: String(error) })
    } finally {
      setSaving(false)
    }
  }

  async function applyPreset(id: string) {
    try {
      const result = await apply(id)
      if (!result.ok) throw new Error(result.message)
    } catch (error) {
      toast.error('应用机位失败', { description: String(error) })
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t pt-3">
      <Button
        className="self-start"
        variant="outline"
        onClick={createPreset}
      >
        <Plus /> 新建机位预设
      </Button>
      {presets.length > 0 && (
        <ul
          aria-label="机位预设"
          className="divide-y rounded-md border"
        >
          {presets.map((preset) => (
            <li
              key={preset.id}
              className="flex min-w-0 items-center gap-2 px-2 py-1.5"
            >
              <span className="min-w-0 flex-1 wrap-anywhere text-sm">{preset.name}</span>
              <Button
                variant="outline"
                aria-label={`应用 ${preset.name}`}
                onClick={() => void applyPreset(preset.id)}
              >
                <Play /> 应用
              </Button>
              <SimpleTooltip content="编辑机位">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`编辑 ${preset.name}`}
                  onClick={() => setDraft(preset)}
                >
                  <Pencil />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="删除机位">
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  aria-label={`删除 ${preset.name}`}
                  onClick={() =>
                    void remove(preset.id).catch((error: unknown) =>
                      toast.error('删除机位失败', { description: String(error) }),
                    )
                  }
                >
                  <Trash2 />
                </Button>
              </SimpleTooltip>
            </li>
          ))}
        </ul>
      )}
      {draft && (
        <PresetEditor
          value={draft}
          onChange={(patch) => setDraft((value) => ({ ...value!, ...patch }))}
          onClose={() => setDraft(null)}
          onSave={() => void saveDraft(draft)}
          saving={saving}
        />
      )}
    </div>
  )
}
