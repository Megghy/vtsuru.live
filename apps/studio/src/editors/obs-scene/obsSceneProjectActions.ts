import { toast } from '@vtsuru/ui'

import { createDemoSceneDocument, generateSceneId } from './layerFactories'
import {
  createObsSceneProject,
  deleteObsSceneProject,
  getObsSceneProject,
  listObsSceneProjects,
  publishObsSceneProject,
  rotateObsSceneShareKey,
  saveObsSceneDraft,
} from './obsSceneApi'
import {
  createDemoProject,
  detailToRecord,
  parseDocJson,
  summaryToRecord,
  type ObsSceneProjectRecord,
} from './obsSceneProjectModel'
import { selectCurrentProject, type ObsSceneStore } from './obsSceneStore'

export function createSceneProjectActions(
  { getState: get, setState: set }: ObsSceneStore,
  isDemoMode: boolean,
  accountId?: number,
) {
  let selectionRequest = 0
  let projectWrites = Promise.resolve()

  function updateProject(record: ObsSceneProjectRecord) {
    set((state) => ({ projects: state.projects.map((p) => (p.id === record.id ? record : p)) }))
  }

  function activate(record: ObsSceneProjectRecord, projects = get().projects) {
    const next = projects.map((p) => (p.id === record.id ? record : p))
    get().loadProject(record.id, record.draftDocument ?? createDemoSceneDocument(), next)
  }

  async function loadProjects(signal: AbortSignal) {
    if (isDemoMode) return
    try {
      const summaries = await listObsSceneProjects()
      if (signal.aborted) return
      const projects = summaries.map(summaryToRecord)
      const first = projects[0]
      const detail = first?.numericId
        ? await getObsSceneProject(first.numericId)
        : await createObsSceneProject({
            name: '我的直播场景',
            draftJson: JSON.stringify(createDemoSceneDocument()),
          })
      if (signal.aborted) return
      const record = detailToRecord(detail)
      activate(record, first ? projects : [record])
    } catch {
      if (!signal.aborted) toast.info('未连接到远端场景列表，已切换为本地演示场景')
    } finally {
      if (!signal.aborted) set({ isLoading: false })
    }
  }

  async function selectProject(projectId: string) {
    const target = get().projects.find((p) => p.id === projectId)
    if (!target) return
    const request = ++selectionRequest
    let record = target
    if (!isDemoMode && target.numericId) {
      try {
        record = detailToRecord(await getObsSceneProject(target.numericId))
      } catch (error) {
        if (request !== selectionRequest) return
        toast.error(error instanceof Error ? error.message : '加载项目详情失败')
      }
    }
    if (request !== selectionRequest || !get().projects.some((p) => p.id === projectId)) return
    activate(record)
  }

  async function createProject(name: string) {
    const trimmed = name.trim() || '新建直播场景'
    const freshDoc = createDemoSceneDocument()
    try {
      const record: ObsSceneProjectRecord = isDemoMode
        ? {
            id: generateSceneId('proj'),
            numericId: null,
            ownerUserId: accountId ?? 10001,
            name: trimmed,
            shareKey: generateSceneId('key').replace('_', '-'),
            publishedVersion: 0,
            hasPublished: false,
            updatedAt: new Date().toISOString(),
            draftDocument: freshDoc,
            publishedJson: null,
          }
        : detailToRecord(
            await createObsSceneProject({ name: trimmed, draftJson: JSON.stringify(freshDoc) }),
          )
      ++selectionRequest
      activate(record, [record, ...get().projects])
      toast.success(
        isDemoMode ? `已创建本地场景项目「${trimmed}」` : `已创建场景项目「${record.name}」`,
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '创建项目失败')
    }
  }

  async function renameProject(projectId: string, nextName: string) {
    const trimmed = nextName.trim()
    const state = get()
    const target = state.projects.find((p) => p.id === projectId)
    if (!trimmed || !target) return
    updateProject({ ...target, name: trimmed })
    if (!isDemoMode && target.numericId) {
      try {
        const record =
          projectId === state.currentProjectId || target.draftDocument
            ? target
            : detailToRecord(await getObsSceneProject(target.numericId))
        const doc = projectId === state.currentProjectId ? state.doc : record.draftDocument
        const updated = await saveObsSceneDraft(target.numericId, {
          name: trimmed,
          draftJson: JSON.stringify(doc),
        })
        updateProject(detailToRecord(updated))
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '重命名项目失败')
        return
      }
    }
    toast.success(`已重命名为「${trimmed}」`)
  }

  async function deleteProject(projectId: string) {
    const target = get().projects.find((p) => p.id === projectId)
    if (!target) return
    try {
      if (!isDemoMode && target.numericId) await deleteObsSceneProject(target.numericId)
      const { currentProjectId, projects } = get()
      const remaining = projects.filter((p) => p.id !== projectId)
      if (currentProjectId !== projectId) {
        set({ projects: remaining })
      } else {
        await activateAfterDelete(projectId, remaining[0])
      }
      toast.success(`已删除场景项目「${target.name}」`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '删除项目失败')
    }
  }

  async function activateAfterDelete(deletedId: string, next: ObsSceneProjectRecord | undefined) {
    let record = next
    if (!isDemoMode && next?.numericId) {
      try {
        record = detailToRecord(await getObsSceneProject(next.numericId))
      } catch {
        // A failed detail request can still use this project's last loaded draft.
      }
    }
    const { projects, currentProjectId } = get()
    const remaining = projects.filter((p) => p.id !== deletedId)
    if (currentProjectId !== deletedId) {
      set({ projects: remaining })
    } else if (remaining.length === 0) {
      const { project } = createDemoProject(accountId)
      activate(project, [project])
    } else {
      const fallback = remaining[0]!
      activate(record && remaining.some((p) => p.id === record.id) ? record : fallback, remaining)
    }
  }

  function persistProject(publish: boolean, silent = false) {
    const { projectRevision } = get()
    const write = projectWrites.then(() => {
      const state = get()
      const project = selectCurrentProject(state)
      if (!project || state.projectRevision !== projectRevision || (silent && !state.isDirty))
        return
      return runWrite(state, project, publish, silent)
    })
    projectWrites = write
    return write
  }

  async function runWrite(
    state: ReturnType<ObsSceneStore['getState']>,
    project: ObsSceneProjectRecord,
    publish: boolean,
    silent: boolean,
  ) {
    const busy = publish ? 'isPublishing' : 'isSaving'
    set({ [busy]: true })
    try {
      const record = await writeProject(project, state.doc, publish)
      set((current) => ({
        projects: current.projects.map((p) => (p.id === record.id ? record : p)),
        isDirty:
          current.projectRevision === state.projectRevision && current.doc === state.doc
            ? false
            : current.isDirty,
      }))
      if (!silent) {
        toast.success(publish ? '场景已发布上线，OBS 浏览器源将自动刷新' : '场景草稿已保存')
      }
    } catch (error) {
      if (!silent)
        toast.error(error instanceof Error ? error.message : publish ? '发布失败' : '保存草稿失败')
    } finally {
      set({ [busy]: false })
    }
  }

  async function writeProject(
    project: ObsSceneProjectRecord,
    doc: ObsSceneStoreStateDoc,
    publish: boolean,
  ) {
    const draftJson = JSON.stringify(doc)
    if (!isDemoMode && project.numericId) {
      const write = publish ? publishObsSceneProject : saveObsSceneDraft
      return detailToRecord(await write(project.numericId, { name: project.name, draftJson }))
    }
    const updatedAt = new Date().toISOString()
    return {
      ...project,
      draftDocument: doc,
      updatedAt,
      ...(publish && {
        publishedJson: draftJson,
        hasPublished: true,
        publishedVersion: project.publishedVersion + 1,
        publishedAt: updatedAt,
      }),
    }
  }

  function revertDraft() {
    const project = selectCurrentProject(get())
    if (!project) return
    const doc = parseDocJson(project.publishedJson) ?? project.draftDocument
    if (!doc) {
      toast.warning('暂无可回退的已发布版本')
      return
    }
    get().loadProject(project.id, structuredClone(doc))
    toast.success('已还原至上次发布版本')
  }

  async function rotateShareKey() {
    const project = selectCurrentProject(get())
    if (!project) return
    try {
      let shareKey = generateSceneId('key').replace('_', '-')
      if (!isDemoMode && project.numericId) {
        const response = await rotateObsSceneShareKey(project.numericId)
        if (response.shareKey) shareKey = response.shareKey
      }
      set(({ projects }) => ({
        projects: projects.map((p) => (p.id === project.id ? { ...p, shareKey } : p)),
      }))
      toast.success('已重置场景密钥，请更新 OBS 浏览器源链接')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '重置密钥失败')
    }
  }

  return {
    loadProjects,
    selectProject,
    createProject,
    renameProject,
    deleteProject,
    saveDraft: (silent?: boolean) => persistProject(false, silent),
    publishProject: (silent?: boolean) => persistProject(true, silent),
    revertDraft,
    rotateShareKey,
  }
}

type ObsSceneStoreStateDoc = ReturnType<ObsSceneStore['getState']>['doc']
