import type { RpcObsSyncSceneLayoutParams } from '@vtsuru/platform/rpc'
import {
  buildObsScenePlayerUrl,
  type ObsSceneDocument,
  type SceneCompositionPlan,
} from '@vtsuru/scene-core/obs-scene'

interface SceneSlotSourcesOptions {
  plan: SceneCompositionPlan
  canvas: ObsSceneDocument['canvas']
  projectName: string
  shareKey: string
  authToken?: string
}

export function buildSceneSlotSources({
  plan,
  canvas,
  projectName,
  shareKey,
  authToken,
}: SceneSlotSourcesOptions) {
  const base = `VTsuru - ${projectName}`
  return new Map(
    plan.slots.map((slot) => [
      slot.key,
      {
        sourceName: plan.mode === 'sliced' ? `${base} [${slot.label}]` : base,
        url: buildObsScenePlayerUrl(shareKey, undefined, authToken, slot.slotParam),
        width: canvas.width,
        height: canvas.height,
      },
    ]),
  )
}

export function buildObsSceneLayoutRequest(
  plan: SceneCompositionPlan,
  canvas: ObsSceneDocument['canvas'],
  sceneName: string,
  sources: ReturnType<typeof buildSceneSlotSources>,
): RpcObsSyncSceneLayoutParams {
  return {
    sceneName,
    canvasWidth: canvas.width,
    canvasHeight: canvas.height,
    items: plan.activeStack.map((entry) => {
      if (entry.kind === 'browser-slot') {
        return { kind: entry.kind, ...sources.get(entry.slotKey)! }
      }
      const { x, y, width, height, rotation, crop, visible, obsSource } = entry.layer
      const { sourceName, controller, syncCrop } = obsSource
      return {
        kind: entry.kind,
        sourceName,
        x,
        y,
        width,
        height,
        rotation,
        visible,
        applyTransform: controller.type !== 'vts' || controller.positionMode !== 'vts-preset',
        crop: syncCrop !== false ? crop : undefined,
      }
    }),
    unusedBrowserSlots: plan.unusedSlotKeys.map((key) => sources.get(key)!),
  }
}
