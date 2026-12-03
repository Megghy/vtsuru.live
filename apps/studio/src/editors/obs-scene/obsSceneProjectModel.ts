import type { ResponseSceneProjectDetail, ResponseSceneProjectSummary } from '@vtsuru/api/generated'
import { normalizeSceneDocument, type ObsSceneDocument } from '@vtsuru/scene-core/obs-scene'

import { createDemoSceneDocument } from './layerFactories'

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

export function createDemoProject(ownerUserId = 10001) {
  const doc = createDemoSceneDocument()
  const now = new Date().toISOString()
  const project: ObsSceneProjectRecord = {
    id: 'demo-scene-project',
    numericId: null,
    ownerUserId,
    name: '默认直播场景包',
    shareKey: 'demo-stage-01',
    publishedVersion: 1,
    hasPublished: true,
    updatedAt: now,
    publishedAt: now,
    draftDocument: doc,
    publishedJson: JSON.stringify(doc),
  }
  return { project, doc }
}

export function parseDocJson(raw: string | null | undefined): ObsSceneDocument | null {
  if (!raw) return null
  try {
    return normalizeSceneDocument(JSON.parse(raw))
  } catch {
    return null
  }
}

export function summaryToRecord(s: ResponseSceneProjectSummary): ObsSceneProjectRecord {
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

export function detailToRecord(d: ResponseSceneProjectDetail): ObsSceneProjectRecord {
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
