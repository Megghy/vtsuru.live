import {
  findLayerParentGroupId,
  isLayerEffectivelyLocked,
  type ObsSceneDocument,
  type ObsSceneLayer,
} from '@vtsuru/scene-core/obs-scene'
import { Button, SimpleTooltip } from '@vtsuru/ui'
import { ChevronRight, FolderOpen, Layers, X } from 'lucide-react'
import Moveable from 'moveable'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { CanvasLayerNode } from './CanvasLayerNode'
import { LAYER_TYPE_LABEL_MAP } from './layerFactories'
import { SceneCanvasContextMenu } from './SceneCanvasContextMenu'
import {
  applyGroupSubtreeScale,
  captureGroupSubtreeScaleSnapshot,
  collectHitLayersAtClientPoint,
  getAncestorGroupIds,
  isLayerEffectivelyVisible,
  isLayerInGlobalScope,
  resolveTargetAtEditingScope,
  type HitLayerEntry,
  type SubtreeScaleSnapshot,
} from './sceneTreeUtils'

interface SceneCanvasProps {
  doc: ObsSceneDocument
  selectedLayerIds: string[]
  editingGroupId: string | null
  interactionMode: 'select' | 'interact'
  canGroupSelected: boolean
  zoom: number
  panX: number
  panY: number
  showGrid: boolean
  snapEnabled: boolean
  lockAspect: boolean
  onSelectLayers: (ids: string[]) => void
  onSetEditingGroupId: (groupId: string | null) => void
  onSetEditingScope: (scope: 'scene' | 'global') => void
  onSetZoom: (zoom: number) => void
  onSetPan: (panX: number, panY: number) => void
  onCommitDocPatch: (recipe: (draft: ObsSceneDocument) => void, label?: string) => void
  onCreateEmptyGroup: () => void
  onGroupSelected: () => void
  onUngroup: (groupId: string) => void
  onEnterGroup: (groupId: string, selectChildId?: string) => void
  onExitGroup: () => void
  onFitGroupBounds: (groupId: string) => void
  onMoveOutOfGroup: (layerId: string) => void
  onMoveIntoGroup: (layerIds: string[], groupId: string) => void
  onMoveZOrder: (layerId: string, action: 'top' | 'up' | 'down' | 'bottom') => void
  onToggleLock: (layerId: string) => void
  onHideLayer: (layerId: string) => void
  onDuplicateLayer: (layerId: string) => void
  onDeleteSelected: () => void
  onFitZoomComputed?: (fitZoom: number) => void
}

interface MarqueeState {
  active: boolean
  moved: boolean
  startX: number
  startY: number
  curX: number
  curY: number
  additive: boolean
  baseIds: string[]
  pointerId: number | null
}

function isMoveableHandleTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return Boolean(
    target.closest('.moveable-control') ||
    target.closest('.moveable-rotation-control') ||
    target.closest('.moveable-line'),
  )
}

function isMoveableAreaTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return Boolean(
    target.closest('.moveable-area') ||
    target.closest('.moveable-area-pieces') ||
    target.closest('.moveable-area-piece'),
  )
}

export function SceneCanvas({
  doc,
  selectedLayerIds,
  editingGroupId,
  interactionMode,
  canGroupSelected,
  zoom,
  panX,
  panY,
  showGrid,
  snapEnabled,
  lockAspect,
  onSelectLayers,
  onSetEditingGroupId,
  onSetEditingScope,
  onSetZoom,
  onSetPan,
  onCommitDocPatch,
  onCreateEmptyGroup,
  onGroupSelected,
  onUngroup,
  onEnterGroup,
  onExitGroup,
  onFitGroupBounds,
  onMoveOutOfGroup,
  onMoveIntoGroup,
  onMoveZOrder,
  onToggleLock,
  onHideLayer,
  onDuplicateLayer,
  onDeleteSelected,
  onFitZoomComputed,
}: SceneCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const stageHostRef = useRef<HTMLDivElement | null>(null)
  const docRef = useRef(doc)
  const zoomRef = useRef(zoom)
  const panRef = useRef({ x: panX, y: panY })

  useEffect(() => {
    docRef.current = doc
  }, [doc])

  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])

  useEffect(() => {
    panRef.current = { x: panX, y: panY }
  }, [panX, panY])

  const [isSpaceDown, setIsSpaceDown] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const isSpaceDownRef = useRef(false)
  const isPanningRef = useRef(false)
  const panStateRef = useRef<{
    pointerId: number | null
    startClientX: number
    startClientY: number
    startPanX: number
    startPanY: number
  }>({ pointerId: null, startClientX: 0, startClientY: 0, startPanX: 0, startPanY: 0 })

  const [marqueeBox, setMarqueeBox] = useState<{
    left: number
    top: number
    width: number
    height: number
  } | null>(null)
  const marqueeRef = useRef<MarqueeState>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    curX: 0,
    curY: 0,
    additive: false,
    baseIds: [],
    pointerId: null,
  })

  const pendingMultiSelectClickRef = useRef<{
    pointerId: number
    clientX: number
    clientY: number
    pickedId: string | null
    nextEditingGroupId: string | null
  } | null>(null)

  const [contextMenu, setContextMenu] = useState<{
    open: boolean
    x: number
    y: number
    hits: HitLayerEntry[]
  }>({ open: false, x: 0, y: 0, hits: [] })

  const activeScene = doc.scenes[doc.activeSceneId]
  const sceneLayers = useMemo(
    () =>
      (activeScene?.layerIds ?? [])
        .map((id) => doc.layers[id])
        .filter((layer): layer is ObsSceneLayer => Boolean(layer && layer.visible)),
    [activeScene?.layerIds, doc.layers],
  )
  const globalLayers = useMemo(
    () =>
      doc.globalLayerIds
        .map((id) => doc.layers[id])
        .filter((layer): layer is ObsSceneLayer => Boolean(layer && layer.visible)),
    [doc.globalLayerIds, doc.layers],
  )

  const editingGroupBreadcrumb = useMemo(() => {
    if (!editingGroupId || !doc.layers[editingGroupId]) return []
    const chain = [...getAncestorGroupIds(doc, editingGroupId), editingGroupId]
    return chain.map((id) => doc.layers[id]).filter((l): l is ObsSceneLayer => Boolean(l))
  }, [doc, editingGroupId])

  const recomputeFitZoom = useCallback(() => {
    const vp = viewportRef.current
    if (!vp || !onFitZoomComputed) return
    const pad = 64
    const availW = Math.max(240, vp.clientWidth - pad)
    const availH = Math.max(180, vp.clientHeight - pad)
    const fit = Math.min(availW / doc.canvas.width, availH / doc.canvas.height)
    onFitZoomComputed(Math.min(2, Math.max(0.15, Number(fit.toFixed(2)))))
  }, [doc.canvas.height, doc.canvas.width, onFitZoomComputed])

  useEffect(() => {
    recomputeFitZoom()
    const vp = viewportRef.current
    if (!vp || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => recomputeFitZoom())
    observer.observe(vp)
    return () => observer.disconnect()
  }, [recomputeFitZoom])

  // Space 平移热键监听
  useEffect(() => {
    const isEditable = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false
      return (
        el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        el.isContentEditable
      )
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isEditable(e.target)) {
        isSpaceDownRef.current = true
        setIsSpaceDown(true)
        e.preventDefault()
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        isSpaceDownRef.current = false
        setIsSpaceDown(false)
        isPanningRef.current = false
        setIsPanning(false)
      }
    }
    const onBlur = () => {
      isSpaceDownRef.current = false
      setIsSpaceDown(false)
      isPanningRef.current = false
      setIsPanning(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  // Moveable 实例：挂载在公共父容器（组容器或根舞台），支持组内编辑与 scaleChildren 联动缩放
  useEffect(() => {
    const stageHost = stageHostRef.current
    if (!stageHost || interactionMode !== 'select') return

    const targets: HTMLElement[] = []
    let commonParentGroupId: string | null | undefined
    for (const id of selectedLayerIds) {
      const layer = doc.layers[id]
      if (!layer || isLayerEffectivelyLocked(doc, id) || !isLayerEffectivelyVisible(doc, id)) {
        continue
      }
      const node = stageHost.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(id)}"]`)
      if (!node) continue
      targets.push(node)
      const pId = findLayerParentGroupId(doc, id)
      if (commonParentGroupId === undefined) commonParentGroupId = pId
      else if (commonParentGroupId !== pId) commonParentGroupId = null
    }

    if (targets.length === 0) return
    const resolvedParentId = commonParentGroupId ?? null
    const desiredContainer =
      (resolvedParentId
        ? stageHost.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(resolvedParentId)}"]`)
        : null) ?? stageHost

    const selectedSet = new Set(selectedLayerIds)
    const elementGuidelines: HTMLElement[] = []
    if (snapEnabled) {
      if (resolvedParentId) {
        const grp = doc.layers[resolvedParentId]
        if (grp?.type === 'group') {
          for (const cid of grp.group.childIds) {
            if (selectedSet.has(cid)) continue
            const el = desiredContainer.querySelector<HTMLElement>(
              `:scope > [data-layer-id="${CSS.escape(cid)}"]`,
            )
            if (el) elementGuidelines.push(el)
          }
        }
      } else {
        const topIds = [...(doc.scenes[doc.activeSceneId]?.layerIds ?? []), ...doc.globalLayerIds]
        for (const id of topIds) {
          if (selectedSet.has(id) || !doc.layers[id]?.visible) continue
          const el = desiredContainer.querySelector<HTMLElement>(
            `[data-layer-id="${CSS.escape(id)}"]`,
          )
          if (el) elementGuidelines.push(el)
        }
      }
    }

    const parentGroup = resolvedParentId ? doc.layers[resolvedParentId] : null
    const guideW = parentGroup ? parentGroup.width : doc.canvas.width
    const guideH = parentGroup ? parentGroup.height : doc.canvas.height

    const pendingTransforms = new Map<
      string,
      { x: number; y: number; width: number; height: number; rotation: number }
    >()
    const activeGroupResizes = new Map<
      string,
      { startWidth: number; startHeight: number; snapshot: SubtreeScaleSnapshot }
    >()

    const getLayerState = (el: HTMLElement) => {
      const id = el.dataset.layerId ?? ''
      const existing = pendingTransforms.get(id)
      if (existing) return { id, state: existing }
      const layer = doc.layers[id]
      const initial = {
        x: layer?.x ?? 0,
        y: layer?.y ?? 0,
        width: layer?.width ?? 100,
        height: layer?.height ?? 100,
        rotation: layer?.rotation ?? 0,
      }
      pendingTransforms.set(id, initial)
      return { id, state: initial }
    }

    const applyDomStyle = (
      el: HTMLElement,
      s: { x: number; y: number; width: number; height: number; rotation: number },
    ) => {
      el.style.width = `${s.width}px`
      el.style.height = `${s.height}px`
      el.style.transform = `translate3d(${s.x}px, ${s.y}px, 0) rotate(${s.rotation}deg)`
    }

    const moveableZoom = Math.min(2.2, Math.max(0.75, 0.72 / Math.max(0.25, zoom)))
    const moveable = new Moveable(desiredContainer, {
      target: targets.length === 1 ? targets[0] : targets,
      draggable: true,
      resizable: true,
      rotatable: true,
      keepRatio: lockAspect,
      snappable: snapEnabled,
      snapThreshold: 6,
      isDisplaySnapDigit: true,
      snapDirections: {
        top: true,
        left: true,
        bottom: true,
        right: true,
        center: true,
        middle: true,
      },
      elementSnapDirections: {
        top: true,
        left: true,
        bottom: true,
        right: true,
        center: true,
        middle: true,
      },
      verticalGuidelines: [0, Math.round(guideW / 2), guideW],
      horizontalGuidelines: [0, Math.round(guideH / 2), guideH],
      elementGuidelines,
      zoom: moveableZoom,
      origin: false,
      throttleDrag: 1,
      throttleResize: 1,
      throttleRotate: 1,
    })

    const updateChildrenDomInGroup = (
      groupId: string,
      snapshot: SubtreeScaleSnapshot,
      scaleX: number,
      scaleY: number,
    ) => {
      const fontScale = Math.sqrt(Math.max(0.05, scaleX * scaleY))
      for (const [cid, base] of Object.entries(snapshot)) {
        const childEl = stageHost.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(cid)}"]`)
        if (!childEl) continue
        const nx = Math.round(base.x * scaleX)
        const ny = Math.round(base.y * scaleY)
        const nw = Math.max(12, Math.round(base.width * scaleX))
        const nh = Math.max(12, Math.round(base.height * scaleY))
        const childLayer = doc.layers[cid]
        childEl.style.width = `${nw}px`
        childEl.style.height = `${nh}px`
        childEl.style.transform = `translate3d(${nx}px, ${ny}px, 0) rotate(${childLayer?.rotation ?? 0}deg)`
        if (base.fontSize !== undefined && childLayer?.type === 'text') {
          const span = childEl.querySelector('span')
          if (span) {
            span.style.fontSize = `${Math.max(10, Math.min(240, Math.round(base.fontSize * fontScale)))}px`
          }
        }
      }
      void groupId
    }

    moveable
      .on('drag', (e) => {
        const el = e.target as HTMLElement
        const { state } = getLayerState(el)
        state.x = Math.round(state.x + (e.delta[0] ?? 0))
        state.y = Math.round(state.y + (e.delta[1] ?? 0))
        applyDomStyle(el, state)
      })
      .on('dragEnd', (e) => {
        const el = e.target as HTMLElement
        const id = el.dataset.layerId
        if (!id) return
        const state = pendingTransforms.get(id)
        if (state) {
          onCommitDocPatch((draft) => {
            const l = draft.layers[id]
            if (l) {
              l.x = state.x
              l.y = state.y
            }
          }, '移动图层')
        }
      })
      .on('dragGroup', (e) => {
        pendingMultiSelectClickRef.current = null
        for (const ev of e.events) {
          const el = ev.target as HTMLElement
          const { state } = getLayerState(el)
          state.x = Math.round(state.x + (ev.delta[0] ?? 0))
          state.y = Math.round(state.y + (ev.delta[1] ?? 0))
          applyDomStyle(el, state)
        }
      })
      .on('dragGroupEnd', (e) => {
        const updates: Array<{ id: string; x: number; y: number }> = []
        for (const ev of e.events) {
          const id = (ev.target as HTMLElement).dataset.layerId
          if (!id) continue
          const state = pendingTransforms.get(id)
          if (state) updates.push({ id, x: state.x, y: state.y })
        }
        if (updates.length > 0) {
          onCommitDocPatch((draft) => {
            for (const u of updates) {
              const l = draft.layers[u.id]
              if (l) {
                l.x = u.x
                l.y = u.y
              }
            }
          }, '批量移动图层')
        }
      })
      .on('resizeStart', (e) => {
        const ev = e.inputEvent as MouseEvent | PointerEvent | undefined
        if (ev) moveable.keepRatio = lockAspect || Boolean(ev.shiftKey || ev.ctrlKey)
        const el = e.target as HTMLElement
        const { id, state } = getLayerState(el)
        const layer = doc.layers[id]
        activeGroupResizes.clear()
        if (layer?.type === 'group' && layer.group.scaleChildren !== false) {
          activeGroupResizes.set(id, {
            startWidth: Math.max(1, state.width),
            startHeight: Math.max(1, state.height),
            snapshot: captureGroupSubtreeScaleSnapshot(doc, id),
          })
        }
      })
      .on('resize', (e) => {
        const ev = e.inputEvent as MouseEvent | PointerEvent | undefined
        if (ev) moveable.keepRatio = lockAspect || Boolean(ev.shiftKey || ev.ctrlKey)
        const el = e.target as HTMLElement
        const { id, state } = getLayerState(el)
        state.width = Math.max(24, Math.round(e.width))
        state.height = Math.max(24, Math.round(e.height))
        state.x = Math.round(state.x + (e.drag.delta[0] ?? 0))
        state.y = Math.round(state.y + (e.drag.delta[1] ?? 0))
        applyDomStyle(el, state)
        const grpResize = activeGroupResizes.get(id)
        if (grpResize) {
          updateChildrenDomInGroup(
            id,
            grpResize.snapshot,
            state.width / grpResize.startWidth,
            state.height / grpResize.startHeight,
          )
        }
      })
      .on('resizeEnd', (e) => {
        const el = e.target as HTMLElement
        const id = el.dataset.layerId
        if (!id) return
        const state = pendingTransforms.get(id)
        const grpResize = activeGroupResizes.get(id)
        if (state) {
          onCommitDocPatch((draft) => {
            const l = draft.layers[id]
            if (!l) return
            l.x = state.x
            l.y = state.y
            l.width = state.width
            l.height = state.height
            if (grpResize) {
              applyGroupSubtreeScale(
                draft,
                grpResize.snapshot,
                state.width / grpResize.startWidth,
                state.height / grpResize.startHeight,
              )
            }
          }, '缩放图层')
        }
        activeGroupResizes.clear()
      })
      .on('resizeGroupStart', (e) => {
        pendingMultiSelectClickRef.current = null
        activeGroupResizes.clear()
        for (const ev of e.events) {
          const el = ev.target as HTMLElement
          const { id, state } = getLayerState(el)
          const layer = doc.layers[id]
          if (layer?.type === 'group' && layer.group.scaleChildren !== false) {
            activeGroupResizes.set(id, {
              startWidth: Math.max(1, state.width),
              startHeight: Math.max(1, state.height),
              snapshot: captureGroupSubtreeScaleSnapshot(doc, id),
            })
          }
        }
      })
      .on('resizeGroup', (e) => {
        for (const ev of e.events) {
          const el = ev.target as HTMLElement
          const { id, state } = getLayerState(el)
          state.width = Math.max(24, Math.round(ev.width))
          state.height = Math.max(24, Math.round(ev.height))
          state.x = Math.round(state.x + (ev.drag.delta[0] ?? 0))
          state.y = Math.round(state.y + (ev.drag.delta[1] ?? 0))
          applyDomStyle(el, state)
          const grpResize = activeGroupResizes.get(id)
          if (grpResize) {
            updateChildrenDomInGroup(
              id,
              grpResize.snapshot,
              state.width / grpResize.startWidth,
              state.height / grpResize.startHeight,
            )
          }
        }
      })
      .on('resizeGroupEnd', (e) => {
        const entries: Array<{
          id: string
          state: { x: number; y: number; width: number; height: number }
          grpResize?: { startWidth: number; startHeight: number; snapshot: SubtreeScaleSnapshot }
        }> = []
        for (const ev of e.events) {
          const id = (ev.target as HTMLElement).dataset.layerId
          if (!id) continue
          const state = pendingTransforms.get(id)
          if (state) {
            entries.push({ id, state, grpResize: activeGroupResizes.get(id) })
          }
        }
        if (entries.length > 0) {
          onCommitDocPatch((draft) => {
            for (const entry of entries) {
              const l = draft.layers[entry.id]
              if (!l) continue
              l.x = entry.state.x
              l.y = entry.state.y
              l.width = entry.state.width
              l.height = entry.state.height
              if (entry.grpResize) {
                applyGroupSubtreeScale(
                  draft,
                  entry.grpResize.snapshot,
                  entry.state.width / entry.grpResize.startWidth,
                  entry.state.height / entry.grpResize.startHeight,
                )
              }
            }
          }, '批量缩放图层')
        }
        activeGroupResizes.clear()
      })
      .on('rotate', (e) => {
        const el = e.target as HTMLElement
        const { state } = getLayerState(el)
        state.rotation = Math.round(state.rotation + e.delta)
        applyDomStyle(el, state)
      })
      .on('rotateEnd', (e) => {
        const el = e.target as HTMLElement
        const id = el.dataset.layerId
        if (!id) return
        const state = pendingTransforms.get(id)
        if (state) {
          onCommitDocPatch((draft) => {
            const l = draft.layers[id]
            if (l) l.rotation = state.rotation
          }, '旋转图层')
        }
      })
      .on('rotateGroup', (e) => {
        pendingMultiSelectClickRef.current = null
        for (const ev of e.events) {
          const el = ev.target as HTMLElement
          const { state } = getLayerState(el)
          state.rotation = Math.round(state.rotation + ev.delta)
          state.x = Math.round(state.x + (ev.drag.delta[0] ?? 0))
          state.y = Math.round(state.y + (ev.drag.delta[1] ?? 0))
          applyDomStyle(el, state)
        }
      })
      .on('rotateGroupEnd', (e) => {
        const updates: Array<{ id: string; x: number; y: number; rotation: number }> = []
        for (const ev of e.events) {
          const id = (ev.target as HTMLElement).dataset.layerId
          if (!id) continue
          const state = pendingTransforms.get(id)
          if (state) updates.push({ id, x: state.x, y: state.y, rotation: state.rotation })
        }
        if (updates.length > 0) {
          onCommitDocPatch((draft) => {
            for (const u of updates) {
              const l = draft.layers[u.id]
              if (l) {
                l.x = u.x
                l.y = u.y
                l.rotation = u.rotation
              }
            }
          }, '批量旋转图层')
        }
      })

    return () => {
      moveable.destroy()
    }
  }, [doc, interactionMode, lockAspect, onCommitDocPatch, selectedLayerIds, snapEnabled, zoom])

  const selectSingleLayer = (layerId: string, syncGroupScope = true) => {
    onSelectLayers([layerId])
    if (syncGroupScope) {
      onSetEditingGroupId(findLayerParentGroupId(docRef.current, layerId))
    }
    onSetEditingScope(isLayerInGlobalScope(docRef.current, layerId) ? 'global' : 'scene')
  }

  const handleViewportPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || (isSpaceDownRef.current && e.button === 0)) {
      isPanningRef.current = true
      setIsPanning(true)
      panStateRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: panRef.current.x,
        startPanY: panRef.current.y,
      }
      viewportRef.current?.setPointerCapture(e.pointerId)
      e.preventDefault()
      e.stopPropagation()
      return
    }

    if (e.button !== 0 || interactionMode !== 'select') return
    const target = e.target as HTMLElement | null
    if (target?.closest('[data-viewport-overlay]')) return
    if (isMoveableHandleTarget(e.target)) return
    if (contextMenu.open) setContextMenu((prev) => ({ ...prev, open: false }))

    const stageEl = stageHostRef.current
    if (!stageEl) return

    const hits = collectHitLayersAtClientPoint(doc, stageEl, e.clientX, e.clientY)
    const unlockedHits = hits.filter((h) => !h.effectivelyLocked)

    // Alt + 点击：逐层深度穿透循环选中
    if (e.altKey) {
      const deepCandidates: HitLayerEntry[] = []
      const seen = new Set<string>()
      for (const h of unlockedHits) {
        if (h.layer.type === 'group' && h.layer.group.childIds.length > 0) continue
        if (seen.has(h.layerId)) continue
        seen.add(h.layerId)
        deepCandidates.push(h)
      }
      if (deepCandidates.length === 0) {
        onSelectLayers([])
        onSetEditingGroupId(null)
        return
      }
      const currentId = selectedLayerIds.length === 1 ? selectedLayerIds[0] : null
      const curIdx = currentId ? deepCandidates.findIndex((c) => c.layerId === currentId) : -1
      const nextEntry = deepCandidates[(curIdx + 1) % deepCandidates.length]!
      selectSingleLayer(nextEntry.layerId, true)
      e.stopPropagation()
      return
    }

    // 普通点击 / Shift / Ctrl 多选（含空心框穿透与组内编辑作用域解析）
    const scopedTargets: Array<{
      targetId: string
      nextEditingGroupId: string | null
      hasSolidHit: boolean
    }> = []
    const byTarget = new Map<string, (typeof scopedTargets)[number]>()

    for (const h of unlockedHits) {
      const resolved = resolveTargetAtEditingScope(doc, h.layerId, editingGroupId)
      const solidHit = !h.isHollowInterior
      const existing = byTarget.get(resolved.targetId)
      if (existing) {
        if (solidHit) existing.hasSolidHit = true
      } else {
        const item = {
          targetId: resolved.targetId,
          nextEditingGroupId: resolved.nextEditingGroupId,
          hasSolidHit: solidHit,
        }
        byTarget.set(resolved.targetId, item)
        scopedTargets.push(item)
      }
    }

    const onMoveableArea = isMoveableAreaTarget(e.target)
    const isMultiSelected = selectedLayerIds.length > 1
    const hasToggleModifier = Boolean(e.shiftKey || e.ctrlKey || e.metaKey)

    if (scopedTargets.length === 0) {
      if (isMultiSelected && onMoveableArea && !hasToggleModifier) {
        pendingMultiSelectClickRef.current = {
          pointerId: e.pointerId,
          clientX: e.clientX,
          clientY: e.clientY,
          pickedId: null,
          nextEditingGroupId: null,
        }
        return
      }
      marqueeRef.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        curX: e.clientX,
        curY: e.clientY,
        additive: hasToggleModifier,
        baseIds: [...selectedLayerIds],
        pointerId: e.pointerId,
      }
      viewportRef.current?.setPointerCapture(e.pointerId)
      if (!hasToggleModifier) {
        onSelectLayers([])
        onSetEditingGroupId(null)
      }
      return
    }

    const picked =
      scopedTargets.find((t) => t.hasSolidHit || selectedLayerIds.includes(t.targetId)) ??
      scopedTargets[0]!

    if (hasToggleModifier) {
      if (selectedLayerIds.includes(picked.targetId)) {
        onSelectLayers(selectedLayerIds.filter((id) => id !== picked.targetId))
      } else {
        onSelectLayers([...selectedLayerIds, picked.targetId])
      }
      onSetEditingGroupId(picked.nextEditingGroupId)
      onSetEditingScope(isLayerInGlobalScope(doc, picked.targetId) ? 'global' : 'scene')
      e.stopPropagation()
      return
    }

    if (isMultiSelected && (selectedLayerIds.includes(picked.targetId) || onMoveableArea)) {
      pendingMultiSelectClickRef.current = {
        pointerId: e.pointerId,
        clientX: e.clientX,
        clientY: e.clientY,
        pickedId: picked.targetId,
        nextEditingGroupId: picked.nextEditingGroupId,
      }
      return
    }

    const alreadySelectedSingle =
      selectedLayerIds.length === 1 && selectedLayerIds[0] === picked.targetId
    if (!alreadySelectedSingle) {
      onSelectLayers([picked.targetId])
      onSetEditingGroupId(picked.nextEditingGroupId)
      onSetEditingScope(isLayerInGlobalScope(doc, picked.targetId) ? 'global' : 'scene')
      e.stopPropagation()
    }
  }

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pending = pendingMultiSelectClickRef.current
    if (pending && pending.pointerId === e.pointerId) {
      if (
        Math.abs(e.clientX - pending.clientX) >= 4 ||
        Math.abs(e.clientY - pending.clientY) >= 4
      ) {
        pendingMultiSelectClickRef.current = null
      }
    }

    const m = marqueeRef.current
    if (m.active) {
      if (m.pointerId !== null && e.pointerId !== m.pointerId) return
      m.curX = e.clientX
      m.curY = e.clientY
      if (
        !m.moved &&
        (Math.abs(e.clientX - m.startX) >= 4 || Math.abs(e.clientY - m.startY) >= 4)
      ) {
        m.moved = true
      }
      if (m.moved && viewportRef.current && stageHostRef.current) {
        const vpRect = viewportRef.current.getBoundingClientRect()
        setMarqueeBox({
          left: Math.min(m.startX, m.curX) - vpRect.left,
          top: Math.min(m.startY, m.curY) - vpRect.top,
          width: Math.abs(m.curX - m.startX),
          height: Math.abs(m.curY - m.startY),
        })

        const mLeft = Math.min(m.startX, m.curX)
        const mRight = Math.max(m.startX, m.curX)
        const mTop = Math.min(m.startY, m.curY)
        const mBottom = Math.max(m.startY, m.curY)

        const candidateIds = editingGroupId
          ? ((doc.layers[editingGroupId]?.type === 'group'
              ? doc.layers[editingGroupId].group.childIds
              : []) ?? [])
          : [...(activeScene?.layerIds ?? []), ...doc.globalLayerIds]

        const matchedIds: string[] = []
        for (const id of candidateIds) {
          const layer = doc.layers[id]
          if (!layer || !layer.visible || isLayerEffectivelyLocked(doc, id)) continue
          const el = stageHostRef.current.querySelector<HTMLElement>(
            `[data-layer-id="${CSS.escape(id)}"]`,
          )
          if (!el) continue
          const r = el.getBoundingClientRect()
          if (r.right >= mLeft && r.left <= mRight && r.bottom >= mTop && r.top <= mBottom) {
            matchedIds.push(id)
          }
        }
        if (m.additive) {
          onSelectLayers([...new Set([...m.baseIds, ...matchedIds])])
        } else {
          onSelectLayers(matchedIds)
        }
      }
      return
    }

    if (!isPanningRef.current) return
    const ps = panStateRef.current
    if (ps.pointerId !== null && e.pointerId !== ps.pointerId) return
    onSetPan(
      Math.round(ps.startPanX + (e.clientX - ps.startClientX)),
      Math.round(ps.startPanY + (e.clientY - ps.startClientY)),
    )
  }

  const stopPointerInteractions = (e?: React.PointerEvent<HTMLDivElement>) => {
    const pending = pendingMultiSelectClickRef.current
    if (pending && (!e || pending.pointerId === e.pointerId)) {
      pendingMultiSelectClickRef.current = null
      if (e?.type === 'pointerup') {
        if (pending.pickedId) {
          onSelectLayers([pending.pickedId])
          onSetEditingGroupId(pending.nextEditingGroupId)
          onSetEditingScope(isLayerInGlobalScope(doc, pending.pickedId) ? 'global' : 'scene')
        } else {
          onSelectLayers([])
          onSetEditingGroupId(null)
        }
      }
    }

    const m = marqueeRef.current
    if (m.active && (!e || m.pointerId === null || e.pointerId === m.pointerId)) {
      if (m.pointerId !== null && viewportRef.current?.hasPointerCapture(m.pointerId)) {
        viewportRef.current.releasePointerCapture(m.pointerId)
      }
      m.active = false
      m.moved = false
      m.pointerId = null
      setMarqueeBox(null)
    }

    const ps = panStateRef.current
    if (e && ps.pointerId !== null && e.pointerId !== ps.pointerId) return
    if (ps.pointerId !== null && viewportRef.current?.hasPointerCapture(ps.pointerId)) {
      viewportRef.current.releasePointerCapture(ps.pointerId)
    }
    ps.pointerId = null
    isPanningRef.current = false
    setIsPanning(false)
  }

  const handleViewportDblClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (interactionMode !== 'select' || isMoveableHandleTarget(e.target)) return
    const stageEl = stageHostRef.current
    if (!stageEl) return
    const hits = collectHitLayersAtClientPoint(doc, stageEl, e.clientX, e.clientY).filter(
      (h) => !h.effectivelyLocked,
    )
    const leaf = hits.find((h) => h.layer.type !== 'group') ?? hits[0]
    if (!leaf) return
    const chain =
      leaf.layer.type === 'group' ? [...leaf.ancestorGroupIds, leaf.layerId] : leaf.ancestorGroupIds
    if (chain.length === 0) return

    if (!editingGroupId) {
      const enterId = chain[0]!
      const childToSelect = chain[1] ?? leaf.layerId
      onEnterGroup(enterId, childToSelect === enterId ? undefined : childToSelect)
    } else {
      const idx = chain.indexOf(editingGroupId)
      if (idx >= 0 && idx + 1 < chain.length) {
        const nextGroupId = chain[idx + 1]!
        const childToSelect = chain[idx + 2] ?? leaf.layerId
        onEnterGroup(nextGroupId, childToSelect === nextGroupId ? undefined : childToSelect)
      }
    }
  }

  const handleViewportContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (interactionMode !== 'select') return
    e.preventDefault()
    const stageEl = stageHostRef.current
    const hits = stageEl ? collectHitLayersAtClientPoint(doc, stageEl, e.clientX, e.clientY) : []
    const unlockedHits = hits.filter((h) => !h.effectivelyLocked)
    if (unlockedHits.length > 0) {
      const firstResolved = resolveTargetAtEditingScope(
        doc,
        unlockedHits[0]!.layerId,
        editingGroupId,
      )
      const hitAlreadySelected = unlockedHits.some(
        (h) =>
          selectedLayerIds.includes(h.layerId) ||
          h.ancestorGroupIds.some((gid) => selectedLayerIds.includes(gid)),
      )
      if (!hitAlreadySelected && selectedLayerIds.length <= 1) {
        onSelectLayers([firstResolved.targetId])
        onSetEditingGroupId(firstResolved.nextEditingGroupId)
      }
    }
    setContextMenu({ open: true, x: e.clientX, y: e.clientY, hits })
  }

  const handleViewportWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (contextMenu.open) setContextMenu((prev) => ({ ...prev, open: false }))
    if (interactionMode === 'interact' && !e.ctrlKey && !e.metaKey) {
      const target = e.target as HTMLElement | null
      if (target?.closest('[data-layer-id]')) return
    }
    if (e.deltaY === 0) return

    const oldZoom = zoom
    const factor = e.ctrlKey ? Math.exp(-e.deltaY * 0.008) : e.deltaY > 0 ? 1 / 1.1 : 1.1
    const nextZoom = Math.min(4, Math.max(0.1, Math.round(oldZoom * factor * 1000) / 1000))
    if (nextZoom === oldZoom) return

    const vp = viewportRef.current
    if (vp) {
      const rect = vp.getBoundingClientRect()
      const mx = e.clientX - (rect.left + rect.width / 2)
      const my = e.clientY - (rect.top + rect.height / 2)
      const ratio = nextZoom / oldZoom
      onSetPan(Math.round(mx - (mx - panX) * ratio), Math.round(my - (my - panY) * ratio))
    }
    onSetZoom(nextZoom)
  }

  return (
    <div
      ref={viewportRef}
      tabIndex={0}
      onMouseDownCapture={(e) => {
        if (e.button === 1 || (isSpaceDownRef.current && e.button === 0)) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
      onPointerDownCapture={handleViewportPointerDownCapture}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={stopPointerInteractions}
      onPointerCancel={stopPointerInteractions}
      onLostPointerCapture={() => stopPointerInteractions()}
      onDoubleClick={handleViewportDblClick}
      onContextMenu={handleViewportContextMenu}
      onWheel={handleViewportWheel}
      className={`flex-1 min-w-0 min-h-0 overflow-hidden bg-muted/40 flex-center outline-none relative select-none ${
        isPanning ? 'cursor-grabbing' : isSpaceDown ? 'cursor-grab' : ''
      }`}
    >
      {/* 缩放与平移后的逻辑画布壳 */}
      <div
        ref={stageHostRef}
        className="relative shrink-0 shadow-2xl ring-1 ring-border overflow-hidden origin-center"
        style={{
          width: `${doc.canvas.width}px`,
          height: `${doc.canvas.height}px`,
          transform: `translate3d(${panX}px, ${panY}px, 0) scale(${zoom})`,
          backgroundColor: doc.canvas.background || '#0b1120',
        }}
      >
        {showGrid ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(148,163,184,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.35) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          />
        ) : null}

        {sceneLayers.map((layer, idx) => (
          <CanvasLayerNode
            key={layer.id}
            doc={doc}
            layer={layer}
            zIndex={idx + 1}
            selectedLayerIds={selectedLayerIds}
            editingGroupId={editingGroupId}
            interactionMode={interactionMode}
          />
        ))}

        {globalLayers.map((layer, idx) => (
          <CanvasLayerNode
            key={`global-${layer.id}`}
            doc={doc}
            layer={layer}
            zIndex={1000 + idx}
            selectedLayerIds={selectedLayerIds}
            editingGroupId={editingGroupId}
            interactionMode={interactionMode}
          />
        ))}
      </div>

      {/* 组内编辑面包屑条 */}
      {editingGroupBreadcrumb.length > 0 ? (
        <div
          data-viewport-overlay
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 rounded-full border border-primary/35 bg-card/95 px-3 py-1 text-xs shadow-md backdrop-blur"
        >
          <Button
            variant="ghost"
            size="xs"
            className="px-1.5 text-muted-foreground hover:text-foreground"
            onClick={() => onSetEditingGroupId(null)}
          >
            根场景
          </Button>
          {editingGroupBreadcrumb.map((grp, idx) => (
            <div
              key={grp.id}
              className="flex items-center gap-1"
            >
              <ChevronRight className="size-3 text-muted-foreground" />
              <Button
                variant={idx === editingGroupBreadcrumb.length - 1 ? 'secondary' : 'ghost'}
                size="xs"
                className="px-2 gap-1"
                onClick={() => onSetEditingGroupId(grp.id)}
              >
                <FolderOpen className="size-3 text-amber-500" />
                <span>{grp.name}</span>
              </Button>
            </div>
          ))}
          <SimpleTooltip content="退出组编辑 (Esc)">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="退出组编辑"
              onClick={onExitGroup}
            >
              <X className="size-3" />
            </Button>
          </SimpleTooltip>
        </div>
      ) : null}

      {/* 框选多选区域 */}
      {marqueeBox ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-30 border border-[var(--brand)] bg-[var(--brand)]/15"
          style={{
            left: `${marqueeBox.left}px`,
            top: `${marqueeBox.top}px`,
            width: `${marqueeBox.width}px`,
            height: `${marqueeBox.height}px`,
          }}
        />
      ) : null}

      {/* 底部画布状态条 */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-10 hidden lg:flex items-center gap-2 rounded-full border border-border bg-card/90 backdrop-blur-sm px-3 py-1 text-[11px] text-muted-foreground shadow-sm whitespace-nowrap">
        <Layers className="size-3.5 text-[var(--brand)] shrink-0" />
        <span>
          {doc.canvas.width}×{doc.canvas.height} · {Math.round(zoom * 100)}%
        </span>
        <span>·</span>
        <span>
          {selectedLayerIds.length === 0
            ? '拖拽框选 / 空格+左键或中键平移 / Alt+点击穿透 / 双击组钻入'
            : selectedLayerIds.length === 1
              ? `已选：${doc.layers[selectedLayerIds[0]!]?.name ?? ''}（${
                  LAYER_TYPE_LABEL_MAP[doc.layers[selectedLayerIds[0]!]?.type ?? 'shape']
                }）`
              : `已选中 ${selectedLayerIds.length} 个图层`}
        </span>
      </div>

      <SceneCanvasContextMenu
        open={contextMenu.open}
        x={contextMenu.x}
        y={contextMenu.y}
        doc={doc}
        hitEntries={contextMenu.hits}
        selectedLayerIds={selectedLayerIds}
        editingGroupId={editingGroupId}
        canGroupSelected={canGroupSelected}
        onClose={() => setContextMenu((prev) => ({ ...prev, open: false }))}
        onSelectLayer={(id) => selectSingleLayer(id, true)}
        onCreateEmptyGroup={onCreateEmptyGroup}
        onGroupSelected={onGroupSelected}
        onUngroup={onUngroup}
        onEnterGroup={onEnterGroup}
        onExitGroup={onExitGroup}
        onFitGroupBounds={onFitGroupBounds}
        onMoveOutOfGroup={onMoveOutOfGroup}
        onMoveIntoGroup={onMoveIntoGroup}
        onMoveZOrder={onMoveZOrder}
        onToggleLock={onToggleLock}
        onHideLayer={onHideLayer}
        onDuplicateLayer={onDuplicateLayer}
        onDeleteSelected={onDeleteSelected}
      />
    </div>
  )
}
