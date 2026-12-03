import { Badge, Button, confirm, Empty, FormField, NumberField, toast } from '@vtsuru/ui'
import { Plus } from 'lucide-react'
import { useId, useState } from 'react'

import { createVtsParamSlot, injectVtsParamSlots, type VtsParamSlot } from '../stores/vtsParamSlots'
import { useVtsStore } from '../stores/vtsStore'
import { SectionCard } from './SectionCard'
import { VtsParamSlotEditor } from './VtsParamSlotEditor'

type Run = (action: () => Promise<void>) => Promise<void>

function SlotRow({
  slot,
  onEdit,
  busy,
  run,
}: {
  slot: VtsParamSlot
  onEdit: () => void
  busy: boolean
  run: Run
}) {
  const connected = useVtsStore((state) => state.connected)
  const held = useVtsStore((state) => state.heldSlotIds.includes(slot.id))
  const save = useVtsStore((state) => state.saveParamSlot)
  const remove = useVtsStore((state) => state.deleteParamSlot)
  const inject = useVtsStore((state) => state.injectParameters)
  const toggle = useVtsStore((state) => state.toggleParamHold)
  const valueId = useId()

  async function reset() {
    const next = { ...slot, value: slot.defaultValue ?? 0 }
    await save(next)
    if (connected && !held) await injectVtsParamSlots([next], inject)
  }

  return (
    <article
      aria-label={slot.name}
      className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-medium wrap-anywhere">{slot.name}</h4>
        <Badge variant="outline">{slot.mode === 'set' ? '覆盖' : '叠加'}</Badge>
        {slot.parameterId !== slot.name && (
          <span className="font-mono text-sm text-muted-foreground wrap-anywhere">
            {slot.parameterId}
          </span>
        )}
      </div>
      <FormField
        label="目标数值"
        htmlFor={valueId}
      >
        <NumberField
          id={valueId}
          value={slot.value}
          min={slot.min}
          max={slot.max}
          step={slot.step}
          onValueChange={(value) => {
            if (value !== null) void run(() => save({ ...slot, value }))
          }}
        />
      </FormField>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={busy || !connected}
          onClick={() => void run(() => injectVtsParamSlots([slot], inject))}
        >
          单次注入
        </Button>
        <Button
          variant={held ? 'secondary' : 'outline'}
          disabled={!connected}
          aria-pressed={held}
          onClick={() => toggle(slot.id)}
        >
          持续保持
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => void run(reset)}
        >
          复位
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={onEdit}
        >
          编辑
        </Button>
        <Button
          variant="ghost"
          className="text-destructive"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              if (
                await confirm({ title: '删除参数槽？', description: slot.name, destructive: true })
              )
                await remove(slot.id)
            })
          }
        >
          删除
        </Button>
      </div>
    </article>
  )
}

export function VtsParamSlotPanel() {
  const slots = useVtsStore((state) => state.paramSlots)
  const save = useVtsStore((state) => state.saveParamSlot)
  const heldCount = useVtsStore((state) => state.heldSlotIds.length)
  const stop = useVtsStore((state) => state.stopParamHolds)
  const [draft, setDraft] = useState<VtsParamSlot | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } catch (error) {
      toast.error('参数槽操作失败', { description: String(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionCard
      title="VTS 参数槽"
      actions={
        <>
          {heldCount > 0 && (
            <Button
              variant="outline"
              onClick={stop}
            >
              停止全部保持
            </Button>
          )}
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setDraft(createVtsParamSlot('新参数槽'))}
          >
            <Plus /> 新建参数槽
          </Button>
        </>
      }
    >
      {slots.length ? (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {slots.map((slot) => (
            <SlotRow
              key={slot.id}
              slot={slot}
              busy={busy}
              run={run}
              onEdit={() => setDraft(slot)}
            />
          ))}
        </div>
      ) : (
        <Empty description="尚无参数槽" />
      )}
      {draft && (
        <VtsParamSlotEditor
          initial={draft}
          busy={busy}
          onClose={() => setDraft(null)}
          onSave={(slot) =>
            void run(async () => {
              await save(slot)
              setDraft(null)
            })
          }
        />
      )}
    </SectionCard>
  )
}
