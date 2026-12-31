import { getApiCheckinRanking } from '@/api/generated/check-in/check-in'
import { getApiForumGetForum } from '@/api/generated/forum/forum'
import { getApiLiveRequestGetActiveAndSettings } from '@/api/generated/live-request/live-request'
import { getApiPointGetGoods } from '@/api/generated/point/point'
import { getApiSongListGet } from '@/api/generated/song-list/song-list'
import { getApiUserPagesGetUser } from '@/api/generated/user-pages/user-pages'
import { getApiUserInfo } from '@/api/generated/user/user'
import { getApiVideoCollectGetActive } from '@/api/generated/video-collect/video-collect'
import type { ResponseResult } from '@/api/generated/model'
import { vtsuruMutator } from '@/api/orval-mutator'
import type { QueryRequestOptions } from '@/api/query'
import { unwrapOk } from '@/api/query'
import {
  commitStudioRepo,
  ContentRepoVersionConflict,
  createStudioBranch,
  deleteStudioBranch,
  fetchStudioCommits,
  fetchStudioDiff,
  fetchStudioRepoState,
  issueStudioPreviewToken,
  publishStudioRef,
  resetStudioRef,
  type ContentPreviewTokenResponse,
  type ContentRepoCommitSummaryDto,
  type ContentRepoDiffChangeDto,
  type ContentRepoDiffDto,
  type ContentRepoFileDto,
  type ContentRepoRefDto,
  type ContentRepoStateDto,
} from '@/domains/content-studio/api'
import { getVtsuruApiUrl, resolveFileUrl } from '@/shared/config'

import { migrateUserPagesSettings } from './normalize'
import type { BiliProfile, UserPagesSettings } from './types'

const USER_PAGE_REPO = 'user_page' as const
const DEFAULT_REPO_KEY = 'default' as const

export type UserPagePreviewTokenResponse = ContentPreviewTokenResponse
export type UserPageRefDto = ContentRepoRefDto
export type UserPageCommitSummary = ContentRepoCommitSummaryDto
export type UserPageFileDto = ContentRepoFileDto
export type UserPageDiffChange = ContentRepoDiffChangeDto
export type UserPageDiff = ContentRepoDiffDto
export const PageVersionConflict = ContentRepoVersionConflict

export interface UserPageRepoState {
  activeRef: string
  activeCommitId: string | null
  activeSettings: UserPagesSettings | null
  publishedCommitId: string | null
  publishedSettings: UserPagesSettings | null
  refs: UserPageRefDto[]
  publicPath: string
}

export interface UserPageCommitResult {
  refName: string
  commitId: string
  parentCommitId: string | null
  publishedCommitId: string | null
  settings: UserPagesSettings
  files: Record<string, UserPageFileDto>
  createdAt: number
}

function parseUserPagesSettings(raw: string): UserPagesSettings {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw, (_key, value) => (typeof value === 'string' ? resolveFileUrl(value) : value))
  } catch {
    throw new Error('用户页面配置不是合法 JSON')
  }

  return migrateUserPagesSettings(parsed)
}

function mapRepoState(raw: ContentRepoStateDto): UserPageRepoState {
  return {
    activeRef: raw.activeRef || 'draft',
    activeCommitId: raw.activeCommitId ?? null,
    activeSettings: raw.activeJson ? parseUserPagesSettings(raw.activeJson) : null,
    publishedCommitId: raw.publishedCommitId ?? null,
    publishedSettings: raw.publishedJson ? parseUserPagesSettings(raw.publishedJson) : null,
    refs: Array.isArray(raw.refs) ? raw.refs : [],
    publicPath: raw.publicPath || '',
  }
}

export async function fetchPublicUserInfo(routeId: string, options?: QueryRequestOptions) {
  const resp = await getApiUserInfo({ id: routeId }, options)
  if (resp.code === 404) return null
  return unwrapOk(resp, '无法获取用户信息')
}

export async function fetchBiliProfile(biliId: number, signal?: AbortSignal): Promise<BiliProfile | null> {
  const response = await fetch(`${getVtsuruApiUrl()}bili-user-info/${biliId}`, { signal })
  if (!response.ok) throw new Error(`B站资料请求失败：HTTP ${response.status}`)
  const payload = (await response.json()) as {
    code?: number
    data?: { card?: BiliProfile }
  }
  return payload.code === 0 ? (payload.data?.card ?? null) : null
}

export async function fetchPublicForumExists(owner: number, options?: QueryRequestOptions) {
  const response = await getApiForumGetForum({ owner: String(owner) }, options)
  if (response.code === 404) return false
  unwrapOk(response, '无法获取讨论区信息')
  return true
}

export async function fetchPublicSongList(userId: number, options?: QueryRequestOptions) {
  return unwrapOk(await getApiSongListGet({ id: String(userId) }, options), '无法获取歌单') ?? []
}

export async function fetchPublicSongRequestSettings(userId: number, options?: QueryRequestOptions) {
  return (await fetchPublicSongRequestState(userId, options)).setting
}

export async function fetchPublicSongRequestState(userId: number, options?: QueryRequestOptions) {
  return unwrapOk(await getApiLiveRequestGetActiveAndSettings({ id: userId }, options), '无法获取当前点歌状态')
}

export async function fetchPublicCheckInRanking(userId: number, count: 3 | 10, options?: QueryRequestOptions) {
  return unwrapOk(await getApiCheckinRanking({ vId: userId, count }, options), '无法获取签到排行') ?? []
}

export async function fetchPublicPointGoods(userId: number, options?: QueryRequestOptions) {
  return unwrapOk(await getApiPointGetGoods({ id: String(userId) }, options), '无法获取积分商品') ?? []
}

export async function fetchPublicActiveVideoCollect(userId: number, options?: QueryRequestOptions) {
  return unwrapOk(await getApiVideoCollectGetActive({ id: String(userId) }, options), '无法获取视频征集活动') ?? []
}

export async function fetchUserPagesSettingsByUserId(
  userId: number,
  options?: QueryRequestOptions,
): Promise<UserPagesSettings | null> {
  const resp = await getApiUserPagesGetUser({ id: userId }, options)
  if (resp.code === 404) return null
  return parseUserPagesSettings(unwrapOk(resp, '无法获取用户页面配置'))
}

export async function fetchUserPagesPreviewByToken(
  userId: number,
  token: string,
  options?: QueryRequestOptions,
): Promise<UserPagesSettings | null> {
  const params = new URLSearchParams({ id: String(userId), token })
  const resp = await vtsuruMutator<ResponseResult & { data?: string }>(`/api/user-pages/preview?${params}`, {
    ...options,
    method: 'GET',
  })
  if (resp.code === 404) return null
  return parseUserPagesSettings(unwrapOk(resp, '无法获取展示页预览'))
}

export function issueMyUserPagesPreviewToken(options?: {
  refName?: string
  commitId?: string
  ttlSeconds?: number
}): Promise<UserPagePreviewTokenResponse> {
  return issueStudioPreviewToken(USER_PAGE_REPO, DEFAULT_REPO_KEY, options)
}

export async function fetchMyUserPagesRepo(refName?: string): Promise<UserPageRepoState> {
  return mapRepoState(await fetchStudioRepoState(USER_PAGE_REPO, DEFAULT_REPO_KEY, refName))
}

function mapCommitResult(saved: Awaited<ReturnType<typeof commitStudioRepo>>): UserPageCommitResult {
  return {
    refName: saved.refName,
    commitId: saved.commitId,
    parentCommitId: saved.parentCommitId ?? null,
    publishedCommitId: saved.publishedCommitId ?? null,
    settings: parseUserPagesSettings(saved.json),
    files: saved.files ?? {},
    createdAt: saved.createdAt,
  }
}

export async function commitMyUserPages(options: {
  refName: string
  expectedCommitId?: string | null
  settings: UserPagesSettings
  message?: string
  publish?: boolean
}): Promise<UserPageCommitResult> {
  const saved = await commitStudioRepo(USER_PAGE_REPO, DEFAULT_REPO_KEY, {
    refName: options.refName,
    expectedCommitId: options.expectedCommitId,
    json: JSON.stringify(options.settings),
    message: options.message,
    publish: options.publish ?? false,
  })
  return mapCommitResult(saved)
}

export function createMyUserPagesBranch(options: {
  name: string
  sourceRef?: string
  commitId?: string
}): Promise<UserPageRefDto> {
  return createStudioBranch(USER_PAGE_REPO, DEFAULT_REPO_KEY, options)
}

export function deleteMyUserPagesBranch(name: string): Promise<void> {
  return deleteStudioBranch(USER_PAGE_REPO, DEFAULT_REPO_KEY, name)
}

export async function publishMyUserPagesRef(options: {
  sourceRef?: string
  commitId?: string
  message?: string
  expectedPublishedCommitId?: string | null
}): Promise<UserPageCommitResult> {
  return mapCommitResult(await publishStudioRef(USER_PAGE_REPO, DEFAULT_REPO_KEY, options))
}

export async function resetMyUserPagesRef(options: {
  refName: string
  expectedCommitId?: string | null
  targetRef?: string
  targetCommitId?: string
}): Promise<UserPageRepoState> {
  return mapRepoState(await resetStudioRef(USER_PAGE_REPO, DEFAULT_REPO_KEY, options))
}

export function fetchMyUserPagesCommits(options?: {
  refName?: string
  limit?: number
}): Promise<UserPageCommitSummary[]> {
  return fetchStudioCommits(USER_PAGE_REPO, DEFAULT_REPO_KEY, options)
}

export function fetchMyUserPagesDiff(from: string, to: string): Promise<UserPageDiff> {
  return fetchStudioDiff(USER_PAGE_REPO, DEFAULT_REPO_KEY, from, to)
}
