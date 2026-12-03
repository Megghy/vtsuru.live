import {
  findLayerParentGroupId,
  isLayerEffectivelyLocked,
  type ObsModuleId,
  type ObsSceneLayer,
  type ObsSceneLayerType,
  type WidgetConfigMode,
} from '@vtsuru/scene-core/obs-scene'
import { toast } from '@vtsuru/ui'

import { buildIsolatedChannelId, createDefaultLayer, isBridgeWidget } from './layerFactories'
import { getObsWidgetSyncState, updateObsWidgetSyncState } from './obsSceneApi'
import { selectCurrentProject, type ObsSceneStore } from './obsSceneStore'
import {
  cloneLayerSubtree,
  collectSubtreeLayerIds,
  findParentContainer,
  fitGroupBoundsToChildrenInDoc,
  groupLayersInDoc,
  isLayerInGlobalScope,
  moveLayerOutOfGroupInDoc,
  moveLayerToContainerWithTransform,
  ungroupLayerInDoc,
} from './sceneTreeUtils'

export function createSceneLayerActions(
  { getState: get }: ObsSceneStore,
  isDemoMode: boolean,
  accountId?: number,
) {
  const { commitDoc, setSelection } = get()

  function addLayer(
    type: ObsSceneLayerType,
    scope: 'scene' | 'global' = 'scene',
    options?: { widgetComponentId?: string; moduleId?: ObsModuleId },
  ) {
    const { doc } = get()
    const seq = Object.keys(doc.layers).length + 1
    const layer = createDefaultLayer(type, seq, {
      ...options,
      canvas: doc.canvas,
    })
    const resolvedScope = type === 'obs-source' ? 'scene' : scope
    commitDoc(
      (draft) => {
        draft.layers[layer.id] = layer
        if (resolvedScope === 'global') {
          draft.globalLayerIds.push(layer.id)
        } else {
          const scene = draft.scenes[draft.activeSceneId]
          if (scene) scene.layerIds.push(layer.id)
        }
      },
      `新增图层: ${layer.name}`,
      { selectedLayerIds: [layer.id], editingGroupId: null, editingScope: resolvedScope },
    )
  }

  function updateLayer(
    layerId: string,
    updater: (layer: ObsSceneLayer) => void,
    label = '更新图层属性',
  ) {
    commitDoc((draft) => {
      const layer = draft.layers[layerId]
      if (!layer) return
      updater(layer)
    }, label)
  }

  function duplicateLayer(layerId: string) {
    const { doc } = get()
    if (!doc.layers[layerId]) return
    let createdId: string | null = null
    commitDoc(
      (draft) => {
        const parent = findParentContainer(draft, layerId)
        if (!parent) return
        const newId = cloneLayerSubtree(draft, layerId, { dx: 24, dy: 24, renameRoot: true })
        if (!newId) return
        parent.list.splice(parent.index + 1, 0, newId)
        createdId = newId
      },
      '复制图层',
      () => (createdId ? { selectedLayerIds: [createdId] } : {}),
    )
  }

  function deleteLayers(layerIds: readonly string[]) {
    const { doc } = get()
    const unlockedIds = layerIds.filter((id) => !isLayerEffectivelyLocked(doc, id))
    if (unlockedIds.length === 0) return
    const toDelete = new Set<string>()
    for (const id of unlockedIds) {
      for (const subId of collectSubtreeLayerIds(doc, id)) {
        toDelete.add(subId)
      }
    }
    if (toDelete.size === 0) return

    commitDoc((draft) => {
      for (const id of toDelete) {
        delete draft.layers[id]
      }
      draft.globalLayerIds = draft.globalLayerIds.filter((id) => !toDelete.has(id))
      for (const scene of Object.values(draft.scenes)) {
        scene.layerIds = scene.layerIds.filter((id) => !toDelete.has(id))
      }
      for (const layer of Object.values(draft.layers)) {
        if (layer.type === 'group') {
          layer.group.childIds = layer.group.childIds.filter((id) => !toDelete.has(id))
        }
      }
    }, '删除图层')
  }

  function reorderLayerList(scope: 'scene' | 'global', nextOrderedIds: string[]) {
    commitDoc((draft) => {
      if (scope === 'global') {
        draft.globalLayerIds = nextOrderedIds
      } else {
        const scene = draft.scenes[draft.activeSceneId]
        if (scene) scene.layerIds = nextOrderedIds
      }
    }, '调整图层顺序')
  }

  function reorderGroupChildren(groupId: string, nextOrderedIds: string[]) {
    commitDoc((draft) => {
      const grp = draft.layers[groupId]
      if (grp && grp.type === 'group') {
        grp.group.childIds = nextOrderedIds
      }
    }, '调整组内图层顺序')
  }

  function moveLayerScope(layerId: string, toScope: 'scene' | 'global') {
    const { doc } = get()
    const layer = doc.layers[layerId]
    if (!layer) return
    if (layer.type === 'obs-source' && toScope === 'global') {
      toast.warning('本地 OBS 源图层仅支持置于子场景顶层')
      return
    }
    commitDoc(
      (draft) => {
        while (findLayerParentGroupId(draft, layerId)) {
          if (!moveLayerOutOfGroupInDoc(draft, layerId)) break
        }
        draft.globalLayerIds = draft.globalLayerIds.filter((id) => id !== layerId)
        for (const sc of Object.values(draft.scenes)) {
          sc.layerIds = sc.layerIds.filter((id) => id !== layerId)
        }
        if (toScope === 'global') {
          draft.globalLayerIds.push(layerId)
        } else {
          draft.scenes[draft.activeSceneId]?.layerIds.push(layerId)
        }
      },
      '切换图层作用域',
      { editingScope: toScope, editingGroupId: null },
    )
  }

  function addEmptyGroup(scope: 'scene' | 'global' = get().editingScope) {
    addLayer('group', scope)
  }

  function groupSelectedLayers(customName?: string) {
    const { selectedLayerIds } = get()
    let createdGroupId: string | null = null
    commitDoc(
      (draft) => {
        const grp = groupLayersInDoc(draft, selectedLayerIds, customName)
        if (grp) createdGroupId = grp.id
      },
      '合并图层分组',
      () => (createdGroupId ? { selectedLayerIds: [createdGroupId] } : {}),
    )
    if (!createdGroupId) {
      toast.warning('请选择同一层级内的至少 2 个非 OBS 原生源图层进行编组')
      return
    }
    toast.success('已合并为图层分组')
  }

  function ungroupLayer(groupId: string) {
    const { doc, editingGroupId } = get()
    const target = doc.layers[groupId]
    if (!target || target.type !== 'group') return
    const parentBefore = findLayerParentGroupId(doc, groupId)
    let restoredIds: string[] = []
    commitDoc(
      (draft) => {
        restoredIds = ungroupLayerInDoc(draft, groupId)
      },
      '解散分组',
      () => ({
        editingGroupId: editingGroupId === groupId ? parentBefore : editingGroupId,
        selectedLayerIds: restoredIds,
      }),
    )
    toast.success('已解散分组')
  }

  function enterGroupEdit(groupId: string, selectChildId?: string) {
    const { doc } = get()
    const group = doc.layers[groupId]
    if (group?.type !== 'group') return
    const childId =
      selectChildId && doc.layers[selectChildId] ? selectChildId : group.group.childIds.at(-1)
    const selection = { editingGroupId: groupId, selectedLayerIds: childId ? [childId] : [] }
    if (!group.group.collapsed) {
      setSelection(selection)
      return
    }
    commitDoc(
      (draft) => {
        const layer = draft.layers[groupId]
        if (layer?.type === 'group') layer.group.collapsed = false
      },
      '展开分组',
      selection,
    )
  }

  function exitGroupEdit() {
    const { doc, editingGroupId, selectedLayerIds } = get()
    if (!editingGroupId) return
    setSelection({
      editingGroupId: findLayerParentGroupId(doc, editingGroupId),
      selectedLayerIds: doc.layers[editingGroupId] ? [editingGroupId] : selectedLayerIds,
    })
  }

  function moveLayerOutOfGroup(layerId: string) {
    commitDoc(
      (draft) => {
        moveLayerOutOfGroupInDoc(draft, layerId)
      },
      '移出分组',
      (doc) => ({
        editingGroupId: findLayerParentGroupId(doc, layerId),
        selectedLayerIds: [layerId],
      }),
    )
  }

  function moveLayersIntoGroup(layerIds: string[], targetGroupId: string) {
    const { doc } = get()
    const grp = doc.layers[targetGroupId]
    if (!grp || grp.type !== 'group') return
    commitDoc(
      (draft) => {
        for (const id of layerIds) {
          moveLayerToContainerWithTransform(draft, draft.activeSceneId, id, {
            containerType: 'group',
            groupId: targetGroupId,
            index: (draft.layers[targetGroupId] as { group: { childIds: string[] } }).group.childIds
              .length,
          })
        }
        const target = draft.layers[targetGroupId]
        if (target?.type === 'group') target.group.collapsed = false
      },
      '移入分组',
      { editingGroupId: targetGroupId, selectedLayerIds: layerIds },
    )
    toast.success(`已移入「${grp.name}」`)
  }

  function fitGroupBounds(groupId: string) {
    commitDoc((draft) => {
      fitGroupBoundsToChildrenInDoc(draft, groupId)
    }, '自适应组边界')
  }

  function moveLayerZOrder(layerId: string, action: 'top' | 'up' | 'down' | 'bottom') {
    commitDoc((draft) => {
      const parent = findParentContainer(draft, layerId)
      if (!parent || parent.list.length <= 1) return
      const idx = parent.index
      let nextIdx = idx
      if (action === 'top') nextIdx = parent.list.length - 1
      else if (action === 'bottom') nextIdx = 0
      else if (action === 'up') nextIdx = Math.min(parent.list.length - 1, idx + 1)
      else if (action === 'down') nextIdx = Math.max(0, idx - 1)
      if (nextIdx === idx) return
      const [item] = parent.list.splice(idx, 1)
      if (item) parent.list.splice(nextIdx, 0, item)
    }, '调整图层层级')
  }

  function alignSelectedLayers(
    mode: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom',
  ) {
    const { doc, selectedLayerIds } = get()
    const targets = selectedLayerIds
      .map((id) => doc.layers[id])
      .filter((l): l is ObsSceneLayer => Boolean(l && !isLayerEffectivelyLocked(doc, l.id)))
    if (targets.length < 2) return
    const minX = Math.min(...targets.map((l) => l.x))
    const maxX = Math.max(...targets.map((l) => l.x + l.width))
    const minY = Math.min(...targets.map((l) => l.y))
    const maxY = Math.max(...targets.map((l) => l.y + l.height))
    const midX = (minX + maxX) / 2
    const midY = (minY + maxY) / 2

    commitDoc((draft) => {
      for (const l of targets) {
        const d = draft.layers[l.id]
        if (!d) continue
        if (mode === 'left') d.x = Math.round(minX)
        else if (mode === 'right') d.x = Math.round(maxX - d.width)
        else if (mode === 'center-x') d.x = Math.round(midX - d.width / 2)
        else if (mode === 'top') d.y = Math.round(minY)
        else if (mode === 'bottom') d.y = Math.round(maxY - d.height)
        else if (mode === 'center-y') d.y = Math.round(midY - d.height / 2)
      }
    }, '对齐图层')
  }

  function nudgeSelectedLayers(dx: number, dy: number) {
    const { selectedLayerIds } = get()
    if (selectedLayerIds.length === 0) return
    commitDoc((draft) => {
      for (const id of selectedLayerIds) {
        const layer = draft.layers[id]
        if (!layer || isLayerEffectivelyLocked(draft, id)) continue
        layer.x = Math.round(layer.x + dx)
        layer.y = Math.round(layer.y + dy)
      }
    }, '微调图层坐标')
  }

  async function setWidgetConfigMode(
    layerId: string,
    mode: WidgetConfigMode,
    sharedChannel = 'default',
  ) {
    const { doc, projectRevision } = get()
    const layer = doc.layers[layerId]
    if (!layer || layer.type !== 'vtsuru-widget') return
    const componentId = layer.widget.componentId
    if (!isBridgeWidget(componentId)) {
      updateLayer(layerId, (d) => {
        if (d.type === 'vtsuru-widget') d.widget.configMode = mode
      })
      return
    }
    if (mode === 'isolated') {
      const prevChannel = layer.widget.channelId || 'default'
      const isolatedChannel = buildIsolatedChannelId(layer.id)
      if (!isDemoMode) {
        const ownerId = selectCurrentProject(get())?.ownerUserId ?? accountId
        const targetSnap = await getObsWidgetSyncState(componentId, isolatedChannel, ownerId)
        if (get().projectRevision !== projectRevision) return
        if (!targetSnap?.data) {
          const sourceSnap = await getObsWidgetSyncState(componentId, prevChannel, ownerId)
          if (get().projectRevision !== projectRevision) return
          if (sourceSnap?.data) {
            await updateObsWidgetSyncState(componentId, isolatedChannel, sourceSnap.data, '').catch(
              () => {},
            )
          }
        }
      }
      if (get().projectRevision !== projectRevision) return
      updateLayer(
        layerId,
        (d) => {
          if (d.type === 'vtsuru-widget') {
            d.widget.configMode = 'isolated'
            d.widget.channelId = isolatedChannel
          }
        },
        '切换小组件独立配置',
      )
      toast.success('已切换为独立保存配置，修改不会影响外部组件库通道')
    } else {
      const resolved = sharedChannel.trim() || 'default'
      updateLayer(
        layerId,
        (d) => {
          if (d.type === 'vtsuru-widget') {
            d.widget.configMode = 'shared'
            d.widget.channelId = resolved
          }
        },
        '切换小组件复用通道',
      )
      toast.success(`已切换为复用通道「${resolved}」`)
    }
  }

  function selectLayerFromTree(layerId: string, additive = false) {
    const { doc, selectedLayerIds: ids } = get()
    if (!doc.layers[layerId]) return
    const selectedLayerIds = additive
      ? ids.includes(layerId)
        ? ids.filter((id) => id !== layerId)
        : [...ids, layerId]
      : [layerId]
    setSelection({
      selectedLayerIds,
      editingGroupId: findLayerParentGroupId(doc, layerId),
      editingScope: isLayerInGlobalScope(doc, layerId) ? 'global' : 'scene',
    })
  }

  function moveLayerToContainer(
    layerId: string,
    target: { containerType: 'scene' | 'global' | 'group'; groupId?: string; index: number },
  ) {
    const { doc } = get()
    const layer = doc.layers[layerId]
    if (!layer) return
    if (layer.type === 'obs-source' && target.containerType !== 'scene') {
      toast.warning('本地 OBS 源图层仅支持置于子场景顶层')
      return
    }
    commitDoc(
      (draft) => {
        const ok = moveLayerToContainerWithTransform(draft, draft.activeSceneId, layerId, target)
        if (ok && target.containerType === 'group' && target.groupId) {
          const grp = draft.layers[target.groupId]
          if (grp?.type === 'group') grp.group.collapsed = false
        }
      },
      '移动图层容器',
      {
        selectedLayerIds: [layerId],
        editingScope: target.containerType === 'global' ? 'global' : 'scene',
        editingGroupId: target.containerType === 'group' ? (target.groupId ?? null) : null,
      },
    )
  }

  return {
    addLayer,
    updateLayer,
    duplicateLayer,
    deleteLayers,
    reorderLayerList,
    reorderGroupChildren,
    moveLayerScope,
    addEmptyGroup,
    groupSelectedLayers,
    ungroupLayer,
    enterGroupEdit,
    exitGroupEdit,
    moveLayerOutOfGroup,
    moveLayersIntoGroup,
    fitGroupBounds,
    moveLayerZOrder,
    alignSelectedLayers,
    nudgeSelectedLayers,
    setWidgetConfigMode,
    selectLayerFromTree,
    moveLayerToContainer,
  }
}
