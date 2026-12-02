import { PatchHistoryStack } from '@vtsuru/scene-core'
import {
  normalizeSceneDocument,
  type ObsSceneDocument,
  type ObsSceneLayer,
  type ObsSceneLayerType,
  type ObsSceneTransition,
} from '@vtsuru/scene-core/obs-scene'
import { toast } from '@vtsuru/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { studioGet, studioPost } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { createDefaultLayer, createDemoSceneDocument, generateSceneId } from './layerFactories'

export interface ObsSceneProjectRecord {
  id: string
  name: string
  shareKey: string
  updatedAt: string
  publishedAt?: string | null
  draftDocument?: ObsSceneDocument | null
  publishedDocument?: ObsSceneDocument | null
}

function createDemoProject(): ObsSceneProjectRecord {
  const doc = createDemoSceneDocument()
  const now = new Date().toISOString()
  return {
    id: 'demo-scene-project',
    name: '默认直播场景包',
    shareKey: 'demo-stage-01',
    updatedAt: now,
    publishedAt: now,
    draftDocument: doc,
    publishedDocument: doc,
  }
}

function parseProjectList(raw: unknown): ObsSceneProjectRecord[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown[] }).items)
      ? (raw as { items: unknown[] }).items
      : []

  const result: ObsSceneProjectRecord[] = []
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const id = typeof rec.id === 'string' || typeof rec.id === 'number' ? String(rec.id) : ''
    if (!id) continue
    const draftRaw = rec.draftDocument ?? rec.draft ?? rec.document
    const publishedRaw = rec.publishedDocument ?? rec.published
    const parsedDraft =
      typeof draftRaw === 'string'
        ? (() => {
            try {
              return normalizeSceneDocument(JSON.parse(draftRaw))
            } catch {
              return null
            }
          })()
        : normalizeSceneDocument(draftRaw)
    const parsedPublished =
      typeof publishedRaw === 'string'
        ? (() => {
            try {
              return normalizeSceneDocument(JSON.parse(publishedRaw))
            } catch {
              return null
            }
          })()
        : normalizeSceneDocument(publishedRaw)

    result.push({
      id,
      name: typeof rec.name === 'string' && rec.name.trim() ? rec.name : '未命名场景项目',
      shareKey:
        typeof rec.shareKey === 'string' && rec.shareKey.trim()
          ? rec.shareKey
          : `scene-${id.slice(0, 8)}`,
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date().toISOString(),
      publishedAt: typeof rec.publishedAt === 'string' ? rec.publishedAt : null,
      draftDocument: parsedDraft ?? parsedPublished ?? createDemoSceneDocument(),
      publishedDocument: parsedPublished,
    })
  }
  return result
}

export function useObsSceneEditor() {
  const { isDemoMode } = useAccount()
  const historyRef = useRef(new PatchHistoryStack<ObsSceneDocument>(120))

  const [projects, setProjects] = useState<ObsSceneProjectRecord[]>(() => [createDemoProject()])
  const [currentProjectId, setCurrentProjectId] = useState<string>('demo-scene-project')
  const [doc, setDoc] = useState<ObsSceneDocument>(() => createDemoSceneDocument())
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>(['layer_game_src'])
  const [isLoading, setIsLoading] = useState<boolean>(!isDemoMode)
  const [isSaving, setIsSaving] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false })

  const [zoom, setZoom] = useState(0.55)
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

  useEffect(() => {
    if (isDemoMode) return
    let cancelled = false
    const loadProjects = async () => {
      try {
        const raw = await studioGet<unknown>('/api/obs-scene/list')
        if (cancelled) return
        const parsed = parseProjectList(raw)
        if (parsed.length > 0) {
          const first = parsed[0]!
          setProjects(parsed)
          setCurrentProjectId(first.id)
          const initialDoc = first.draftDocument ?? createDemoSceneDocument()
          historyRef.current.clear()
          setDoc(initialDoc)
          const firstLayer =
            initialDoc.scenes[initialDoc.activeSceneId]?.layerIds[0] ?? initialDoc.globalLayerIds[0]
          setSelectedLayerIds(firstLayer ? [firstLayer] : [])
          setIsDirty(false)
          syncHistoryFlags()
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
  }, [isDemoMode, syncHistoryFlags])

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

  // 键盘 Undo / Redo 快捷键
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) {
          redo()
        } else {
          undo()
        }
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undo, redo])

  const selectProject = useCallback(
    (projectId: string) => {
      const target = projects.find((p) => p.id === projectId)
      if (!target) return
      setCurrentProjectId(target.id)
      const nextDoc = target.draftDocument ?? createDemoSceneDocument()
      historyRef.current.clear()
      setDoc(nextDoc)
      const firstLayer =
        nextDoc.scenes[nextDoc.activeSceneId]?.layerIds[0] ?? nextDoc.globalLayerIds[0]
      setSelectedLayerIds(firstLayer ? [firstLayer] : [])
      setIsDirty(false)
      setHistoryState({ canUndo: false, canRedo: false })
    },
    [projects],
  )

  const createProject = useCallback(
    async (name: string) => {
      const trimmed = name.trim() || '新建直播场景'
      const freshDoc = createDemoSceneDocument()
      if (isDemoMode) {
        const record: ObsSceneProjectRecord = {
          id: generateSceneId('proj'),
          name: trimmed,
          shareKey: generateSceneId('key').replace('_', '-'),
          updatedAt: new Date().toISOString(),
          draftDocument: freshDoc,
        }
        setProjects((prev) => [record, ...prev])
        setCurrentProjectId(record.id)
        historyRef.current.clear()
        setDoc(freshDoc)
        setSelectedLayerIds([])
        setIsDirty(false)
        setHistoryState({ canUndo: false, canRedo: false })
        toast.success(`已创建本地场景项目「${trimmed}」`)
        return
      }
      try {
        const res = await studioPost<Partial<ObsSceneProjectRecord>>('/api/obs-scene/create', {
          name: trimmed,
          document: freshDoc,
        })
        const created: ObsSceneProjectRecord = {
          id: String(res.id ?? generateSceneId('proj')),
          name: res.name ?? trimmed,
          shareKey: res.shareKey ?? generateSceneId('key').replace('_', '-'),
          updatedAt: res.updatedAt ?? new Date().toISOString(),
          draftDocument: normalizeSceneDocument(res.draftDocument) ?? freshDoc,
        }
        setProjects((prev) => [created, ...prev])
        setCurrentProjectId(created.id)
        historyRef.current.clear()
        setDoc(created.draftDocument ?? freshDoc)
        setSelectedLayerIds([])
        setIsDirty(false)
        setHistoryState({ canUndo: false, canRedo: false })
        toast.success(`已创建场景项目「${created.name}」`)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '创建项目失败')
      }
    },
    [isDemoMode],
  )

  const saveDraft = useCallback(async () => {
    if (!currentProject) return
    setIsSaving(true)
    try {
      if (!isDemoMode && currentProject.id !== 'demo-scene-project') {
        await studioPost(`/api/obs-scene/${encodeURIComponent(currentProject.id)}/draft`, {
          document: doc,
        })
      }
      const now = new Date().toISOString()
      setProjects((prev) =>
        prev.map((p) =>
          p.id === currentProject.id ? { ...p, draftDocument: doc, updatedAt: now } : p,
        ),
      )
      setIsDirty(false)
      toast.success('场景草稿已保存')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '保存草稿失败')
    } finally {
      setIsSaving(false)
    }
  }, [currentProject, doc, isDemoMode])

  const publishProject = useCallback(async () => {
    if (!currentProject) return
    setIsPublishing(true)
    try {
      if (!isDemoMode && currentProject.id !== 'demo-scene-project') {
        await studioPost(`/api/obs-scene/${encodeURIComponent(currentProject.id)}/draft`, {
          document: doc,
        })
        await studioPost(`/api/obs-scene/${encodeURIComponent(currentProject.id)}/publish`)
      }
      const now = new Date().toISOString()
      setProjects((prev) =>
        prev.map((p) =>
          p.id === currentProject.id
            ? { ...p, draftDocument: doc, publishedDocument: doc, updatedAt: now, publishedAt: now }
            : p,
        ),
      )
      setIsDirty(false)
      toast.success('场景已发布上线，OBS 浏览器源将自动刷新')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '发布失败')
    } finally {
      setIsPublishing(false)
    }
  }, [currentProject, doc, isDemoMode])

  const rotateShareKey = useCallback(async () => {
    if (!currentProject) return
    try {
      let nextKey = generateSceneId('key').replace('_', '-')
      if (!isDemoMode && currentProject.id !== 'demo-scene-project') {
        const res = await studioPost<{ shareKey?: string }>(
          `/api/obs-scene/${encodeURIComponent(currentProject.id)}/rotate-key`,
        )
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

  const switchScene = useCallback(
    (sceneId: string) => {
      if (!doc.scenes[sceneId] || doc.activeSceneId === sceneId) return
      commitDoc((draft) => {
        draft.activeSceneId = sceneId
      }, '切换子场景')
      setSelectedLayerIds([])
      if (!isDemoMode && currentProject && currentProject.id !== 'demo-scene-project') {
        void studioPost(`/api/obs-scene/${encodeURIComponent(currentProject.id)}/switch-scene`, {
          sceneId,
        }).catch(() => {})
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
  }, [commitDoc, doc.sceneOrder.length])

  const duplicateScene = useCallback(
    (sceneId: string) => {
      const source = doc.scenes[sceneId]
      if (!source) return
      const newSceneId = generateSceneId('scene')
      commitDoc((draft) => {
        const newLayerIds: string[] = []
        for (const lid of source.layerIds) {
          const orig = draft.layers[lid]
          if (!orig) continue
          const clonedId = generateSceneId('layer')
          const cloned = structuredClone(orig)
          cloned.id = clonedId
          draft.layers[clonedId] = cloned
          newLayerIds.push(clonedId)
        }
        draft.scenes[newSceneId] = {
          id: newSceneId,
          name: `${source.name} 副本`,
          layerIds: newLayerIds,
          transition: source.transition,
          obsSceneBinding: source.obsSceneBinding,
        }
        draft.sceneOrder.push(newSceneId)
        draft.activeSceneId = newSceneId
      }, '复制子场景')
      setSelectedLayerIds([])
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
            delete draft.layers[lid]
          }
          delete draft.scenes[sceneId]
        }
        draft.sceneOrder = draft.sceneOrder.filter((id) => id !== sceneId)
        if (draft.activeSceneId === sceneId) {
          draft.activeSceneId = draft.sceneOrder[0] ?? ''
        }
      }, '删除子场景')
      setSelectedLayerIds([])
    },
    [commitDoc, doc.sceneOrder.length],
  )

  const updateActiveSceneMeta = useCallback(
    (patch: { name?: string; transition?: ObsSceneTransition; obsSceneBinding?: string }) => {
      commitDoc((draft) => {
        const scene = draft.scenes[draft.activeSceneId]
        if (!scene) return
        if (patch.name !== undefined) scene.name = patch.name
        if (patch.transition !== undefined) scene.transition = patch.transition
        if (patch.obsSceneBinding !== undefined) scene.obsSceneBinding = patch.obsSceneBinding
      }, '更新子场景设置')
    },
    [commitDoc],
  )

  const addLayer = useCallback(
    (type: ObsSceneLayerType, scope: 'scene' | 'global' = 'scene') => {
      const seq = Object.keys(doc.layers).length + 1
      const layer = createDefaultLayer(type, seq)
      commitDoc((draft) => {
        draft.layers[layer.id] = layer
        if (scope === 'global') {
          draft.globalLayerIds.push(layer.id)
        } else {
          const scene = draft.scenes[draft.activeSceneId]
          if (scene) {
            scene.layerIds.push(layer.id)
          }
        }
      }, `新增图层: ${layer.name}`)
      setSelectedLayerIds([layer.id])
    },
    [commitDoc, doc.layers],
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
      const orig = doc.layers[layerId]
      if (!orig) return
      const newId = generateSceneId('layer')
      commitDoc((draft) => {
        const src = draft.layers[layerId]
        if (!src) return
        const clone = structuredClone(src)
        clone.id = newId
        clone.name = `${src.name} 副本`
        clone.x = Math.round(src.x + 24)
        clone.y = Math.round(src.y + 24)
        draft.layers[newId] = clone
        const globalIdx = draft.globalLayerIds.indexOf(layerId)
        if (globalIdx >= 0) {
          draft.globalLayerIds.splice(globalIdx + 1, 0, newId)
        } else {
          const scene = draft.scenes[draft.activeSceneId]
          if (scene) {
            const idx = scene.layerIds.indexOf(layerId)
            scene.layerIds.splice(idx >= 0 ? idx + 1 : scene.layerIds.length, 0, newId)
          }
        }
      }, '复制图层')
      setSelectedLayerIds([newId])
    },
    [commitDoc, doc.layers],
  )

  const deleteLayers = useCallback(
    (layerIds: readonly string[]) => {
      if (layerIds.length === 0) return
      const idSet = new Set(layerIds)
      commitDoc((draft) => {
        for (const id of idSet) {
          delete draft.layers[id]
        }
        draft.globalLayerIds = draft.globalLayerIds.filter((id) => !idSet.has(id))
        for (const scene of Object.values(draft.scenes)) {
          scene.layerIds = scene.layerIds.filter((id) => !idSet.has(id))
        }
      }, '删除图层')
      setSelectedLayerIds((prev) => prev.filter((id) => !idSet.has(id)))
    },
    [commitDoc],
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

  const nudgeSelectedLayers = useCallback(
    (dx: number, dy: number) => {
      if (selectedLayerIds.length === 0) return
      commitDoc((draft) => {
        for (const id of selectedLayerIds) {
          const layer = draft.layers[id]
          if (!layer || layer.locked) continue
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
        if (patch.background !== undefined) draft.canvas.background = patch.background
      }, '更新画布设置')
    },
    [commitDoc],
  )

  return {
    projects,
    currentProject,
    doc,
    activeScene,
    selectedLayerIds,
    setSelectedLayerIds,
    isLoading,
    isSaving,
    isPublishing,
    isDirty,
    canUndo: historyState.canUndo,
    canRedo: historyState.canRedo,
    zoom,
    setZoom,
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
    saveDraft,
    publishProject,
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
    nudgeSelectedLayers,
    updateCanvas,
  }
}
