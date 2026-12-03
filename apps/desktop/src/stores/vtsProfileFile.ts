import type { z } from 'zod'

import { migrateVtsMacros, type VtsMacroStep } from './vtsMacros'
import { inactiveVtsParamSlots } from './vtsParamSlots'
import { exportVtsDeck, importVtsDeck } from './vtsProfileDeck'
import type { VtsProfile } from './vtsProfiles'
import { profileExportSchema } from './vtsProfileSchema'

type ProfileFile = z.infer<typeof profileExportSchema>
type VueStep = ProfileFile['data']['macros'][number]['steps'][number]

function exportStep(step: VtsMacroStep): VueStep {
  switch (step.type) {
    case 'hotkey':
      return { type: step.type, hotkeyID: step.hotkeyId! }
    case 'expression':
      return {
        type: step.type,
        file: step.expressionFile!,
        active: step.expressionActive !== false,
      }
    case 'clearExpressions':
      return { type: step.type }
    case 'preset':
      return { type: step.type, presetId: step.presetId! }
    case 'wait':
      return { type: step.type, seconds: (step.waitMs ?? 500) / 1000 }
    case 'injectParam':
      return {
        type: step.type,
        parameterId: step.paramId!,
        value: step.paramValue ?? 0,
        weight: step.weight,
        mode: step.mode ?? 'set',
      }
    case 'accessory':
      return { type: step.type, accessoryId: step.accessoryId!, visible: step.visible !== false }
    case 'prank':
      return { type: step.type, prankId: step.prankId! }
    case 'colorTint':
      return {
        type: step.type,
        color: step.colorHex ?? '',
        rainbow: step.rainbow,
        reset: step.reset,
      }
    case 'postProcessing':
      return {
        type: step.type,
        enabled: step.enabled ?? Boolean(step.postPreset),
        preset: step.postPreset,
        fadeTime: step.fadeTime,
      }
    case 'playAudio':
      return { type: step.type, url: step.url!, volume: step.volume, waitForEnd: step.waitForEnd }
  }
}

export function parseVtsProfileFile(value: unknown) {
  const parsed = profileExportSchema.safeParse(value)
  if (!parsed.success) {
    const [issue] = parsed.error.issues
    throw new Error(
      `配置格式不正确：${issue?.path.join('.') || 'JSON'}（${issue?.message ?? parsed.error.message}）`,
    )
  }
  return parsed.data
}

export function importVtsProfileFile(
  file: ProfileFile,
  id: string,
  name: string,
  currentDeck: VtsProfile['data']['deckTiles'],
): VtsProfile {
  const { modelId, modelName, autoApplyOnModelLoad, data } = file
  const { macros, paramSlots, deck, ...rest } = data
  return {
    id,
    name,
    modelId,
    modelName,
    autoApplyOnModelLoad: Boolean(modelId && autoApplyOnModelLoad),
    data: {
      ...rest,
      macros: migrateVtsMacros(macros),
      paramSlots: inactiveVtsParamSlots(paramSlots),
      deckTiles: deck ? importVtsDeck(deck) : currentDeck,
    },
  }
}

export function exportVtsProfileFile(profile: VtsProfile): ProfileFile {
  const { name, modelId, modelName, autoApplyOnModelLoad, data } = profile
  const { macros, paramSlots, deckTiles, ...rest } = data
  return parseVtsProfileFile({
    version: 1,
    name,
    modelId,
    modelName,
    autoApplyOnModelLoad,
    data: {
      ...rest,
      macros: macros.map(({ id, name, steps }) => ({ id, name, steps: steps.map(exportStep) })),
      paramSlots: inactiveVtsParamSlots(paramSlots),
      deck: exportVtsDeck(deckTiles),
    },
  })
}
