import Moveable from 'moveable'
import { nextTick, ref, watch } from 'vue'
import type { Ref } from 'vue'

import { useObsSceneEditorStore } from '../../../store/useObsSceneEditorStore'
import {
  applyGroupSubtreeScale,
  captureGroupSubtreeScaleSnapshot,
  getParentGroupId,
  isLayerEffectivelyLocked,
  isLayerEffectivelyVisible,
  type SubtreeScaleSnapshot,
} from '../../../utils/groupTree'

export function useViewportMoveable(
  store: ReturnType<typeof useObsSceneEditorStore>,
  stageHostRef: Ref<HTMLElement | null>,
  clearPendingSelection: () => void,
) {
  const isRatioLockKeyDown = ref(false)
  function syncRatioLockKey(locked: boolean) {
    if (isRatioLockKeyDown.value !== locked) {
      isRatioLockKeyDown.value = locked
    }
    if (moveable && moveable.keepRatio !== locked) {
      moveable.keepRatio = locked
    }
  }

  let moveable: Moveable | null = null
  let moveableContainerEl: HTMLElement | null = null
  let activeDragLayerId: string | null = null
  let dragChanged = false
  let isMoveableTransforming = false

  // 整组联动缩放快照（支持单选与多选同时缩放多个组，避免拖动缩放产生累计四舍五入漂移）
  interface GroupResizeEntry {
    startWidth: number
    startHeight: number
    snapshot: SubtreeScaleSnapshot
  }
  const activeGroupResizes = new Map<string, GroupResizeEntry>()

  function querySelectedElements(): { els: HTMLElement[]; commonParentGroupId: string | null } {
    if (!stageHostRef.value || store.interactionMode !== 'select') {
      return { els: [], commonParentGroupId: null }
    }
    const els: HTMLElement[] = []
    let commonParentGroupId: string | null | undefined
    for (const id of store.selectedLayerIds) {
      const layer = store.doc.layers[id]
      if (!layer || isLayerEffectivelyLocked(store.doc, id) || !isLayerEffectivelyVisible(store.doc, id)) continue
      const el = stageHostRef.value.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(id)}"]`)
      if (!el) continue
      els.push(el)
      const pId = getParentGroupId(store.doc, id)
      if (commonParentGroupId === undefined) commonParentGroupId = pId
      else if (commonParentGroupId !== pId) commonParentGroupId = null
    }
    return { els, commonParentGroupId: commonParentGroupId ?? null }
  }

  function queryElementGuidelines(containerEl: HTMLElement, parentGroupId: string | null): HTMLElement[] {
    if (!store.snapEnabled) return []
    const selectedSet = new Set(store.selectedLayerIds)
    if (parentGroupId) {
      const grp = store.doc.layers[parentGroupId]
      if (!grp || grp.type !== 'group') return []
      return grp.group.childIds
        .filter((cid) => !selectedSet.has(cid))
        .map((cid) => containerEl.querySelector<HTMLElement>(`:scope > [data-layer-id="${CSS.escape(cid)}"]`))
        .filter((el): el is HTMLElement => Boolean(el))
    }
    const activeScene = store.activeScene
    const topIds = [...(activeScene?.layerIds ?? []), ...store.doc.globalLayerIds]
    return topIds
      .filter((id) => !selectedSet.has(id))
      .map((id) => containerEl.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(id)}"]`))
      .filter((el): el is HTMLElement => Boolean(el))
  }

  function computeMoveableZoom() {
    // 让手柄在任意缩放倍率下都保持纤细可点，避免低缩放下句柄过大遮挡小图层拖拽区
    return Math.min(2.2, Math.max(0.75, 0.72 / Math.max(0.25, store.zoom)))
  }

  function resolveContainerGuidelines(parentGroupId: string | null) {
    if (parentGroupId) {
      const grp = store.doc.layers[parentGroupId]
      if (grp) {
        return {
          vertical: [0, grp.width / 2, grp.width],
          horizontal: [0, grp.height / 2, grp.height],
        }
      }
    }
    return {
      vertical: [0, store.doc.canvas.width / 2, store.doc.canvas.width],
      horizontal: [0, store.doc.canvas.height / 2, store.doc.canvas.height],
    }
  }

  function destroyMoveable() {
    moveable?.destroy()
    moveable = null
    moveableContainerEl = null
  }

  function syncMoveable() {
    if (!stageHostRef.value) return
    const { els: targets, commonParentGroupId } = querySelectedElements()
    const target: HTMLElement | HTMLElement[] | null =
      targets.length === 0 ? null : targets.length === 1 ? targets[0] : targets

    // 若选中的图层在某个组内，将 Moveable 挂载到该组容器上，确保旋转/平移组的局部坐标 100% 精准
    const desiredContainer =
      (commonParentGroupId
        ? stageHostRef.value.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(commonParentGroupId)}"]`)
        : null) ?? stageHostRef.value

    if (moveable && moveableContainerEl !== desiredContainer) {
      destroyMoveable()
    }

    const guidelines = resolveContainerGuidelines(commonParentGroupId)

    if (!moveable) {
      moveableContainerEl = desiredContainer
      moveable = new Moveable(desiredContainer, {
        target,
        draggable: true,
        resizable: true,
        rotatable: true,
        throttleDrag: 1,
        throttleResize: 1,
        throttleRotate: 1,
        keepRatio: isRatioLockKeyDown.value,
        snappable: store.snapEnabled,
        snapThreshold: 6,
        isDisplaySnapDigit: true,
        snapDirections: { top: true, left: true, bottom: true, right: true, center: true, middle: true },
        elementSnapDirections: { top: true, left: true, bottom: true, right: true, center: true, middle: true },
        verticalGuidelines: guidelines.vertical,
        horizontalGuidelines: guidelines.horizontal,
        elementGuidelines: queryElementGuidelines(desiredContainer, commonParentGroupId),
        zoom: computeMoveableZoom(),
        origin: false,
      })

      // 单选拖拽
      moveable.on('dragStart', ({ target: el, set }) => {
        const id = (el as HTMLElement).dataset.layerId
        if (!id) return
        const layer = store.doc.layers[id]
        if (!layer) return
        isMoveableTransforming = true
        activeDragLayerId = id
        dragChanged = false
        set([layer.x, layer.y])
      })

      moveable.on('drag', ({ target: el, beforeTranslate }) => {
        const id = (el as HTMLElement).dataset.layerId || activeDragLayerId
        if (!id) return
        const layer = store.doc.layers[id]
        if (!layer) return
        const nx = Math.round(beforeTranslate[0])
        const ny = Math.round(beforeTranslate[1])
        layer.x = nx
        layer.y = ny
        el.style.transform = `translate3d(${nx}px, ${ny}px, 0) rotate(${layer.rotation}deg)`
        dragChanged = true
      })

      moveable.on('dragEnd', () => {
        isMoveableTransforming = false
        if (dragChanged) store.pushHistory()
        dragChanged = false
        activeDragLayerId = null
      })

      // 单选缩放（按住 Ctrl 或 Shift 锁定固定比例；组图层默认按比例联动缩放子树）
      moveable.on('resizeStart', ({ target: el, dragStart, inputEvent }) => {
        const ev = inputEvent as MouseEvent | PointerEvent | undefined
        if (ev) syncRatioLockKey(Boolean(ev.shiftKey || ev.ctrlKey))
        const id = (el as HTMLElement).dataset.layerId
        if (!id) return
        const layer = store.doc.layers[id]
        if (!layer) return
        isMoveableTransforming = true
        activeDragLayerId = id
        dragChanged = false
        activeGroupResizes.clear()
        if (layer.type === 'group' && layer.group.scaleChildren !== false) {
          activeGroupResizes.set(id, {
            startWidth: Math.max(1, layer.width),
            startHeight: Math.max(1, layer.height),
            snapshot: captureGroupSubtreeScaleSnapshot(store.doc, id),
          })
        }
        if (dragStart) dragStart.set([layer.x, layer.y])
      })

      moveable.on('resize', ({ target: el, width, height, drag, inputEvent }) => {
        const ev = inputEvent as MouseEvent | PointerEvent | undefined
        if (ev) syncRatioLockKey(Boolean(ev.shiftKey || ev.ctrlKey))
        const id = (el as HTMLElement).dataset.layerId || activeDragLayerId
        if (!id) return
        const layer = store.doc.layers[id]
        if (!layer) return
        const nw = Math.max(24, Math.round(width))
        const nh = Math.max(24, Math.round(height))
        const nx = Math.round(drag.beforeTranslate[0])
        const ny = Math.round(drag.beforeTranslate[1])
        layer.width = nw
        layer.height = nh
        layer.x = nx
        layer.y = ny
        el.style.width = `${nw}px`
        el.style.height = `${nh}px`
        el.style.transform = `translate3d(${nx}px, ${ny}px, 0) rotate(${layer.rotation}deg)`

        const groupResize = activeGroupResizes.get(id)
        if (groupResize) {
          const scaleX = nw / groupResize.startWidth
          const scaleY = nh / groupResize.startHeight
          applyGroupSubtreeScale(store.doc, groupResize.snapshot, scaleX, scaleY)
        }
        dragChanged = true
      })

      moveable.on('resizeEnd', () => {
        isMoveableTransforming = false
        activeGroupResizes.clear()
        if (dragChanged) store.pushHistory()
        dragChanged = false
        activeDragLayerId = null
      })

      // 单选旋转
      moveable.on('rotateStart', ({ target: el, set }) => {
        const id = (el as HTMLElement).dataset.layerId
        if (!id) return
        const layer = store.doc.layers[id]
        if (!layer) return
        isMoveableTransforming = true
        activeDragLayerId = id
        dragChanged = false
        set(layer.rotation)
      })

      moveable.on('rotate', ({ target: el, beforeRotate }) => {
        const id = (el as HTMLElement).dataset.layerId || activeDragLayerId
        if (!id) return
        const layer = store.doc.layers[id]
        if (!layer) return
        const nr = Math.round(beforeRotate % 360)
        layer.rotation = nr
        el.style.transform = `translate3d(${layer.x}px, ${layer.y}px, 0) rotate(${nr}deg)`
        dragChanged = true
      })

      moveable.on('rotateEnd', () => {
        isMoveableTransforming = false
        if (dragChanged) store.pushHistory()
        dragChanged = false
        activeDragLayerId = null
      })

      // 多选拖拽
      moveable.on('dragGroupStart', ({ events }) => {
        isMoveableTransforming = true
        dragChanged = false
        for (const ev of events) {
          const id = (ev.target as HTMLElement).dataset.layerId
          const layer = id ? store.doc.layers[id] : undefined
          if (layer) ev.set([layer.x, layer.y])
        }
      })

      moveable.on('dragGroup', ({ events }) => {
        clearPendingSelection()
        for (const ev of events) {
          const id = (ev.target as HTMLElement).dataset.layerId
          const layer = id ? store.doc.layers[id] : undefined
          if (!layer) continue
          const nx = Math.round(ev.beforeTranslate[0])
          const ny = Math.round(ev.beforeTranslate[1])
          layer.x = nx
          layer.y = ny
          ev.target.style.transform = `translate3d(${nx}px, ${ny}px, 0) rotate(${layer.rotation}deg)`
          dragChanged = true
        }
      })

      moveable.on('dragGroupEnd', () => {
        isMoveableTransforming = false
        if (dragChanged) store.pushHistory()
        dragChanged = false
      })

      // 多选缩放
      moveable.on('resizeGroupStart', ({ events, inputEvent }) => {
        const domEv = inputEvent as MouseEvent | PointerEvent | undefined
        if (domEv) syncRatioLockKey(Boolean(domEv.shiftKey || domEv.ctrlKey))
        isMoveableTransforming = true
        clearPendingSelection()
        dragChanged = false
        activeGroupResizes.clear()
        for (const ev of events) {
          const id = (ev.target as HTMLElement).dataset.layerId
          const layer = id ? store.doc.layers[id] : undefined
          if (!layer) continue
          if (layer.type === 'group' && layer.group.scaleChildren !== false) {
            activeGroupResizes.set(id!, {
              startWidth: Math.max(1, layer.width),
              startHeight: Math.max(1, layer.height),
              snapshot: captureGroupSubtreeScaleSnapshot(store.doc, id!),
            })
          }
          if (ev.dragStart) ev.dragStart.set([layer.x, layer.y])
        }
      })

      moveable.on('resizeGroup', ({ events, inputEvent }) => {
        const domEv = inputEvent as MouseEvent | PointerEvent | undefined
        if (domEv) syncRatioLockKey(Boolean(domEv.shiftKey || domEv.ctrlKey))
        for (const ev of events) {
          const id = (ev.target as HTMLElement).dataset.layerId
          const layer = id ? store.doc.layers[id] : undefined
          if (!layer) continue
          const nw = Math.max(24, Math.round(ev.width))
          const nh = Math.max(24, Math.round(ev.height))
          const nx = Math.round(ev.drag.beforeTranslate[0])
          const ny = Math.round(ev.drag.beforeTranslate[1])
          layer.width = nw
          layer.height = nh
          layer.x = nx
          layer.y = ny
          ev.target.style.width = `${nw}px`
          ev.target.style.height = `${nh}px`
          ev.target.style.transform = `translate3d(${nx}px, ${ny}px, 0) rotate(${layer.rotation}deg)`
          const groupResize = activeGroupResizes.get(id!)
          if (groupResize) {
            applyGroupSubtreeScale(
              store.doc,
              groupResize.snapshot,
              nw / groupResize.startWidth,
              nh / groupResize.startHeight,
            )
          }
          dragChanged = true
        }
      })

      moveable.on('resizeGroupEnd', () => {
        isMoveableTransforming = false
        activeGroupResizes.clear()
        if (dragChanged) store.pushHistory()
        dragChanged = false
      })

      // 多选旋转
      moveable.on('rotateGroupStart', ({ events }) => {
        isMoveableTransforming = true
        clearPendingSelection()
        dragChanged = false
        for (const ev of events) {
          const id = (ev.target as HTMLElement).dataset.layerId
          const layer = id ? store.doc.layers[id] : undefined
          if (!layer) continue
          ev.set(layer.rotation)
          if (ev.dragStart) ev.dragStart.set([layer.x, layer.y])
        }
      })

      moveable.on('rotateGroup', ({ events }) => {
        for (const ev of events) {
          const id = (ev.target as HTMLElement).dataset.layerId
          const layer = id ? store.doc.layers[id] : undefined
          if (!layer) continue
          const nr = Math.round(ev.beforeRotate % 360)
          const nx = Math.round(ev.drag.beforeTranslate[0])
          const ny = Math.round(ev.drag.beforeTranslate[1])
          layer.rotation = nr
          layer.x = nx
          layer.y = ny
          ev.target.style.transform = `translate3d(${nx}px, ${ny}px, 0) rotate(${nr}deg)`
          dragChanged = true
        }
      })

      moveable.on('rotateGroupEnd', () => {
        isMoveableTransforming = false
        if (dragChanged) store.pushHistory()
        dragChanged = false
      })
    } else {
      moveable.target = target
      moveable.keepRatio = isRatioLockKeyDown.value
      moveable.snappable = store.snapEnabled
      moveable.verticalGuidelines = guidelines.vertical
      moveable.horizontalGuidelines = guidelines.horizontal
      moveable.elementGuidelines = queryElementGuidelines(desiredContainer, commonParentGroupId)
      moveable.zoom = computeMoveableZoom()
      moveable.updateRect()
    }
  }

  watch(
    [
      () => store.selectedLayerIds.join(','),
      () => store.editingGroupId,
      () => store.doc.activeSceneId,
      () => store.interactionMode,
      () => store.snapEnabled,
      () => store.zoom,
      () => store.doc.canvas.width,
      () => store.doc.canvas.height,
      () =>
        store.selectedLayerIds
          .map((id) => {
            const l = store.doc.layers[id]
            return l ? `${id}:${l.x}:${l.y}:${l.width}:${l.height}:${l.rotation}:${l.locked}:${l.visible}` : id
          })
          .join('|'),
    ],
    async () => {
      if (isMoveableTransforming) return
      await nextTick()
      syncMoveable()
    },
  )

  function updateMoveableRect() {
    moveable?.updateRect()
  }

  return { syncRatioLockKey, destroyMoveable, syncMoveable, updateMoveableRect }
}
