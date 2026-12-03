import { afterEach, expect, it, vi } from 'vitest'

import { runVtsMacroStep } from './vtsMacroRuntime'
import { migrateVtsMacros, waitForVtsMacro } from './vtsMacros'

afterEach(() => vi.useRealTimers())

it('migrates Vue field names without losing false values, zeroes, or step order', () => {
  const [macro] = migrateVtsMacros([
    {
      id: 'old',
      name: '旧宏',
      steps: [
        { type: 'hotkey', hotkeyID: 'wave' },
        { type: 'expression', file: 'eye.exp3.json', active: false },
        { type: 'wait', seconds: 1.25 },
        { type: 'injectParam', parameterId: 'Body_X', value: 0, weight: 0.5 },
        { type: 'postProcessing', preset: 'Pastel', enabled: true },
        { type: 'colorTint', color: '#000000' },
        { id: 'keep-id', type: 'playAudio', url: 'sound.wav', volume: 0, waitForEnd: true },
      ],
    },
  ])
  expect(macro?.steps).toMatchObject([
    { id: 'old-1', hotkeyId: 'wave' },
    { expressionFile: 'eye.exp3.json', expressionActive: false },
    { waitMs: 1250 },
    { paramId: 'Body_X', paramValue: 0, mode: 'add', weight: 0.5 },
    { postPreset: 'Pastel', enabled: true },
    { colorHex: '#000000' },
    { id: 'keep-id', volume: 0, waitForEnd: true },
  ])
})

it('clears an aborted wait without advancing the clock', async () => {
  vi.useFakeTimers()
  const controller = new AbortController()
  const pending = waitForVtsMacro(30000, controller.signal)
  const result = expect(pending).rejects.toThrow('取消')
  controller.abort(new Error('取消'))
  await result
  expect(vi.getTimerCount()).toBe(0)
})

it('forwards macro parameters and propagates VTS action failures', async () => {
  const ok = vi.fn(async () => ({ ok: true }))
  const perform = vi.fn(async () => {})
  const actions = {
    triggerHotkey: ok,
    setExpression: ok,
    clearExpressions: perform,
    applyPreset: ok,
    injectParameters: ok,
    setAccessoryVisible: perform,
    runPrank: ok,
    tintModel: ok,
    setPostProcessing: perform,
  }
  const signal = new AbortController().signal
  await runVtsMacroStep(
    { id: '1', type: 'injectParam', paramId: 'Body_X', paramValue: 0, weight: 0.5, mode: 'add' },
    actions,
    signal,
  )
  expect(ok).toHaveBeenCalledWith([{ id: 'Body_X', value: 0, weight: 0.5 }], 'add')
  await runVtsMacroStep(
    { id: '2', type: 'postProcessing', enabled: true, postPreset: 'Pastel', fadeTime: 0 },
    actions,
    signal,
  )
  expect(perform).toHaveBeenCalledWith(true, 'Pastel', 0)
  const failed = { ...actions, applyPreset: async () => ({ ok: false, message: '预设不存在' }) }
  await expect(
    runVtsMacroStep({ id: '3', type: 'preset', presetId: 'deleted' }, failed, signal),
  ).rejects.toThrow('预设不存在')
})
