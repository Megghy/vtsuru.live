import type { ResponseSceneProjectDetail, ResponseSceneProjectSummary } from '@vtsuru/api/generated'
import { PatchHistoryStack } from '@vtsuru/scene-core'
import {
  findLayerParentGroupId,
  isLayerEffectivelyLocked,
  normalizeSceneDocument,
  type ObsModuleId,
  type ObsSceneDocument,
  type ObsSceneLayer,
  type ObsSceneLayerType,
  type ObsSceneTransition,
  type WidgetConfigMode,
} from '@vtsuru/scene-core/obs-scene'
import { toast } from '@vtsuru/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useAccount } from '../../auth/useAccount'
import {
  buildIsolatedChannelId,
  createDefaultLayer,
  createDemoSceneDocument,
  generateSceneId,
  isBridgeWidget,
} from './layerFactories'
import {
  createObsSceneProject,
  deleteObsSceneProject,
  getObsSceneProject,
  getObsWidgetSyncState,
  listObsSceneProjects,
  publishObsSceneProject,
  rotateObsSceneShareKey,
  saveObsSceneDraft,
  switchObsActiveScene,
  updateObsWidgetSyncState,
} from './obsSceneApi'
import {
  cloneLayerSubtree,
  collectSubtreeLayerIds,
  findParentContainer,
  fitGroupBoundsToChildrenInDoc,
  groupLayersInDoc,
  isLayerInGlobalScope,
  moveLayerOutOfGroupInDoc,
  moveLayerToContainerWithTransform,
  resolveCommonParentForGrouping,
  ungroupLayerInDoc,
} from './sceneTreeUtils'

export interface ObsSceneProjectRecord {
  id: string
  numericId: number | null
  ownerUserId?: number
  name: string
  shareKey: string
  publishedVersion: number
  hasPublished: boolean
  updatedAt: string
  publishedAt?: string | null
  draftDocument?: ObsSceneDocument | null
  publishedJson?: string | null
}

function createDemoProject(): ObsSceneProjectRecord {
  const doc = createDemoSceneDocument()
  const now = new Date().toISOString()
  return {
    id: 'demo-scene-project',
    numericId: null,
    ownerUserId: 10001,
    name: '默认直播场景包',
    shareKey: 'demo-stage-01',
    publishedVersion: 1,
    hasPublished: true,
    updatedAt: now,
    publishedAt: now,
    draftDocument: doc,
    publishedJson: JSON.stringify(doc),
  }
}

function parseDocJson(raw: string | null | undefined): ObsSceneDocument | null {
  if (!raw) return null
  try {
    return normalizeSceneDocument(JSON.parse(raw))
  } catch {
    return null
  }
}

function summaryToRecord(s: ResponseSceneProjectSummary): ObsSceneProjectRecord {
  return {
    id: String(s.id),
    numericId: s.id,
    name: s.name || '未命名场景项目',
    shareKey: s.shareKey,
    publishedVersion: s.publishedVersion,
    hasPublished: s.hasPublished,
    updatedAt: s.updateTime ? new Date(s.updateTime).toISOString() : new Date().toISOString(),
    publishedAt: s.publishTime ? new Date(s.publishTime).toISOString() : null,
  }
}

function detailToRecord(d: ResponseSceneProjectDetail): ObsSceneProjectRecord {
  const parsedDraft = parseDocJson(d.draftJson)
  return {
    id: String(d.id),
    numericId: d.id,
    ownerUserId: d.ownerUserId,
    name: d.name || '未命名场景项目',
    shareKey: d.shareKey,
    publishedVersion: d.publishedVersion,
    hasPublished: d.hasPublished,
    updatedAt: d.updateTime ? new Date(d.updateTime).toISOString() : new Date().toISOString(),
    publishedAt: d.publishTime ? new Date(d.publishTime).toISOString() : null,
    draftDocument: parsedDraft ?? createDemoSceneDocument(),
    publishedJson: d.publishedJson ?? null,
  }
}

export function useObsSceneEditor() {
  const { account, isDemoMode } = useAccount()
  const historyRef = useRef(new PatchHistoryStack<ObsSceneDocument>(120))

  const [projects, setProjects] = useState<ObsSceneProjectRecord[]>(() => [createDemoProject()])
  const [currentProjectId, setCurrentProjectId] = useState<string>('demo-scene-project')
  const [doc, setDoc] = useState<ObsSceneDocument>(() => createDemoSceneDocument())
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>(['layer_game_src'])
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null)
  const [editingScope, setEditingScope] = useState<'scene' | 'global'>('scene')
  const [interactionMode, setInteractionMode] = useState<'select' | 'interact'>('select')
  const [isLoading, setIsLoading] = useState<boolean>(!isDemoMode)
  const [isSaving, setIsSaving] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [autoLivePublish, setAutoLivePublish] = useState(false)
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false })

  const [zoom, setZoom] = useState(0.55)
  const [panX, setPanX] = useState(0)
  const [panY, setPanY] = useState(0)
  const [showGrid, setShowGrid] = useState(true)
  const [snapEnabled, setSnapEnabled] = useState(true)
  const [lockAspect, setLockAspect] = useState(false)

  const syncHistoryFlags = useCallback(() => {
    setHistoryState({
      canUndo: historyRef.current.canUndo,
      canRedo: historyRef.current.canRedo,
    })
  }, [])

  const currentProject = useMemo(
    () => projects.find((p) => p.id === currentProjectId) ?? projects[0] ?? null,
    [projects, currentProjectId],
  )

  const activeScene = doc.scenes[doc.activeSceneId] ?? null
  const selectedLayer = useMemo(
    () => (selectedLayerIds.length === 1 ? (doc.layers[selectedLayerIds[0]!] ?? null) : null),
    [doc.layers, selectedLayerIds],
  )

  const canGroupSelected = useMemo(
    () => resolveCommonParentForGrouping(doc, selectedLayerIds) !== null,
    [doc, selectedLayerIds],
  )

  const selectedParentGroup = useMemo(() => {
    if (selectedLayerIds.length !== 1) return null
    const pid = findLayerParentGroupId(doc, selectedLayerIds[0]!)
    return pid ? (doc.layers[pid] ?? null) : null
  }, [doc, selectedLayerIds])

  const hasUnpublishedChanges = useMemo(() => {
    if (!currentProject) return false
    if (!currentProject.hasPublished || !currentProject.publishedJson) return true
    return JSON.stringify(doc) !== currentProject.publishedJson
  }, [currentProject, doc])

  const applyLoadedDocument = useCallback(
    (nextDoc: ObsSceneDocument) => {
      historyRef.current.clear()
      setDoc(nextDoc)
      const firstLayer =
        nextDoc.scenes[nextDoc.activeSceneId]?.layerIds[0] ?? nextDoc.globalLayerIds[0]
      setSelectedLayerIds(firstLayer ? [firstLayer] : [])
      setEditingGroupId(null)
      setEditingScope('scene')
      setIsDirty(false)
      syncHistoryFlags()
    },
    [syncHistoryFlags],
  )

  // 初始化加载：先 GET /api/obs-scene/list 拿摘要列表，再 GET /api/obs-scene/{id} 解析 draftJson
  useEffect(() => {
    if (isDemoMode) return
    let cancelled = false
    const loadProjects = async () => {
      try {
        const summaries = await listObsSceneProjects()
        if (cancelled) return
        if (summaries.length > 0) {
          const summaryRecords = summaries.map(summaryToRecord)
          setProjects(summaryRecords)
          const first = summaryRecords[0]!
          const detail = await getObsSceneProject(first.numericId!)
          if (cancelled) return
          const detailRec = detailToRecord(detail)
          setProjects((prev) => prev.map((p) => (p.id === detailRec.id ? detailRec : p)))
          setCurrentProjectId(detailRec.id)
          applyLoadedDocument(detailRec.draftDocument ?? createDemoSceneDocument())
        } else {
          const initialDoc = createDemoSceneDocument()
          const detail = await createObsSceneProject({
            name: '我的直播场景',
            draftJson: JSON.stringify(initialDoc),
          })
          if (cancelled) return
          const detailRec = detailToRecord(detail)
          setProjects([detailRec])
          setCurrentProjectId(detailRec.id)
          applyLoadedDocument(detailRec.draftDocument ?? initialDoc)
        }
      } catch {
        if (!cancelled) {
          toast.info('未连接到远端场景列表，已切换为本地演示场景')
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void loadProjects()
    return () => {
      cancelled = true
    }
  }, [applyLoadedDocument, isDemoMode])

  const commitDoc = useCallback(
    (recipe: (draft: ObsSceneDocument) => void, label?: string) => {
      setDoc((prev) => {
        const next = historyRef.current.commit(prev, recipe, label)
        if (next !== prev) {
          setIsDirty(true)
          syncHistoryFlags()
        }
        return next
      })
    },
    [syncHistoryFlags],
  )

  const undo = useCallback(() => {
    setDoc((prev) => {
      const next = historyRef.current.undo(prev)
      if (next !== prev) {
        setIsDirty(true)
        syncHistoryFlags()
      }
      return next
    })
  }, [syncHistoryFlags])

  const redo = useCallback(() => {
    setDoc((prev) => {
      const next = historyRef.current.redo(prev)
      if (next !== prev) {
        setIsDirty(true)
        syncHistoryFlags()
      }
      return next
    })
  }, [syncHistoryFlags])

  const selectProject = useCallback(
    async (projectId: string) => {
      const target = projects.find((p) => p.id === projectId)
      if (!target) return
      setCurrentProjectId(target.id)
      if (!isDemoMode && target.numericId) {
        try {
          const detail = await getObsSceneProject(target.numericId)
          const detailRec = detailToRecord(detail)
          setProjects((prev) => prev.map((p) => (p.id === detailRec.id ? detailRec : p)))
          applyLoadedDocument(detailRec.draftDocument ?? createDemoSceneDocument())
          return
        } catch (err) {
          toast.error(err instanceof Error ? err.message : '加载项目详情失败')
        }
      }
      applyLoadedDocument(target.draftDocument ?? createDemoSceneDocument())
    },
    [applyLoadedDocument, isDemoMode, projects],
  )

  const createProject = useCallback(
    async (name: string) => {
      const trimmed = name.trim() || '新建直播场景'
      const freshDoc = createDemoSceneDocument()
      if (isDemoMode) {
        const record: ObsSceneProjectRecord = {
          id: generateSceneId('proj'),
          numericId: null,
          ownerUserId: account?.id ?? 10001,
          name: trimmed,
          shareKey: generateSceneId('key').replace('_', '-'),
          publishedVersion: 0,
          hasPublished: false,
          updatedAt: new Date().toISOString(),
          draftDocument: freshDoc,
          publishedJson: null,
        }
        setProjects((prev) => [record, ...prev])
        setCurrentProjectId(record.id)
        applyLoadedDocument(freshDoc)
        toast.success(`已创建本地场景项目「${trimmed}」`)
        return
      }
      try {
        const detail = await createObsSceneProject({
          name: trimmed,
          draftJson: JSON.stringify(freshDoc),
        })
        const created = detailToRecord(detail)
        setProjects((prev) => [created, ...prev])
        setCurrentProjectId(created.id)
        applyLoadedDocument(created.draftDocument ?? freshDoc)
        toast.success(`已创建场景项目「${created.name}」`)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '创建项目失败')
      }
    },
    [account?.id, applyLoadedDocument, isDemoMode],
  )

  const renameProject = useCallback(
    async (projectId: string, nextName: string) => {
      const trimmed = nextName.trim()
      if (!trimmed) return
      const target = projects.find((p) => p.id === projectId)
      if (!target) return
      setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, name: trimmed } : p)))
      if (!isDemoMode && target.numericId) {
        try {
          const payloadDoc = projectId === currentProjectId ? doc : (target.draftDocument ?? doc)
          const updated = await saveObsSceneDraft(target.numericId, {
            name: trimmed,
            draftJson: JSON.stringify(payloadDoc),
          })
          const rec = detailToRecord(updated)
          setProjects((prev) => prev.map((p) => (p.id === rec.id ? rec : p)))
        } catch (err) {
          toast.error(err instanceof Error ? err.message : '重命名项目失败')
          return
        }
      }
      toast.success(`已重命名为「${trimmed}」`)
    },
    [currentProjectId, doc, isDemoMode, projects],
  )

  const deleteProject = useCallback(
    async (projectId: string) => {
      const target = projects.find((p) => p.id === projectId)
      if (!target) return
      if (!isDemoMode && target.numericId) {
        try {
          await deleteObsSceneProject(target.numericId)
        } catch (err) {
          toast.error(err instanceof Error ? err.message : '删除项目失败')
          return
        }
      }
      const remaining = projects.filter((p) => p.id !== projectId)
      if (remaining.length > 0) {
        setProjects(remaining)
        if (currentProjectId === projectId) {
          const next = remaining[0]!
          setCurrentProjectId(next.id)
          if (!isDemoMode && next.numericId) {
            try {
              const detail = await getObsSceneProject(next.numericId)
              const rec = detailToRecord(detail)
              setProjects((prev) => prev.map((p) => (p.id === rec.id ? rec : p)))
              applyLoadedDocument(rec.draftDocument ?? createDemoSceneDocument())
            } catch {
              applyLoadedDocument(next.draftDocument ?? createDemoSceneDocument())
            }
          } else {
            applyLoadedDocument(next.draftDocument ?? createDemoSceneDocument())
          }
        }
        toast.success(`已删除场景项目「${target.name}」`)
      } else {
        const fresh = createDemoProject()
        setProjects([fresh])
        setCurrentProjectId(fresh.id)
        applyLoadedDocument(fresh.draftDocument ?? createDemoSceneDocument())
        toast.success(`已删除场景项目「${target.name}」`)
      }
    },
    [applyLoadedDocument, currentProjectId, isDemoMode, projects],
  )

  const saveDraft = useCallback(
    async (silent = false) => {
      if (!currentProject) return
      setIsSaving(true)
      try {
        const serialized = JSON.stringify(doc)
        if (!isDemoMode && currentProject.numericId) {
          const updated = await saveObsSceneDraft(currentProject.numericId, {
            name: currentProject.name,
            draftJson: serialized,
          })
          const rec = detailToRecord(updated)
          setProjects((prev) => prev.map((p) => (p.id === rec.id ? rec : p)))
        } else {
          const now = new Date().toISOString()
          setProjects((prev) =>
            prev.map((p) =>
              p.id === currentProject.id ? { ...p, draftDocument: doc, updatedAt: now } : p,
            ),
          )
        }
        setIsDirty(false)
        if (!silent) toast.success('场景草稿已保存')
      } catch (error) {
        if (!silent) toast.error(error instanceof Error ? error.message : '保存草稿失败')
      } finally {
        setIsSaving(false)
      }
    },
    [currentProject, doc, isDemoMode],
  )

  const publishProject = useCallback(
    async (silent = false) => {
      if (!currentProject) return
      setIsPublishing(true)
      try {
        const serialized = JSON.stringify(doc)
        if (!isDemoMode && currentProject.numericId) {
          const updated = await publishObsSceneProject(currentProject.numericId, {
            name: currentProject.name,
            draftJson: serialized,
          })
          const rec = detailToRecord(updated)
          setProjects((prev) => prev.map((p) => (p.id === rec.id ? rec : p)))
        } else {
          const now = new Date().toISOString()
          setProjects((prev) =>
            prev.map((p) =>
              p.id === currentProject.id
                ? {
                    ...p,
                    draftDocument: doc,
                    publishedDocument: doc,
                    publishedJson: serialized,
                    hasPublished: true,
                    publishedVersion: p.publishedVersion + 1,
                    updatedAt: now,
                    publishedAt: now,
                  }
                : p,
            ),
          )
        }
        setIsDirty(false)
        if (!silent) toast.success('场景已发布上线，OBS 浏览器源将自动刷新')
      } catch (error) {
        if (!silent) toast.error(error instanceof Error ? error.message : '发布失败')
      } finally {
        setIsPublishing(false)
      }
    },
    [currentProject, doc, isDemoMode],
  )

  const revertDraft = useCallback(() => {
    if (!currentProject) return
    const targetDoc =
      parseDocJson(currentProject.publishedJson) ?? currentProject.draftDocument ?? null
    if (!targetDoc) {
      toast.warning('暂无可回退的已发布版本')
      return
    }
    applyLoadedDocument(structuredClone(targetDoc))
    toast.success('已还原至上次发布版本')
  }, [applyLoadedDocument, currentProject])

  const rotateShareKey = useCallback(async () => {
    if (!currentProject) return
    try {
      let nextKey = generateSceneId('key').replace('_', '-')
      if (!isDemoMode && currentProject.numericId) {
        const res = await rotateObsSceneShareKey(currentProject.numericId)
        if (res.shareKey) nextKey = res.shareKey
      }
      setProjects((prev) =>
        prev.map((p) => (p.id === currentProject.id ? { ...p, shareKey: nextKey } : p)),
      )
      toast.success('已重置场景密钥，请更新 OBS 浏览器源链接')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '重置密钥失败')
    }
  }, [currentProject, isDemoMode])

  // 3 秒防抖自动保存草稿
  useEffect(() => {
    if (!isDirty || isLoading) return
    const timer = window.setTimeout(() => {
      void saveDraft(true)
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [isDirty, isLoading, saveDraft])

  useEffect(() => {
    if (!isDirty || !autoLivePublish || isLoading) return
    const timer = window.setTimeout(() => {
      void publishProject(true)
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [autoLivePublish, isDirty, isLoading, publishProject])

  const switchScene = useCallback(
    (sceneId: string) => {
      if (!doc.scenes[sceneId] || doc.activeSceneId === sceneId) return
      commitDoc((draft) => {
        draft.activeSceneId = sceneId
      }, '切换子场景')
      setSelectedLayerIds([])
      setEditingGroupId(null)
      setEditingScope('scene')
      if (!isDemoMode && currentProject?.numericId && currentProject.hasPublished) {
        void switchObsActiveScene(currentProject.numericId, { sceneId }).catch(() => {})
      }
    },
    [commitDoc, currentProject, doc.activeSceneId, doc.scenes, isDemoMode],
  )

  const addScene = useCallback(() => {
    const id = generateSceneId('scene')
    const count = doc.sceneOrder.length + 1
    commitDoc((draft) => {
      draft.scenes[id] = {
        id,
        name: `子场景 ${count}`,
        layerIds: [],
        transition: 'fade',
      }
      draft.sceneOrder.push(id)
      draft.activeSceneId = id
    }, '新增子场景')
    setSelectedLayerIds([])
    setEditingGroupId(null)
    setEditingScope('scene')
  }, [commitDoc, doc.sceneOrder.length])

  const duplicateScene = useCallback(
    (sceneId: string) => {
      const source = doc.scenes[sceneId]
      if (!source) return
      const newSceneId = generateSceneId('scene')
      commitDoc((draft) => {
        const newLayerIds: string[] = []
        for (const lid of source.layerIds) {
          const clonedRoot = cloneLayerSubtree(draft, lid)
          if (clonedRoot) newLayerIds.push(clonedRoot)
        }
        draft.scenes[newSceneId] = {
          id: newSceneId,
          name: `${source.name} 副本`,
          layerIds: newLayerIds,
          transition: source.transition,
          obsSceneBinding: source.obsSceneBinding,
          obsFilters: source.obsFilters ? structuredClone(source.obsFilters) : undefined,
        }
        draft.sceneOrder.push(newSceneId)
        draft.activeSceneId = newSceneId
      }, '复制子场景')
      setSelectedLayerIds([])
      setEditingGroupId(null)
    },
    [commitDoc, doc.scenes],
  )

  const deleteScene = useCallback(
    (sceneId: string) => {
      if (doc.sceneOrder.length <= 1) {
        toast.warning('至少保留一个子场景')
        return
      }
      commitDoc((draft) => {
        const target = draft.scenes[sceneId]
        if (target) {
          for (const lid of target.layerIds) {
            for (const subId of collectSubtreeLayerIds(draft, lid)) {
              delete draft.layers[subId]
            }
          }
          delete draft.scenes[sceneId]
        }
        draft.sceneOrder = draft.sceneOrder.filter((id) => id !== sceneId)
        if (draft.activeSceneId === sceneId) {
          draft.activeSceneId = draft.sceneOrder[0] ?? ''
        }
      }, '删除子场景')
      setSelectedLayerIds([])
      setEditingGroupId(null)
    },
    [commitDoc, doc.sceneOrder.length],
  )

  const updateActiveSceneMeta = useCallback(
    (patch: {
      name?: string
      transition?: ObsSceneTransition
      obsSceneBinding?: string
      obsFilters?: Record<string, unknown>
    }) => {
      commitDoc((draft) => {
        const scene = draft.scenes[draft.activeSceneId]
        if (!scene) return
        if (patch.name !== undefined) scene.name = patch.name
        if (patch.transition !== undefined) scene.transition = patch.transition
        if (patch.obsSceneBinding !== undefined) {
          scene.obsSceneBinding = patch.obsSceneBinding.trim() || undefined
        }
        if (patch.obsFilters !== undefined) scene.obsFilters = patch.obsFilters
      }, '更新子场景设置')
    },
    [commitDoc],
  )

  const addLayer = useCallback(
    (
      type: ObsSceneLayerType,
      scope: 'scene' | 'global' = 'scene',
      options?: { widgetComponentId?: string; moduleId?: ObsModuleId },
    ) => {
      const seq = Object.keys(doc.layers).length + 1
      const layer = createDefaultLayer(type, seq, {
        ...options,
        canvas: doc.canvas,
      })
      const resolvedScope = type === 'obs-source' ? 'scene' : scope
      commitDoc((draft) => {
        draft.layers[layer.id] = layer
        if (resolvedScope === 'global') {
          draft.globalLayerIds.push(layer.id)
        } else {
          const scene = draft.scenes[draft.activeSceneId]
          if (scene) scene.layerIds.push(layer.id)
        }
      }, `新增图层: ${layer.name}`)
      setSelectedLayerIds([layer.id])
      setEditingGroupId(null)
      setEditingScope(resolvedScope)
    },
    [commitDoc, doc.canvas, doc.layers],
  )

  const updateLayer = useCallback(
    (layerId: string, updater: (layer: ObsSceneLayer) => void, label = '更新图层属性') => {
      commitDoc((draft) => {
        const layer = draft.layers[layerId]
        if (!layer) return
        updater(layer)
      }, label)
    },
    [commitDoc],
  )

  const duplicateLayer = useCallback(
    (layerId: string) => {
      if (!doc.layers[layerId]) return
      let createdId: string | null = null
      commitDoc((draft) => {
        const parent = findParentContainer(draft, layerId)
        if (!parent) return
        const newId = cloneLayerSubtree(draft, layerId, { dx: 24, dy: 24, renameRoot: true })
        if (!newId) return
        parent.list.splice(parent.index + 1, 0, newId)
        createdId = newId
      }, '复制图层')
      if (createdId) {
        setSelectedLayerIds([createdId])
      }
    },
    [commitDoc, doc.layers],
  )

  const deleteLayers = useCallback(
    (layerIds: readonly string[]) => {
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
      setSelectedLayerIds((prev) => prev.filter((id) => !toDelete.has(id)))
      setEditingGroupId((prev) => (prev && toDelete.has(prev) ? null : prev))
    },
    [commitDoc, doc],
  )

  const reorderLayerList = useCallback(
    (scope: 'scene' | 'global', nextOrderedIds: string[]) => {
      commitDoc((draft) => {
        if (scope === 'global') {
          draft.globalLayerIds = nextOrderedIds
        } else {
          const scene = draft.scenes[draft.activeSceneId]
          if (scene) scene.layerIds = nextOrderedIds
        }
      }, '调整图层顺序')
    },
    [commitDoc],
  )

  const reorderGroupChildren = useCallback(
    (groupId: string, nextOrderedIds: string[]) => {
      commitDoc((draft) => {
        const grp = draft.layers[groupId]
        if (grp && grp.type === 'group') {
          grp.group.childIds = nextOrderedIds
        }
      }, '调整组内图层顺序')
    },
    [commitDoc],
  )

  const moveLayerToContainerAction = useCallback(
    (
      layerId: string,
      target: { containerType: 'scene' | 'global' | 'group'; groupId?: string; index: number },
    ) => {
      const layer = doc.layers[layerId]
      if (!layer) return
      if (layer.type === 'obs-source' && target.containerType !== 'scene') {
        toast.warning('本地 OBS 源图层仅支持置于子场景顶层')
        return
      }
      commitDoc((draft) => {
        const ok = moveLayerToContainerWithTransform(draft, draft.activeSceneId, layerId, target)
        if (ok && target.containerType === 'group' && target.groupId) {
          const grp = draft.layers[target.groupId]
          if (grp?.type === 'group') grp.group.collapsed = false
        }
      }, '移动图层容器')
      setSelectedLayerIds([layerId])
      setEditingScope(target.containerType === 'global' ? 'global' : 'scene')
      if (target.containerType === 'group' && target.groupId) {
        setEditingGroupId(target.groupId)
      } else {
        setEditingGroupId(null)
      }
    },
    [commitDoc, doc.layers],
  )

  const moveLayerScope = useCallback(
    (layerId: string, toScope: 'scene' | 'global') => {
      const layer = doc.layers[layerId]
      if (!layer) return
      if (layer.type === 'obs-source' && toScope === 'global') {
        toast.warning('本地 OBS 源图层仅支持置于子场景顶层')
        return
      }
      commitDoc((draft) => {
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
      }, '切换图层作用域')
      setEditingScope(toScope)
      setEditingGroupId(null)
    },
    [commitDoc, doc.layers],
  )

  const addEmptyGroup = useCallback(
    (scope: 'scene' | 'global' = editingScope) => {
      addLayer('group', scope)
    },
    [addLayer, editingScope],
  )

  const groupSelectedLayers = useCallback(
    (customName?: string) => {
      let createdGroupId: string | null = null
      commitDoc((draft) => {
        const grp = groupLayersInDoc(draft, selectedLayerIds, customName)
        if (grp) createdGroupId = grp.id
      }, '合并图层分组')
      if (!createdGroupId) {
        toast.warning('请选择同一层级内的至少 2 个非 OBS 原生源图层进行编组')
        return
      }
      setSelectedLayerIds([createdGroupId])
      toast.success('已合并为图层分组')
    },
    [commitDoc, selectedLayerIds],
  )

  const ungroupLayer = useCallback(
    (groupId: string) => {
      const target = doc.layers[groupId]
      if (!target || target.type !== 'group') return
      const parentBefore = findLayerParentGroupId(doc, groupId)
      let restoredIds: string[] = []
      commitDoc((draft) => {
        restoredIds = ungroupLayerInDoc(draft, groupId)
      }, '解散分组')
      if (editingGroupId === groupId) {
        setEditingGroupId(parentBefore)
      }
      setSelectedLayerIds(restoredIds)
      toast.success('已解散分组')
    },
    [commitDoc, doc, editingGroupId],
  )

  const enterGroupEdit = useCallback(
    (groupId: string, selectChildId?: string) => {
      const grp = doc.layers[groupId]
      if (!grp || grp.type !== 'group') return
      setEditingGroupId(groupId)
      if (grp.group.collapsed) {
        commitDoc((draft) => {
          const g = draft.layers[groupId]
          if (g?.type === 'group') g.group.collapsed = false
        }, '展开分组')
      }
      if (selectChildId && doc.layers[selectChildId]) {
        setSelectedLayerIds([selectChildId])
      } else if (grp.group.childIds.length > 0) {
        setSelectedLayerIds([grp.group.childIds[grp.group.childIds.length - 1]!])
      } else {
        setSelectedLayerIds([])
      }
    },
    [commitDoc, doc.layers],
  )

  const exitGroupEdit = useCallback(() => {
    if (!editingGroupId) return
    const current = editingGroupId
    const parentGroupId = findLayerParentGroupId(doc, current)
    setEditingGroupId(parentGroupId)
    if (doc.layers[current]) {
      setSelectedLayerIds([current])
    }
  }, [doc, editingGroupId])

  const moveLayerOutOfGroup = useCallback(
    (layerId: string) => {
      commitDoc((draft) => {
        moveLayerOutOfGroupInDoc(draft, layerId)
      }, '移出分组')
      const nextParent = findLayerParentGroupId(doc, layerId)
      setEditingGroupId(nextParent ? findLayerParentGroupId(doc, nextParent) : null)
      setSelectedLayerIds([layerId])
    },
    [commitDoc, doc],
  )

  const moveLayersIntoGroup = useCallback(
    (layerIds: string[], targetGroupId: string) => {
      const grp = doc.layers[targetGroupId]
      if (!grp || grp.type !== 'group') return
      commitDoc((draft) => {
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
      }, '移入分组')
      setEditingGroupId(targetGroupId)
      setSelectedLayerIds(layerIds.filter((id) => Boolean(doc.layers[id])))
      toast.success(`已移入「${grp.name}」`)
    },
    [commitDoc, doc.layers],
  )

  const fitGroupBounds = useCallback(
    (groupId: string) => {
      commitDoc((draft) => {
        fitGroupBoundsToChildrenInDoc(draft, groupId)
      }, '自适应组边界')
    },
    [commitDoc],
  )

  const moveLayerZOrder = useCallback(
    (layerId: string, action: 'top' | 'up' | 'down' | 'bottom') => {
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
    },
    [commitDoc],
  )

  const alignSelectedLayers = useCallback(
    (mode: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom') => {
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
    },
    [commitDoc, doc, selectedLayerIds],
  )

  const nudgeSelectedLayers = useCallback(
    (dx: number, dy: number) => {
      if (selectedLayerIds.length === 0) return
      commitDoc((draft) => {
        for (const id of selectedLayerIds) {
          const layer = draft.layers[id]
          if (!layer || isLayerEffectivelyLocked(draft, id)) continue
          layer.x = Math.round(layer.x + dx)
          layer.y = Math.round(layer.y + dy)
        }
      }, '微调图层坐标')
    },
    [commitDoc, selectedLayerIds],
  )

  const updateCanvas = useCallback(
    (patch: { width?: number; height?: number; background?: string }) => {
      commitDoc((draft) => {
        if (patch.width !== undefined) draft.canvas.width = Math.max(320, Math.round(patch.width))
        if (patch.height !== undefined)
          draft.canvas.height = Math.max(240, Math.round(patch.height))
        if (patch.background !== undefined) draft.canvas.background = patch.background || undefined
      }, '更新画布设置')
    },
    [commitDoc],
  )

  const setWidgetConfigMode = useCallback(
    async (layerId: string, mode: WidgetConfigMode, sharedChannel = 'default') => {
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
          const ownerId = currentProject?.ownerUserId ?? account?.id
          const targetSnap = await getObsWidgetSyncState(componentId, isolatedChannel, ownerId)
          if (!targetSnap?.data) {
            const sourceSnap = await getObsWidgetSyncState(componentId, prevChannel, ownerId)
            if (sourceSnap?.data) {
              await updateObsWidgetSyncState(
                componentId,
                isolatedChannel,
                sourceSnap.data,
                '',
              ).catch(() => {})
            }
          }
        }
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
    },
    [account?.id, currentProject?.ownerUserId, doc.layers, isDemoMode, updateLayer],
  )

  const importDocumentJson = useCallback(
    (rawJson: string) => {
      const parsed: unknown = JSON.parse(rawJson)
      const normalized = normalizeSceneDocument(parsed)
      if (!normalized) throw new Error('场景 JSON 格式无效')
      commitDoc((draft) => {
        draft.canvas = normalized.canvas
        draft.activeSceneId = normalized.activeSceneId
        draft.globalLayerIds = normalized.globalLayerIds
        draft.sceneOrder = normalized.sceneOrder
        draft.scenes = normalized.scenes
        draft.layers = normalized.layers
      }, '导入场景 JSON')
      setSelectedLayerIds([])
      setEditingGroupId(null)
    },
    [commitDoc],
  )

  const exportDocumentJson = useCallback(() => JSON.stringify(doc, null, 2), [doc])

  // 全局快捷键：Undo/Redo/Save/Duplicate/Group/Ungroup/Delete/Nudge/Escape
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()

      if (mod && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
        return
      }
      if (mod && key === 'y') {
        event.preventDefault()
        redo()
        return
      }
      if (mod && key === 's') {
        event.preventDefault()
        void saveDraft(false)
        return
      }
      if (mod && key === 'd' && selectedLayerIds.length === 1) {
        event.preventDefault()
        duplicateLayer(selectedLayerIds[0]!)
        return
      }
      if (mod && key === 'g') {
        event.preventDefault()
        if (event.shiftKey) {
          if (selectedLayer?.type === 'group') {
            ungroupLayer(selectedLayer.id)
          }
        } else if (canGroupSelected) {
          groupSelectedLayers()
        }
        return
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedLayerIds.length > 0) {
        event.preventDefault()
        deleteLayers(selectedLayerIds)
        return
      }
      if (event.key === 'Escape') {
        if (editingGroupId) {
          event.preventDefault()
          exitGroupEdit()
          return
        }
        if (selectedLayerIds.length > 0) {
          setSelectedLayerIds([])
        }
        return
      }
      if (
        selectedLayerIds.length > 0 &&
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)
      ) {
        event.preventDefault()
        const step = event.shiftKey ? 10 : 1
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
        nudgeSelectedLayers(dx, dy)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    canGroupSelected,
    deleteLayers,
    duplicateLayer,
    editingGroupId,
    exitGroupEdit,
    groupSelectedLayers,
    nudgeSelectedLayers,
    redo,
    saveDraft,
    selectedLayer,
    selectedLayerIds,
    undo,
    ungroupLayer,
  ])

  const selectLayerFromTree = useCallback(
    (layerId: string, additive = false) => {
      const parentGroupId = findLayerParentGroupId(doc, layerId)
      if (additive) {
        setSelectedLayerIds((prev) =>
          prev.includes(layerId) ? prev.filter((id) => id !== layerId) : [...prev, layerId],
        )
      } else {
        setSelectedLayerIds([layerId])
      }
      setEditingGroupId(parentGroupId)
      setEditingScope(isLayerInGlobalScope(doc, layerId) ? 'global' : 'scene')
    },
    [doc],
  )

  return {
    projects,
    currentProject,
    doc,
    activeScene,
    selectedLayerIds,
    setSelectedLayerIds,
    selectedLayer,
    canGroupSelected,
    selectedParentGroup,
    editingGroupId,
    setEditingGroupId,
    editingScope,
    setEditingScope,
    interactionMode,
    setInteractionMode,
    isLoading,
    isSaving,
    isPublishing,
    isDirty,
    hasUnpublishedChanges,
    autoLivePublish,
    setAutoLivePublish,
    canUndo: historyState.canUndo,
    canRedo: historyState.canRedo,
    zoom,
    setZoom,
    panX,
    setPanX,
    panY,
    setPanY,
    showGrid,
    setShowGrid,
    snapEnabled,
    setSnapEnabled,
    lockAspect,
    setLockAspect,
    undo,
    redo,
    selectProject,
    createProject,
    renameProject,
    deleteProject,
    saveDraft,
    publishProject,
    revertDraft,
    rotateShareKey,
    switchScene,
    addScene,
    duplicateScene,
    deleteScene,
    updateActiveSceneMeta,
    addLayer,
    updateLayer,
    duplicateLayer,
    deleteLayers,
    reorderLayerList,
    reorderGroupChildren,
    moveLayerToContainer: moveLayerToContainerAction,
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
    updateCanvas,
    commitDoc,
    setWidgetConfigMode,
    importDocumentJson,
    exportDocumentJson,
    selectLayerFromTree,
  }
}
