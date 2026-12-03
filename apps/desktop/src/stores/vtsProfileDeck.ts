import type { z } from 'zod'

import type { deckTileSchema } from './vtsProfileSchema'
import type { VtsDeckTile, VtsStoreState } from './vtsStore'

type VueTile = z.infer<typeof deckTileSchema>
export type VueDeckAction = { vueDeck: Pick<VueTile, 'type' | 'targetId'> }

export function importVtsDeck(tiles: VueTile[]): VtsDeckTile[] {
  return tiles.map(({ id, label, color, group, shortcut, type, targetId }) => ({
    id,
    group: group ?? '',
    title: label,
    color,
    shortcut,
    action: { vueDeck: { type, targetId } },
  }))
}

export function exportVtsDeck(tiles: VtsDeckTile[]): VueTile[] {
  return tiles.map(({ id, title, color, group, shortcut, action }) => {
    const meta = { id, label: title, color, group, shortcut }
    if ('vueDeck' in action) return { ...meta, ...action.vueDeck }
    if ('postProcessing' in action)
      return {
        ...meta,
        type: 'postProcessing',
        targetId: action.postProcessing.enabled ? (action.postProcessing.preset ?? '') : '__off__',
      }
    if (action.presetId) return { ...meta, type: 'preset', targetId: action.presetId }
    if (action.hotkeyId) return { ...meta, type: 'hotkey', targetId: action.hotkeyId }
    if (action.macroId) return { ...meta, type: 'macro', targetId: action.macroId }
    if (action.expressionFile)
      return { ...meta, type: 'expression', targetId: action.expressionFile }
    throw new Error(`Deck 动作「${title}」没有有效目标`)
  })
}

export async function runVueDeckAction(
  tile: VtsDeckTile,
  { type, targetId }: VueDeckAction['vueDeck'],
  state: VtsStoreState,
) {
  switch (type) {
    case 'expression':
      return state.setExpression(
        targetId,
        !state.expressions.some(({ file, active }) => file === targetId && active),
      )
    case 'clearExpressions':
      return state.clearExpressions()
    case 'hotkey':
      return state.triggerHotkey(targetId)
    case 'preset':
      return state.applyPreset(targetId)
    case 'macro':
      return state.runMacro(targetId)
    case 'accessory': {
      const accessory = state.accessories.find(({ id }) => id === targetId)
      if (!accessory) throw new Error('找不到配饰绑定')
      return state.setAccessoryVisible(targetId, !accessory.visible)
    }
    case 'dropItem':
      return state.dropItem({ fileName: targetId })
    case 'colorTint':
      return state.tintModel({
        colorHex: targetId || tile.color || '#ffffff',
        rainbow: targetId === 'rainbow',
        reset: targetId === 'reset',
      })
    case 'postProcessing':
      return state.setPostProcessing(
        targetId !== '__off__',
        targetId === '__off__' ? undefined : targetId || undefined,
      )
    case 'panicCalibrate':
      return state.panicCalibrate()
    case 'panicReset':
      return state.panicResetPhysics()
  }
}
