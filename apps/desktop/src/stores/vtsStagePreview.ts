import type { ApiClient } from 'vtubestudio'

import type { VtsPreset } from './vtsStore'

export type VtsTransform = Pick<VtsPreset, 'positionX' | 'positionY' | 'rotation' | 'size'>

export function moveVtsModel(client: ApiClient, transform: VtsTransform, timeInSeconds: number) {
  const { positionX, positionY, rotation, size } = transform
  return client.moveModel({
    positionX,
    positionY,
    rotation,
    size,
    timeInSeconds,
    valuesAreRelativeToModel: false,
  })
}

function sameTransform(a: VtsTransform, b: VtsTransform) {
  return (
    a.positionX === b.positionX &&
    a.positionY === b.positionY &&
    a.rotation === b.rotation &&
    a.size === b.size
  )
}

export async function runVtsStagePreview(
  client: ApiClient,
  modelId: string,
  readDraft: () => VtsTransform,
  isCurrentModel: () => boolean,
  signal: AbortSignal,
) {
  if (signal.aborted || !isCurrentModel()) return
  const { modelLoaded, modelID, modelPosition } = await client.currentModel()
  if (!modelLoaded || modelID !== modelId) return

  let last = modelPosition
  let moved = false
  try {
    while (!signal.aborted && isCurrentModel()) {
      const draft = readDraft()
      if (!sameTransform(draft, last)) {
        moved = true
        await moveVtsModel(client, draft, 0.08)
        last = draft
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 80))
    }
  } finally {
    if (moved && isCurrentModel()) {
      const current = await client.currentModel()
      if (current.modelLoaded && current.modelID === modelId && isCurrentModel()) {
        await moveVtsModel(client, modelPosition, 0.08)
      }
    }
  }
}
