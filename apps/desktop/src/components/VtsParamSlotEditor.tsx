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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@vtsuru/ui'
import { useId, useState } from 'react'

import type { VtsParamSlot } from '../stores/vtsParamSlots'
import { useVtsStore } from '../stores/vtsStore'

const fields = [
  ['min', '最小值'],
  ['max', '最大值'],
  ['step', '步长'],
  ['defaultValue', '复位值'],
  ['weight', '权重'],
] as const

type Props = {
  initial: VtsParamSlot
  busy: boolean
  onClose: () => void
  onSave: (slot: VtsParamSlot) => void
}

export function VtsParamSlotEditor({ initial, busy, onClose, onSave }: Props) {
  const [draft, setDraft] = useState(initial)
  const prefix = useId()
  const parameters = useVtsStore((state) => state.inputParameters)
  const mode = draft.mode ?? 'add'
  const valid = draft.min < draft.max && draft.step > 0 && draft.weight >= 0 && draft.weight <= 1
  const clamp = (value: number) => Math.min(draft.max, Math.max(draft.min, value))

  function patch(value: Partial<VtsParamSlot>) {
    setDraft((current) => ({ ...current, ...value }))
  }

  function selectParameter(name: string | null) {
    const item = parameters.find((parameter) => parameter.name === name)
    if (!item) return
    patch({
      parameterId: item.name,
      min: item.min,
      max: item.max,
      defaultValue: item.defaultValue,
      value: item.defaultValue,
    })
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>编辑参数槽</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <FormField
            label="槽位名称"
            htmlFor={`${prefix}-name`}
          >
            <Input
              id={`${prefix}-name`}
              value={draft.name}
              onChange={(event) => patch({ name: event.target.value })}
            />
          </FormField>
          <FormField
            label="参数 ID"
            htmlFor={`${prefix}-param`}
          >
            <Input
              id={`${prefix}-param`}
              value={draft.parameterId}
              onChange={(event) => patch({ parameterId: event.target.value })}
            />
          </FormField>
          {parameters.length > 0 && (
            <FormField
              label="从 VTS 选取参数"
              htmlFor={`${prefix}-select`}
            >
              <Select onValueChange={selectParameter}>
                <SelectTrigger id={`${prefix}-select`}>
                  <SelectValue placeholder="选择参数" />
                </SelectTrigger>
                <SelectContent>
                  {parameters.map(({ name }) => (
                    <SelectItem
                      key={name}
                      value={name}
                    >
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}
          <FormField
            label="注入模式"
            htmlFor={`${prefix}-mode`}
          >
            <Select
              value={mode}
              onValueChange={(next) => {
                if (next) patch({ mode: next })
              }}
            >
              <SelectTrigger id={`${prefix}-mode`}>
                <SelectValue>{mode === 'add' ? '叠加' : '覆盖'}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="add">叠加</SelectItem>
                <SelectItem value="set">覆盖</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          {fields.map(([key, label]) => (
            <FormField
              key={key}
              label={label}
              htmlFor={`${prefix}-${key}`}
            >
              <NumberField
                id={`${prefix}-${key}`}
                step={0.01}
                value={draft[key] ?? 0}
                onValueChange={(value) => {
                  if (value !== null) patch({ [key]: value })
                }}
              />
            </FormField>
          ))}
        </div>
        {!valid && (
          <p
            role="alert"
            className="text-sm text-destructive"
          >
            最大值须大于最小值，步长须为正数，权重须在 0 至 1 之间。
          </p>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={busy}
            onClick={onClose}
          >
            取消
          </Button>
          <Button
            disabled={busy || !valid || !draft.name.trim() || !draft.parameterId.trim()}
            onClick={() =>
              onSave({
                ...draft,
                name: draft.name.trim(),
                parameterId: draft.parameterId.trim(),
                value: clamp(draft.value),
                defaultValue: clamp(draft.defaultValue ?? 0),
              })
            }
          >
            保存参数槽
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
