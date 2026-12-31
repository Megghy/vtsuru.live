import type { ResponseResult } from '@/api/generated/model'
import { vtsuruMutator } from '@/api/orval-mutator'
import { unwrapOk } from '@/api/query'

export type ContentRepoType = 'user_page' | 'obs_scene' | 'obs_widgets'

export interface ContentRepoSummaryDto {
  repoType: ContentRepoType | string
  repoKey: string
  displayName: string
  activeCommitId: string | null
  publishedCommitId: string | null
  publicPath: string
  shareKey?: string | null
}

export interface ContentRepoRefDto {
  name: string
  commitId: string
  updatedAt: number
  isProtected: boolean
  message: string
  authorType: string
  authorLabel: string
}

export interface ContentRepoStateDto {
  repoType: string
  repoKey: string
  activeRef: string
  activeCommitId: string | null
  activeJson: string | null
  publishedCommitId: string | null
  publishedJson: string | null
  refs: ContentRepoRefDto[]
  publicPath: string
}

export interface ContentRepoCommitSummaryDto {
  commitId: string
  parentCommitId: string | null
  authorType: string
  authorLabel: string
  message: string
  createdAt: number
  fileCount: number
  totalBytes: number
  refs: string[]
}

export interface ContentRepoFileDto {
  hash: string
  kind: string
  content: string
  bytes: number
}

export interface ContentRepoTreeDto {
  commitId: string
  parentCommitId: string | null
  refName: string | null
  files: Record<string, ContentRepoFileDto>
}

export interface ContentRepoDiffChangeDto {
  path: string
  status: 'added' | 'modified' | 'deleted'
  beforeHash: string | null
  afterHash: string | null
  beforeContent: string | null
  afterContent: string | null
}

export interface ContentRepoDiffDto {
  fromCommitId: string | null
  toCommitId: string | null
  changes: ContentRepoDiffChangeDto[]
}

export interface ContentRepoCommitResultDto {
  refName: string
  commitId: string
  parentCommitId: string | null
  publishedCommitId: string | null
  json: string
  files?: Record<string, ContentRepoFileDto>
  createdAt: number
}

export interface ContentPreviewTokenResponse {
  token: string
  expiresAt: number
  previewPath: string
  targetRef: string | null
  targetCommit: string | null
}

export class ContentRepoVersionConflict extends Error {}

export function upsertStudioRef(
  refs: ContentRepoRefDto[],
  entry: { name: string; commitId: string; updatedAt: number; message?: string },
): ContentRepoRefDto[] {
  const existing = refs.find((r) => r.name === entry.name)
  return [
    ...refs.filter((r) => r.name !== entry.name),
    {
      name: entry.name,
      commitId: entry.commitId,
      updatedAt: entry.updatedAt,
      isProtected: entry.name === 'published',
      message: entry.message || existing?.message || '',
      authorType: existing?.authorType ?? 'user',
      authorLabel: existing?.authorLabel ?? '本人',
    },
  ]
}

function checkVersion(response: { code: number; message: string }) {
  if (response.code === 409) throw new ContentRepoVersionConflict(response.message)
}

function matchCommitHeaders(expectedCommitId: string | null | undefined): Record<string, string> {
  if (!expectedCommitId) return { 'If-Match': '*' }
  return { 'If-Match': `"${expectedCommitId}"` }
}

function repoBase(repoType: ContentRepoType, repoKey = 'default') {
  return `/api/studio/${encodeURIComponent(repoType)}/${encodeURIComponent(repoKey)}`
}

export async function listStudioRepos(): Promise<ContentRepoSummaryDto[]> {
  const resp = await vtsuruMutator<ResponseResult & { data?: ContentRepoSummaryDto[] }>('/api/studio/repos', {
    method: 'GET',
  })
  return unwrapOk(resp, '获取配置列表失败') ?? []
}

export async function fetchStudioRepoState(
  repoType: ContentRepoType,
  repoKey = 'default',
  refName?: string,
): Promise<ContentRepoStateDto> {
  const query = refName ? `?ref=${encodeURIComponent(refName)}` : ''
  const resp = await vtsuruMutator<ResponseResult & { data?: ContentRepoStateDto }>(
    `${repoBase(repoType, repoKey)}/state${query}`,
    { method: 'GET' },
  )
  return unwrapOk(resp, '获取配置状态失败')
}

export async function fetchStudioRefs(
  repoType: ContentRepoType,
  repoKey = 'default',
): Promise<ContentRepoRefDto[]> {
  const resp = await vtsuruMutator<ResponseResult & { data?: ContentRepoRefDto[] }>(
    `${repoBase(repoType, repoKey)}/refs`,
    { method: 'GET' },
  )
  return unwrapOk(resp, '获取分支列表失败') ?? []
}

export async function commitStudioRepo(
  repoType: ContentRepoType,
  repoKey = 'default',
  options: {
    refName: string
    expectedCommitId?: string | null
    json?: string
    files?: Record<string, string | null>
    message?: string
    publish?: boolean
  },
): Promise<ContentRepoCommitResultDto> {
  const resp = await vtsuruMutator<ResponseResult & { data?: ContentRepoCommitResultDto }>(
    `${repoBase(repoType, repoKey)}/commits`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...matchCommitHeaders(options.expectedCommitId),
      },
      body: JSON.stringify({
        refName: options.refName,
        json: options.json,
        files: options.files,
        message: options.message,
        publish: options.publish ?? false,
      }),
    },
  )
  checkVersion(resp)
  return unwrapOk(resp, options.publish ? '发布失败' : '保存失败')
}

export async function createStudioBranch(
  repoType: ContentRepoType,
  repoKey = 'default',
  options: { name: string; sourceRef?: string; commitId?: string },
): Promise<ContentRepoRefDto> {
  const resp = await vtsuruMutator<ResponseResult & { data?: ContentRepoRefDto }>(
    `${repoBase(repoType, repoKey)}/refs`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    },
  )
  checkVersion(resp)
  return unwrapOk(resp, '创建分支失败')
}

export async function deleteStudioBranch(
  repoType: ContentRepoType,
  repoKey = 'default',
  name: string,
): Promise<void> {
  const encoded = name.split('/').map(encodeURIComponent).join('/')
  const resp = await vtsuruMutator<ResponseResult>(`${repoBase(repoType, repoKey)}/refs/${encoded}`, {
    method: 'DELETE',
  })
  unwrapOk(resp, '删除分支失败')
}

export async function publishStudioRef(
  repoType: ContentRepoType,
  repoKey = 'default',
  options: {
    sourceRef?: string
    commitId?: string
    message?: string
    expectedPublishedCommitId?: string | null
  },
): Promise<ContentRepoCommitResultDto> {
  const { expectedPublishedCommitId, ...body } = options
  const resp = await vtsuruMutator<ResponseResult & { data?: ContentRepoCommitResultDto }>(
    `${repoBase(repoType, repoKey)}/refs/publish`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(expectedPublishedCommitId !== undefined ? matchCommitHeaders(expectedPublishedCommitId) : {}),
      },
      body: JSON.stringify(body),
    },
  )
  checkVersion(resp)
  return unwrapOk(resp, '发布版本失败')
}

export async function resetStudioRef(
  repoType: ContentRepoType,
  repoKey = 'default',
  options: {
    refName: string
    expectedCommitId?: string | null
    targetRef?: string
    targetCommitId?: string
  },
): Promise<ContentRepoStateDto> {
  const resp = await vtsuruMutator<ResponseResult & { data?: ContentRepoStateDto }>(
    `${repoBase(repoType, repoKey)}/refs/reset`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...matchCommitHeaders(options.expectedCommitId),
      },
      body: JSON.stringify({
        refName: options.refName,
        targetRef: options.targetRef,
        targetCommitId: options.targetCommitId,
      }),
    },
  )
  checkVersion(resp)
  return unwrapOk(resp, '重置分支失败')
}

export async function fetchStudioCommits(
  repoType: ContentRepoType,
  repoKey = 'default',
  options?: { refName?: string; limit?: number },
): Promise<ContentRepoCommitSummaryDto[]> {
  const params = new URLSearchParams()
  if (options?.refName) params.set('ref', options.refName)
  if (options?.limit) params.set('limit', String(options.limit))
  const suffix = params.toString() ? `?${params}` : ''
  const resp = await vtsuruMutator<ResponseResult & { data?: ContentRepoCommitSummaryDto[] }>(
    `${repoBase(repoType, repoKey)}/commits${suffix}`,
    { method: 'GET' },
  )
  return unwrapOk(resp, '获取版本历史失败') ?? []
}

export async function fetchStudioTree(
  repoType: ContentRepoType,
  repoKey = 'default',
  options?: { refName?: string; commitId?: string },
): Promise<ContentRepoTreeDto> {
  const params = new URLSearchParams()
  if (options?.refName) params.set('ref', options.refName)
  if (options?.commitId) params.set('commitId', options.commitId)
  const suffix = params.toString() ? `?${params}` : ''
  const resp = await vtsuruMutator<ResponseResult & { data?: ContentRepoTreeDto }>(
    `${repoBase(repoType, repoKey)}/tree${suffix}`,
    { method: 'GET' },
  )
  return unwrapOk(resp, '获取文件内容失败')
}

export async function fetchStudioDiff(
  repoType: ContentRepoType,
  repoKey = 'default',
  from: string,
  to: string,
): Promise<ContentRepoDiffDto> {
  const params = new URLSearchParams({ from, to })
  const resp = await vtsuruMutator<ResponseResult & { data?: ContentRepoDiffDto }>(
    `${repoBase(repoType, repoKey)}/diff?${params}`,
    { method: 'GET' },
  )
  return unwrapOk(resp, '获取版本差异失败')
}

export async function issueStudioPreviewToken(
  repoType: ContentRepoType,
  repoKey = 'default',
  options?: {
    refName?: string
    commitId?: string
    ttlSeconds?: number
    widgetModule?: string
  },
): Promise<ContentPreviewTokenResponse> {
  const resp = await vtsuruMutator<ResponseResult & { data?: ContentPreviewTokenResponse }>(
    `${repoBase(repoType, repoKey)}/preview-token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refName: options?.refName,
        commitId: options?.commitId,
        ttlSeconds: options?.ttlSeconds ?? 900,
        widgetModule: options?.widgetModule,
      }),
    },
  )
  return unwrapOk(resp, '生成预览链接失败')
}
