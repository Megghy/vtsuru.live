import { resolveVtsMacroAudio } from './vtsMacroAudioSource'
import { macroStepError, waitForVtsMacro, type VtsMacroStep } from './vtsMacros'
import type { VtsStoreState } from './vtsStore'

type VtsActions = Pick<
  VtsStoreState,
  | 'triggerHotkey'
  | 'setExpression'
  | 'clearExpressions'
  | 'applyPreset'
  | 'injectParameters'
  | 'setAccessoryVisible'
  | 'runPrank'
  | 'tintModel'
  | 'setPostProcessing'
>

export async function playVtsMacroAudio(
  source: string,
  volume: number,
  wait: boolean,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const url = await resolveVtsMacroAudio(source.trim())
  signal.throwIfAborted()
  const audio = new Audio(url)
  audio.volume = volume
  let resolveEnd!: () => void
  let rejectEnd!: (error: unknown) => void
  const ended = new Promise<void>((resolve, reject) => {
    resolveEnd = resolve
    rejectEnd = reject
  })
  // A source can fail before play() settles, or after a non-blocking step has returned.
  void ended.catch(() => {})
  const listeners = new AbortController()
  const cleanup = () => {
    signal.removeEventListener('abort', cancel)
    listeners.abort()
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  const cancel = () => {
    cleanup()
    rejectEnd(signal.reason)
  }
  audio.addEventListener(
    'ended',
    () => {
      cleanup()
      resolveEnd()
    },
    { signal: listeners.signal },
  )
  audio.addEventListener(
    'error',
    () => {
      cleanup()
      rejectEnd(new Error('音效加载失败'))
    },
    { signal: listeners.signal },
  )
  signal.addEventListener('abort', cancel, { once: true })
  try {
    await audio.play()
    signal.throwIfAborted()
    if (wait) await ended
  } catch (error) {
    cleanup()
    throw error
  }
}

function requireOk(result: { ok: boolean; message?: string }) {
  if (!result.ok) throw new Error(result.message ?? 'VTS 操作失败')
}

export async function runVtsMacroStep(
  step: VtsMacroStep,
  actions: VtsActions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const error = macroStepError(step)
  if (error) throw new Error(error)
  switch (step.type) {
    case 'hotkey':
      return requireOk(await actions.triggerHotkey(step.hotkeyId!))
    case 'expression':
      return requireOk(
        await actions.setExpression(step.expressionFile!, step.expressionActive !== false),
      )
    case 'clearExpressions':
      return actions.clearExpressions()
    case 'preset':
      return requireOk(await actions.applyPreset(step.presetId!))
    case 'wait':
      return waitForVtsMacro(step.waitMs ?? 500, signal)
    case 'injectParam':
      return requireOk(
        await actions.injectParameters(
          [{ id: step.paramId!, value: step.paramValue ?? 0, weight: step.weight }],
          step.mode,
        ),
      )
    case 'accessory':
      return actions.setAccessoryVisible(step.accessoryId!, step.visible !== false)
    case 'prank':
      return requireOk(await actions.runPrank(step.prankId!))
    case 'colorTint':
      return requireOk(
        await actions.tintModel({
          colorHex: step.colorHex,
          rainbow: step.rainbow,
          reset: step.reset,
        }),
      )
    case 'postProcessing':
      return actions.setPostProcessing(
        step.enabled ?? Boolean(step.postPreset),
        step.postPreset,
        step.fadeTime,
      )
    case 'playAudio':
      return playVtsMacroAudio(step.url!, step.volume ?? 0.8, step.waitForEnd ?? false, signal)
    default:
      throw new Error('不支持的宏步骤')
  }
}
