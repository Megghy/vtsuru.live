import { z } from 'zod'

const id = z.string().trim().min(1)

const presetSchema = z.object({
  id,
  name: z.string(),
  timeInSeconds: z.number(),
  positionX: z.number(),
  positionY: z.number(),
  rotation: z.number(),
  size: z.number(),
})

const macroStepSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hotkey'), hotkeyID: id }),
  z.object({ type: z.literal('expression'), file: id, active: z.boolean() }),
  z.object({ type: z.literal('clearExpressions') }),
  z.object({ type: z.literal('preset'), presetId: id }),
  z.object({ type: z.literal('wait'), seconds: z.number().nonnegative() }),
  z.object({
    type: z.literal('injectParam'),
    parameterId: id,
    value: z.number(),
    weight: z.number().optional(),
    mode: z.enum(['add', 'set']).optional(),
  }),
  z.object({ type: z.literal('accessory'), accessoryId: id, visible: z.boolean() }),
  z.object({ type: z.literal('prank'), prankId: id }),
  z.object({
    type: z.literal('colorTint'),
    color: z.string(),
    rainbow: z.boolean().optional(),
    reset: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('postProcessing'),
    enabled: z.boolean(),
    preset: z.string().optional(),
    fadeTime: z.number().nonnegative().optional(),
  }),
  z.object({
    type: z.literal('playAudio'),
    url: id,
    volume: z.number().min(0).max(1).optional(),
    waitForEnd: z.boolean().optional(),
  }),
])

const macroSchema = z.object({ id, name: z.string(), steps: z.array(macroStepSchema) })

const paramSlotSchema = z
  .object({
    id,
    name: z.string(),
    parameterId: id,
    min: z.number(),
    max: z.number(),
    step: z.number().positive(),
    weight: z.number().min(0).max(1),
    value: z.number(),
    defaultValue: z.number().optional(),
    mode: z.enum(['add', 'set']).optional(),
    hold: z.boolean(),
  })
  .refine(
    ({ min, max, value, defaultValue }) =>
      min < max &&
      value >= min &&
      value <= max &&
      (defaultValue === undefined || (defaultValue >= min && defaultValue <= max)),
    '参数槽数值超出范围',
  )

const panicSchema = z.object({ calibrateHotkeyId: z.string(), resetPhysicsHotkeyId: z.string() })

const obsLinkSchema = z.object({
  enabled: z.boolean(),
  debounceMs: z.number().nonnegative(),
  sceneToPresetId: z.record(z.string(), z.string()),
})

const hotkeyCustomSchema = z.object({
  hotkeyID: id,
  pinned: z.boolean().optional(),
  group: z.string().optional(),
  color: z.string().optional(),
  iconDataUrl: z.string().optional(),
  displayName: z.string().optional(),
})

const accessorySchema = z.object({
  id,
  name: z.string(),
  itemInstanceID: z.string(),
  fileName: z.string().optional(),
  visible: z.boolean(),
})

const prankSchema = z.object({
  id,
  name: z.string(),
  fileName: z.string(),
  hotkeyID: z.string().optional(),
  dropX: z.number().optional(),
  dropSize: z.number().optional(),
  randomX: z.boolean().optional(),
})

const DECK_ACTION_TYPES = [
  'expression',
  'clearExpressions',
  'hotkey',
  'preset',
  'macro',
  'accessory',
  'dropItem',
  'colorTint',
  'postProcessing',
  'panicCalibrate',
  'panicReset',
] as const

export const deckTileSchema = z.object({
  id,
  type: z.enum(DECK_ACTION_TYPES),
  targetId: z.string(),
  label: z.string(),
  color: z.string().optional(),
  shortcut: z.string().optional(),
  group: z.string().optional(),
})

const profileDataSchema = z.object({
  hotkeyCustomizations: z.array(hotkeyCustomSchema),
  presets: z.array(presetSchema),
  macros: z.array(macroSchema),
  paramSlots: z.array(paramSlotSchema),
  panic: panicSchema,
  obsLink: obsLinkSchema,
  accessories: z.array(accessorySchema),
  pranks: z.array(prankSchema),
  deck: z.array(deckTileSchema).optional(),
})

export const profileExportSchema = z.object({
  version: z.literal(1),
  name: id,
  modelId: z.string().optional(),
  modelName: z.string().optional(),
  autoApplyOnModelLoad: z.boolean().optional(),
  data: profileDataSchema,
})
