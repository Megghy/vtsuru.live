import {
  Button,
  confirm,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  Progress,
  SimpleTooltip,
  toast,
} from '@vtsuru/ui'
import { ArrowDown, ArrowUp, Pencil, Play, Plus, Square, Trash2 } from 'lucide-react'
import { useId, useState, type ComponentType } from 'react'

import {
  MACRO_STEP_LABELS,
  macroStepError,
  type MacroStepType,
  type VtsMacro,
  type VtsMacroStep,
} from '../stores/vtsMacros'
import { useVtsStore } from '../stores/vtsStore'
import { SectionCard } from './SectionCard'
import { MacroChoice, VtsMacroStepFields } from './VtsMacroStepFields'

const stepTypes = Object.entries(MACRO_STEP_LABELS).map(([value, label]) => ({ value, label }))

function Tool({
  label,
  Icon,
  onClick,
  disabled,
}: {
  label: string
  Icon: ComponentType
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <SimpleTooltip content={label}>
      <Button
        size="icon"
        variant="ghost"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      >
        <Icon />
      </Button>
    </SimpleTooltip>
  )
}

function MacroStepRow({
  step,
  index,
  length,
  update,
  move,
  remove,
}: {
  step: VtsMacroStep
  index: number
  length: number
  update: (step: VtsMacroStep) => void
  move: (direction: number) => void
  remove: () => void
}) {
  const number = index + 1
  return (
    <li className="grid min-w-0 gap-2 border-b py-3 last:border-b-0">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-2">
        <span className="self-center font-mono text-sm tabular-nums text-muted-foreground">
          {String(number).padStart(2, '0')}
        </span>
        <MacroChoice
          label={`步骤 ${number} 类型`}
          value={step.type}
          options={stepTypes}
          onChange={(type) => update({ id: step.id, type: type as MacroStepType })}
        />
        <div className="flex">
          <Tool
            label={`上移步骤 ${number}`}
            Icon={ArrowUp}
            disabled={index === 0}
            onClick={() => move(-1)}
          />
          <Tool
            label={`下移步骤 ${number}`}
            Icon={ArrowDown}
            disabled={number === length}
            onClick={() => move(1)}
          />
          <Tool
            label={`删除步骤 ${number}`}
            Icon={Trash2}
            onClick={remove}
          />
        </div>
      </div>
      <VtsMacroStepFields
        step={step}
        patch={(patch) => update({ ...step, ...patch })}
      />
    </li>
  )
}

function MacroEditor({ initial, onClose }: { initial: VtsMacro; onClose: () => void }) {
  const save = useVtsStore((state) => state.saveMacro)
  const [draft, setDraft] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const nameId = useId()
  function changeSteps(update: (steps: VtsMacroStep[]) => VtsMacroStep[]) {
    setDraft((value) => ({ ...value, steps: update(value.steps) }))
    setMessage('')
  }
  function move(index: number, direction: number) {
    changeSteps((steps) => {
      const next = [...steps]
      ;[next[index], next[index + direction]] = [next[index + direction]!, next[index]!]
      return next
    })
  }
  async function submit() {
    const index = draft.steps.findIndex(macroStepError)
    if (index !== -1) {
      setMessage(`步骤 ${index + 1}：${macroStepError(draft.steps[index]!)}`)
      return
    }
    setSaving(true)
    try {
      await save({ ...draft, name: draft.name.trim() })
      onClose()
    } catch (error) {
      toast.error('保存动作宏失败', { description: String(error) })
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>编辑动作宏</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto px-1">
          <FormField
            label="宏名称"
            htmlFor={nameId}
          >
            <Input
              id={nameId}
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
          </FormField>
          <ol aria-label="宏步骤">
            {draft.steps.map((step, index) => (
              <MacroStepRow
                key={step.id}
                step={step}
                index={index}
                length={draft.steps.length}
                update={(next) =>
                  changeSteps((steps) => steps.map((item) => (item.id === step.id ? next : item)))
                }
                move={(direction) => move(index, direction)}
                remove={() => changeSteps((steps) => steps.filter((item) => item.id !== step.id))}
              />
            ))}
          </ol>
          <Button
            className="my-2"
            variant="outline"
            onClick={() =>
              changeSteps((steps) => [
                ...steps,
                { id: crypto.randomUUID(), type: 'wait', waitMs: 500 },
              ])
            }
          >
            <Plus /> 添加步骤
          </Button>
          {message && (
            <p
              role="alert"
              className="text-sm text-destructive"
            >
              {message}
            </p>
          )}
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
            disabled={saving || !draft.name.trim() || !draft.steps.length}
            onClick={() => void submit()}
          >
            保存宏
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function VtsMacroLibrary() {
  const macros = useVtsStore((state) => state.macros)
  const runningId = useVtsStore((state) => state.runningMacroId)
  const progress = useVtsStore((state) => state.macroProgress)
  const connected = useVtsStore((state) => state.connected)
  const run = useVtsStore((state) => state.runMacro)
  const stop = useVtsStore((state) => state.stopMacro)
  const remove = useVtsStore((state) => state.deleteMacro)
  const [draft, setDraft] = useState<VtsMacro | null>(null)
  function create() {
    setDraft({ id: `vtm-${crypto.randomUUID()}`, name: `动作宏 ${macros.length + 1}`, steps: [] })
  }
  async function execute(macro: VtsMacro) {
    try {
      const result = await run(macro.id)
      if (!result.ok && result.message !== '宏已中止') throw new Error(result.message)
    } catch (error) {
      toast.error('动作宏执行失败', { description: String(error) })
    }
  }
  async function deleteMacro(macro: VtsMacro) {
    if (
      !(await confirm({
        title: '删除动作宏',
        description: `删除「${macro.name}」？`,
        destructive: true,
      }))
    )
      return
    await remove(macro.id)
  }
  return (
    <SectionCard
      title="多步骤动作宏"
      actions={
        <Button
          variant="outline"
          onClick={create}
        >
          <Plus /> 新建宏
        </Button>
      }
    >
      {runningId && (
        <div className="mb-3 flex items-center gap-2">
          <Progress
            aria-label="动作宏进度"
            value={progress}
            className="flex-1"
          />
          <Button
            variant="destructive"
            onClick={stop}
          >
            <Square /> 停止宏
          </Button>
        </div>
      )}
      {macros.length ? (
        <ul
          aria-label="动作宏列表"
          className="divide-y rounded-md border"
        >
          {macros.map((macro) => (
            <li
              key={macro.id}
              className="flex min-w-0 items-center gap-2 px-2 py-1.5"
            >
              <div className="min-w-0 flex-1">
                <p className="wrap-anywhere text-sm">{macro.name}</p>
                <p className="text-muted-foreground">{macro.steps.length} 步</p>
              </div>
              <Tool
                label={`执行 ${macro.name}`}
                Icon={Play}
                disabled={!connected || !!runningId}
                onClick={() => void execute(macro)}
              />
              <Tool
                label={`编辑 ${macro.name}`}
                Icon={Pencil}
                disabled={runningId === macro.id}
                onClick={() => setDraft(macro)}
              />
              <Tool
                label={`删除 ${macro.name}`}
                Icon={Trash2}
                disabled={runningId === macro.id}
                onClick={() =>
                  void deleteMacro(macro).catch((error: unknown) => toast.error(String(error)))
                }
              />
            </li>
          ))}
        </ul>
      ) : (
        <Empty description="暂无动作宏" />
      )}
      {draft && (
        <MacroEditor
          initial={draft}
          onClose={() => setDraft(null)}
        />
      )}
    </SectionCard>
  )
}
