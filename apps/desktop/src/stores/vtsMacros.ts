export const MACRO_STEP_LABELS = {
  hotkey: '触发热键',
  expression: '切换表情',
  clearExpressions: '清除表情',
  preset: '应用机位',
  wait: '等待',
  injectParam: '注入参数',
  accessory: '切换配饰',
  prank: '触发整活',
  colorTint: '材质染色',
  postProcessing: '后处理滤镜',
  playAudio: '播放音效',
} as const

export type MacroStepType = keyof typeof MACRO_STEP_LABELS
export type VtsMacroStep = {
  id: string
  type: MacroStepType
  label?: string
  hotkeyId?: string
  expressionFile?: string
  expressionActive?: boolean
  presetId?: string
  waitMs?: number
  paramId?: string
  paramValue?: number
  weight?: number
  mode?: 'add' | 'set'
  accessoryId?: string
  visible?: boolean
  prankId?: string
  colorHex?: string
  rainbow?: boolean
  reset?: boolean
  postPreset?: string
  enabled?: boolean
  fadeTime?: number
  url?: string
  volume?: number
  waitForEnd?: boolean
}

export type VtsMacro = { id: string; name: string; steps: VtsMacroStep[] }

type StoredStep = Omit<VtsMacroStep, 'id'> & {
  id?: string
  hotkeyID?: string
  file?: string
  active?: boolean
  seconds?: number
  parameterId?: string
  value?: number
  color?: string
  preset?: string
}

export function migrateVtsMacros(macros: Array<Omit<VtsMacro, 'steps'> & { steps: StoredStep[] }>) {
  return macros.map((macro) => ({
    ...macro,
    steps: macro.steps.map(
      ({ hotkeyID, file, active, seconds, parameterId, value, color, preset, ...step }, index) => ({
        ...step,
        id: step.id ?? `${macro.id}-${index + 1}`,
        hotkeyId: step.hotkeyId ?? hotkeyID,
        expressionFile: step.expressionFile ?? file,
        expressionActive: step.expressionActive ?? active,
        waitMs: step.waitMs ?? (seconds === undefined ? undefined : seconds * 1000),
        paramId: step.paramId ?? parameterId,
        paramValue: step.paramValue ?? value,
        mode: step.mode ?? (parameterId ? 'add' : undefined),
        colorHex: step.colorHex ?? color,
        postPreset: step.postPreset ?? preset,
      }),
    ),
  }))
}

const targets = {
  hotkey: 'hotkeyId',
  expression: 'expressionFile',
  preset: 'presetId',
  injectParam: 'paramId',
  accessory: 'accessoryId',
  prank: 'prankId',
  playAudio: 'url',
} as const

export function macroStepError(step: VtsMacroStep): string | undefined {
  if (step.type in targets) {
    const field = targets[step.type as keyof typeof targets]
    if (!step[field]?.trim()) return '请选择目标或填写地址'
  }
  if (step.type === 'wait' && ((step.waitMs ?? 500) < 0 || (step.waitMs ?? 500) > 3_600_000))
    return '等待时长须在 0 至 3600 秒之间'
}

export function waitForVtsMacro(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel)
      resolve()
    }, ms)
    const cancel = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener('abort', cancel, { once: true })
  })
}
