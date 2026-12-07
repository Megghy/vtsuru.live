import { EventDataTypes } from '@/api/generated/model'
import { QueryGetAPI, QueryPostAPI, QueryPostAPIWithParams } from '@/api/query'
import { getCurrentAPIUrl } from '@/shared/config'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'

function fanApi(path: string) {
  return new URL(`/api/fan-profile/${path}`, getCurrentAPIUrl()).toString()
}

function fanCardApi(path: string) {
  return new URL(`/api/fan-card/${path}`, getCurrentAPIUrl()).toString()
}

export type FanRelationStage = '' | 'new' | 'familiar' | 'core' | 'vip'

export const FAN_RELATION_STAGES: { value: FanRelationStage; label: string }[] = [
  { value: '', label: '未分级' },
  { value: 'new', label: '新认识' },
  { value: 'familiar', label: '常驻熟人' },
  { value: 'core', label: '核心老粉' },
  { value: 'vip', label: '重点守护' },
]

export function getRelationStageLabel(stage?: string | null): string {
  const found = FAN_RELATION_STAGES.find((s) => s.value === (stage || ''))
  return found && found.value ? found.label : ''
}

export interface FanMemoryItem {
  id: string
  content: string
  context?: string | null
  eventType?: EventDataTypes | null
  price?: number | null
  sourceLiveId?: string | null
  createdAt: string
  updatedAt?: string | null
}

export interface FanAnniversaryItem {
  id: string
  title: string
  date: string
  repeatYearly: boolean
  remindDaysBefore?: number
}

export interface FanTodoItem {
  id: string
  content: string
  dueDate?: string | null
  done: boolean
  doneAt?: string | null
  sourceLiveId?: string | null
  createdAt: string
}

export interface FanCustomFieldItem {
  key: string
  value: string
}

export interface FanExclusiveSongItem {
  id: string
  songName: string
  artist?: string | null
  sceneTag: string
  note?: string | null
  createdAt: string
}

export interface FanMilestoneItem {
  key: string
  kind: 'first_seen' | 'first_guard' | 'peak_interact' | 'peak_spend' | 'milestone_lives' | 'anniversary' | string
  title: string
  date: string
  detail: string
}

export interface FanCandidateFact {
  id: string
  kind: 'birthday' | 'nickname' | 'pronunciation' | 'likes' | 'tag' | 'note' | 'taboo' | 'todo' | 'memory' | string
  label: string
  value: string
  evidence: string
  sourceLiveId?: string | null
  createdAt: string
}

export interface FanProfileDashboardItem {
  profileId: number
  canonicalOUId: string
  uId?: number | null
  aliasOUIds: string[]
  isStarred: boolean
  relationStage: string
  nickname: string
  pronunciation: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  birthdaySource?: 'manual' | 'self' | string | null
  anniversaryDate?: string | null
  anniversaries: FanAnniversaryItem[]
  tags: string[]
  likes: string
  taboos: string
  note: string
  latestKnownName: string
  aiSummary: string
  aiStyle: string
  memoryCount: number
  openTodoCount: number
  exclusiveSongsCount: number
  pendingFactCount: number
  hasSelfProfile: boolean
  liveCount: number
  totalPrice: number
  lastActiveAt?: string | null
  guardLevel: number
  isActiveGuard: boolean
}

export interface FanDashboardActivityItem {
  oUId: string
  uId?: number | null
  liveCount: number
  interactCount: number
  totalPrice: number
  lastActiveAt: string
  lastName: string
}

export interface FanReminderItem {
  profileId: number
  canonicalOUId: string
  uId?: number | null
  displayName: string
  latestKnownName: string
  avatar?: string | null
  kind: 'birthday' | 'anniversary' | string
  title: string
  daysUntil: number
  remindDaysBefore?: number
  month: number
  day: number
  dateLabel: string
  years?: number | null
  source?: 'manual' | 'self' | string | null
}

export interface FanDashboardIndexResponse {
  profiles: FanProfileDashboardItem[]
  recentActivity: FanDashboardActivityItem[]
  upcomingReminders: FanReminderItem[]
}

export interface FanOverviewStats {
  totalProfiles: number
  starredCount: number
  upcomingBirthdays: number
  pendingFactsCount: number
  openTodosCount: number
  selfSubmittedCount: number
  activeGuardsCount: number
  dormantOldFansCount: number
}

export interface FanTagCountItem {
  tag: string
  count: number
}

export interface FanListItem {
  profileId?: number | null
  canonicalOUId: string
  uId?: number | null
  isStarred: boolean
  relationStage: string
  displayName: string
  latestKnownName: string
  avatar?: string | null
  nickname: string
  pronunciation: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  birthdaySource?: 'manual' | 'self' | string | null
  daysUntilBirthday?: number | null
  anniversaryDate?: string | null
  tags: string[]
  likes: string
  taboos: string
  notePreview: string
  aiSummary: string
  aiStyle: string
  memoryCount: number
  openTodoCount: number
  pendingFactCount: number
  hasSelfProfile: boolean
  liveCount: number
  danmakuCount: number
  interactCount: number
  totalPrice: number
  firstActiveAt?: string | null
  lastActiveAt?: string | null
  dormantDays?: number | null
  guardLevel: number
  isActiveGuard: boolean
  accompanyDays: number
  updatedAt?: string | null
}

export interface FanListResponse {
  stats: FanOverviewStats
  total: number
  items: FanListItem[]
  upcomingReminders: FanReminderItem[]
  allTags: FanTagCountItem[]
  enableSelfCard: boolean
  selfCardPrompt: string
}

export interface FanLiveHistoryItem {
  liveId: string
  title: string
  startDate: string
  danmakuCount: number
  giftCount: number
  scCount: number
  guardCount: number
  interactCount: number
  totalPrice: number
  firstTime: string
  lastTime: string
  lastName: string
}

export interface FanDanmakuItem {
  time: string
  type: EventDataTypes
  name: string
  message: string
  num: number
  price: number
  emojiUrl?: string | null
  mysteryBoxName?: string | null
}

export interface FanSelfProfileView {
  preferredNickname: string
  pronunciation: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  showBirthdayPublicly: boolean
  showCardPublicly: boolean
  likes: string
  interactionPreference: string
  bio: string
  updatedAt: string
}

export interface FanDetailResponse {
  profileId?: number | null
  canonicalOUId: string
  uId?: number | null
  aliasOUIds: string[]
  avatar?: string | null
  isAuthed: boolean

  isStarred: boolean
  relationStage: string
  nickname: string
  pronunciation: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  birthdaySource?: 'manual' | 'self' | string | null
  daysUntilBirthday?: number | null
  anniversaryDate?: string | null
  anniversaries: FanAnniversaryItem[]
  tags: string[]
  likes: string
  taboos: string
  note: string
  customFields: FanCustomFieldItem[]
  latestKnownName: string
  nameHistory: string[]

  selfProfile?: FanSelfProfileView | null

  todos: FanTodoItem[]
  memories: FanMemoryItem[]
  exclusiveSongs: FanExclusiveSongItem[]
  milestones: FanMilestoneItem[]

  aiSummary: string
  aiStyle: string
  aiPersonaTags: string[]
  aiSharedMemes: string[]
  aiUpdatedAt?: string | null

  pendingFacts: FanCandidateFact[]

  liveCount: number
  danmakuCount: number
  giftCount: number
  scCount: number
  guardCount: number
  interactCount: number
  totalPrice: number
  firstActiveAt?: string | null
  lastActiveAt?: string | null

  guard?: {
    guardLevel: number
    isActive: boolean
    accompanyDays: number
    lastUpdateTime: string
  } | null
  point?: {
    point: number
    consecutiveCheckInDays: number
    totalCheckInDays: number
    lastCheckInTime?: string | null
    orderCount: number
  } | null
  recentLives: FanLiveHistoryItem[]
  recentDanmakus: FanDanmakuItem[]
  recentOrders: {
    id: number
    goodsName: string
    count: number
    point: number
    status: string
    remark?: string | null
    createdAt: string
  }[]
  recentSongRequests: {
    id: number
    songName: string
    from: string
    status: string
    price?: number | null
    createdAt: string
  }[]
  recentQAs: {
    id: number
    question: string
    answer?: string | null
    tag?: string | null
    createdAt: string
  }[]
}

export interface PendingFactInboxItem {
  profileId: number
  canonicalOUId: string
  uId?: number | null
  displayName: string
  latestKnownName: string
  avatar?: string | null
  fact: FanCandidateFact
}

export interface ExtractLiveFactsResponse {
  liveId: string
  scannedMessages: number
  newFactsCount: number
  items: {
    canonicalOUId: string
    uId?: number | null
    fanName: string
    fact: FanCandidateFact
  }[]
}

export interface FanProfileAiJobStatus {
  jobId: string
  kind: 'extract-live' | 'summarize'
  targetKey: string
  targetLabel: string
  status: 'running' | 'succeeded' | 'failed'
  phaseMessage: string
  attempt: number
  totalAttempts: number
  startedAt: string
  finishedAt?: string | null
  elapsedMs: number
  extractResult?: ExtractLiveFactsResponse | null
  summarizeResult?: FanDetailResponse | null
  error?: string | null
}

export interface FanCalendarEventItem {
  profileId: number
  canonicalOUId: string
  uId?: number | null
  displayName: string
  latestKnownName: string
  avatar?: string | null
  kind: 'birthday' | 'anniversary'
  title: string
  date: string
  month: number
  day: number
  years?: number | null
  source?: 'manual' | 'self' | string | null
}

export interface FanExportResponse {
  exportedAt: string
  count: number
  profiles: Record<string, unknown>[]
}

// ── Viewer Self-Card & Public Card Types ──────────────────────────────

export interface ViewerFanCardTemplate {
  preferredNickname: string
  pronunciation: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  likes: string
  interactionPreference: string
  bio: string
  defaultShowBirthdayPublicly: boolean
  defaultShowCardPublicly: boolean
  updatedAt?: string | null
}

export interface ViewerStreamerSubmission {
  streamerId: number
  streamerName: string
  streamerAvatar?: string | null
  enableSelfCard: boolean
  selfCardPrompt: string
  submitted: boolean
  preferredNickname: string
  pronunciation: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  showBirthdayPublicly: boolean
  showCardPublicly: boolean
  likes: string
  interactionPreference: string
  bio: string
  updatedAt?: string | null
}

export interface ViewerSuggestedStreamer {
  streamerId: number
  streamerName: string
  streamerAvatar?: string | null
  enableSelfCard: boolean
  hasSubmitted: boolean
  isActiveGuard: boolean
  point: number
}

export interface ViewerFanCardOverviewResponse {
  biliUserId: number
  biliName: string
  biliAvatar?: string | null
  template: ViewerFanCardTemplate
  submissions: ViewerStreamerSubmission[]
  suggestedStreamers: ViewerSuggestedStreamer[]
}

export interface PublicStreamerFanCardConfig {
  streamerId: number
  streamerName: string
  streamerAvatar?: string | null
  enableSelfCard: boolean
  selfCardPrompt: string
}

export interface PublicFanCard {
  canonicalOUId: string
  displayName: string
  avatar?: string | null
  preferredNickname: string
  pronunciation: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  likes: string
  interactionPreference: string
  bio: string
  isActiveGuard: boolean
  guardLevel: number
  accompanyDays: number
  updatedAt: string
}

// ── System-Boundary Response Normalizers ──────────────────────────────

function normalizeFanDetail(d: FanDetailResponse): FanDetailResponse {
  return {
    ...d,
    aliasOUIds: d.aliasOUIds ?? [],
    relationStage: d.relationStage ?? '',
    nickname: d.nickname ?? '',
    pronunciation: d.pronunciation ?? '',
    anniversaries: d.anniversaries ?? [],
    tags: d.tags ?? [],
    likes: d.likes ?? '',
    taboos: d.taboos ?? '',
    note: d.note ?? '',
    customFields: d.customFields ?? [],
    latestKnownName: d.latestKnownName ?? '',
    nameHistory: d.nameHistory ?? [],
    todos: d.todos ?? [],
    memories: d.memories ?? [],
    exclusiveSongs: d.exclusiveSongs ?? [],
    milestones: d.milestones ?? [],
    aiSummary: d.aiSummary ?? '',
    aiStyle: d.aiStyle ?? '',
    aiPersonaTags: d.aiPersonaTags ?? [],
    aiSharedMemes: d.aiSharedMemes ?? [],
    pendingFacts: d.pendingFacts ?? [],
    recentLives: d.recentLives ?? [],
    recentDanmakus: d.recentDanmakus ?? [],
    recentOrders: d.recentOrders ?? [],
    recentSongRequests: d.recentSongRequests ?? [],
    recentQAs: d.recentQAs ?? [],
  }
}

async function wrapDetailResp(promise: ReturnType<typeof QueryGetAPI<FanDetailResponse>>) {
  const res = await promise
  if (res.code === 200 && res.data) {
    res.data = normalizeFanDetail(res.data)
  }
  return res
}

// ── Streamer API Functions ────────────────────────────────────────────

export async function getFanDashboardIndex() {
  const res = await QueryGetAPI<FanDashboardIndexResponse>(fanApi('dashboard-index'))
  if (res.code === 200 && res.data) {
    res.data = {
      profiles: (res.data.profiles ?? []).map((p) => ({
        ...p,
        aliasOUIds: p.aliasOUIds ?? [],
        relationStage: p.relationStage ?? '',
        nickname: p.nickname ?? '',
        pronunciation: p.pronunciation ?? '',
        anniversaries: p.anniversaries ?? [],
        tags: p.tags ?? [],
        likes: p.likes ?? '',
        taboos: p.taboos ?? '',
        note: p.note ?? '',
        openTodoCount: p.openTodoCount ?? 0,
        exclusiveSongsCount: p.exclusiveSongsCount ?? 0,
        hasSelfProfile: Boolean(p.hasSelfProfile),
      })),
      recentActivity: res.data.recentActivity ?? [],
      upcomingReminders: res.data.upcomingReminders ?? [],
    }
  }
  return res
}

export async function getFanList(params: {
  keyword?: string
  filter?: string
  tag?: string
  stage?: string
  sort?: string
  page?: number
  pageSize?: number
}) {
  const res = await QueryGetAPI<FanListResponse>(fanApi('list'), params)
  if (res.code === 200 && res.data) {
    const s = res.data.stats
    res.data = {
      ...res.data,
      stats: {
        totalProfiles: s?.totalProfiles ?? 0,
        starredCount: s?.starredCount ?? 0,
        upcomingBirthdays: s?.upcomingBirthdays ?? 0,
        pendingFactsCount: s?.pendingFactsCount ?? 0,
        openTodosCount: s?.openTodosCount ?? 0,
        selfSubmittedCount: s?.selfSubmittedCount ?? 0,
        activeGuardsCount: s?.activeGuardsCount ?? 0,
        dormantOldFansCount: s?.dormantOldFansCount ?? 0,
      },
      items: (res.data.items ?? []).map((i) => ({
        ...i,
        relationStage: i.relationStage ?? '',
        tags: i.tags ?? [],
        likes: i.likes ?? '',
        taboos: i.taboos ?? '',
        openTodoCount: i.openTodoCount ?? 0,
        hasSelfProfile: Boolean(i.hasSelfProfile),
      })),
      upcomingReminders: res.data.upcomingReminders ?? [],
      allTags: res.data.allTags ?? [],
      enableSelfCard: res.data.enableSelfCard ?? true,
      selfCardPrompt: res.data.selfCardPrompt ?? '',
    }
  }
  return res
}

export function getFanDetail(params: { ouid?: string; uid?: number }) {
  return wrapDetailResp(QueryGetAPI<FanDetailResponse>(fanApi('detail'), params))
}

export function getFanDanmakus(params: {
  ouid?: string
  uid?: number
  type?: EventDataTypes
  liveId?: string
  limit?: number
  offset?: number
}) {
  return QueryGetAPI<FanDanmakuItem[]>(fanApi('danmakus'), params)
}

export function getPendingFactsInbox() {
  return QueryGetAPI<PendingFactInboxItem[]>(fanApi('pending-facts'))
}

export function saveFanProfile(body: {
  oUId?: string
  uId?: number
  latestKnownName?: string
  isStarred?: boolean
  relationStage?: string
  nickname?: string
  pronunciation?: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  anniversaryDate?: string | null
  anniversaries?: FanAnniversaryItem[]
  tags?: string[]
  likes?: string
  taboos?: string
  note?: string
  customFields?: FanCustomFieldItem[]
  nameHistory?: string[]
  exclusiveSongs?: FanExclusiveSongItem[]
}) {
  return wrapDetailResp(QueryPostAPI<FanDetailResponse>(fanApi('save'), body))
}

export function saveQuickFanNote(body: {
  oUId?: string
  uId?: number
  latestKnownName?: string
  isStarred?: boolean
  nickname?: string
  note?: string
  tags?: string[]
  quickEntry?: string
  asTodo?: boolean
}) {
  return QueryPostAPI<FanProfileDashboardItem>(fanApi('quick-note'), body)
}

export function addFanMemory(body: {
  oUId?: string
  uId?: number
  latestKnownName?: string
  content: string
  context?: string
  eventType?: EventDataTypes
  price?: number
  sourceLiveId?: string
}) {
  return QueryPostAPI<FanMemoryItem>(fanApi('memory/add'), body)
}

export function updateFanMemory(body: {
  oUId?: string
  uId?: number
  memoryId: string
  content: string
  context?: string
}) {
  return QueryPostAPI<FanMemoryItem>(fanApi('memory/update'), body)
}

export function deleteFanMemory(body: { oUId?: string; uId?: number; memoryId: string }) {
  return QueryPostAPI<boolean>(fanApi('memory/delete'), body)
}

export function convertFanMemoryToTodo(body: {
  oUId?: string
  uId?: number
  memoryId: string
  dueDate?: string | null
}) {
  return QueryPostAPI<FanTodoItem>(fanApi('memory/to-todo'), body)
}

export function upsertFanTodo(body: {
  oUId?: string
  uId?: number
  latestKnownName?: string
  todoId?: string
  content: string
  dueDate?: string | null
  done?: boolean
}) {
  return QueryPostAPI<FanTodoItem>(fanApi('todo/upsert'), body)
}

export function toggleFanTodo(body: { oUId?: string; uId?: number; todoId: string; done: boolean }) {
  return QueryPostAPI<FanTodoItem>(fanApi('todo/toggle'), body)
}

export function deleteFanTodo(body: { oUId?: string; uId?: number; todoId: string }) {
  return QueryPostAPI<boolean>(fanApi('todo/delete'), body)
}

export function upsertFanExclusiveSong(body: {
  oUId?: string
  uId?: number
  latestKnownName?: string
  songId?: string
  songName: string
  artist?: string
  sceneTag?: string
  note?: string
}) {
  return QueryPostAPI<FanExclusiveSongItem>(fanApi('song/upsert'), body)
}

export function deleteFanExclusiveSong(body: { oUId?: string; uId?: number; songId: string }) {
  return QueryPostAPI<boolean>(fanApi('song/delete'), body)
}

export function resolveFanCandidateFact(body: {
  oUId?: string
  uId?: number
  factId: string
  accept: boolean
}) {
  return wrapDetailResp(QueryPostAPI<FanDetailResponse>(fanApi('fact/resolve'), body))
}

export function batchResolveFanFacts(body: {
  items: { canonicalOUId: string; factId: string }[]
  accept: boolean
}) {
  return QueryPostAPI<number>(fanApi('fact/batch-resolve'), body)
}

export function batchUpdateFanProfiles(body: {
  canonicalOUIds: string[]
  isStarred?: boolean
  addTags?: string[]
  removeTags?: string[]
  relationStage?: string
}) {
  return QueryPostAPI<number>(fanApi('batch-update'), body)
}

export interface BatchImportFanEntry {
  uId?: number | null
  oUId?: string | null
  displayName: string
  nickname?: string | null
  birthdayMonth?: number | null
  birthdayDay?: number | null
  relationStage?: string | null
  isStarred?: boolean | null
  tags?: string[] | null
  likes?: string | null
  taboos?: string | null
  note?: string | null
}

export interface BatchImportFanProfilesResponse {
  createdCount: number
  updatedCount: number
  skippedCount: number
  errors: string[]
}

export function batchImportFanProfiles(body: {
  entries: BatchImportFanEntry[]
  conflictMode: 'merge' | 'overwrite'
}) {
  return QueryPostAPI<BatchImportFanProfilesResponse>(fanApi('batch-import'), body)
}

export function updateFanCardSettings(body: { enableSelfCard: boolean; selfCardPrompt: string }) {
  return QueryPostAPI<boolean>(fanApi('card-settings'), body)
}

export function normalizeFanAiJobStatus(job: FanProfileAiJobStatus): FanProfileAiJobStatus {
  return {
    ...job,
    summarizeResult: job.summarizeResult ? normalizeFanDetail(job.summarizeResult) : job.summarizeResult,
  }
}

export function summarizeFanAi(body: { oUId?: string; uId?: number; latestKnownName?: string }) {
  return wrapDetailResp(QueryPostAPI<FanDetailResponse>(fanApi('ai/summarize'), body))
}

export function extractLiveFanFacts(liveId: string) {
  return QueryPostAPI<ExtractLiveFactsResponse>(fanApi('ai/extract-live'), { liveId })
}

export async function startFanAiSummarizeJob(body: { oUId?: string; uId?: number; latestKnownName?: string }) {
  const res = await QueryPostAPI<FanProfileAiJobStatus>(fanApi('ai/summarize/start'), body)
  if (res.code === 200 && res.data) {
    res.data = normalizeFanAiJobStatus(res.data)
  }
  return res
}

export async function startExtractLiveFactsJob(liveId: string) {
  const res = await QueryPostAPI<FanProfileAiJobStatus>(fanApi('ai/extract-live/start'), { liveId })
  if (res.code === 200 && res.data) {
    res.data = normalizeFanAiJobStatus(res.data)
  }
  return res
}

export async function getFanAiJob(jobId: string) {
  const res = await QueryGetAPI<FanProfileAiJobStatus>(fanApi(`ai/jobs/${encodeURIComponent(jobId)}`))
  if (res.code === 200 && res.data) {
    res.data = normalizeFanAiJobStatus(res.data)
  }
  return res
}

export async function listFanAiJobs(params?: {
  kind?: 'extract-live' | 'summarize'
  targetKey?: string
  includeFinished?: boolean
}) {
  const res = await QueryGetAPI<FanProfileAiJobStatus[]>(fanApi('ai/jobs'), params)
  if (res.code === 200 && Array.isArray(res.data)) {
    res.data = res.data.map(normalizeFanAiJobStatus)
  }
  return res
}

export function mergeFanProfiles(body: {
  targetOUId?: string
  targetUId?: number
  sourceOUId?: string
  sourceUId?: number
}) {
  return wrapDetailResp(QueryPostAPI<FanDetailResponse>(fanApi('merge'), body))
}

export function importLocalFanNotes(
  entries: { userKey: string; oUId?: string; uId?: number; uName: string; note: string }[],
) {
  return QueryPostAPI<{ imported: number; updated: number; skipped: number }>(fanApi('import-notes'), { entries })
}

export function toggleFanStar(body: { oUId?: string; uId?: number; latestKnownName?: string; isStarred: boolean }) {
  return QueryPostAPI<boolean>(fanApi('star'), body)
}

export function createManualFanProfile(body: {
  uId: number
  displayName?: string
  nickname?: string
  isStarred?: boolean
  relationStage?: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  tags?: string[]
  likes?: string
  taboos?: string
  note?: string
}) {
  return wrapDetailResp(QueryPostAPI<FanDetailResponse>(fanApi('create'), body))
}

export function exportFanProfiles() {
  return QueryGetAPI<FanExportResponse>(fanApi('export'))
}

export function getFanCalendarEvents(params: { year: number; month: number }) {
  return QueryGetAPI<FanCalendarEventItem[]>(fanApi('calendar-events'), params)
}

// ── Viewer & Public Fan Card API Functions ────────────────────────────

export async function getViewerFanCardOverview() {
  const headers = await useBiliAuth().getBiliAuthHeaders()
  return QueryGetAPI<ViewerFanCardOverviewResponse>(fanCardApi('viewer/overview'), undefined, headers)
}

export async function saveViewerFanCardTemplate(body: {
  preferredNickname?: string
  pronunciation?: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  likes?: string
  interactionPreference?: string
  bio?: string
  defaultShowBirthdayPublicly: boolean
  defaultShowCardPublicly: boolean
  syncExistingSubmissions?: boolean
}) {
  const headers = await useBiliAuth().getBiliAuthHeaders()
  return QueryPostAPIWithParams<ViewerFanCardTemplate>(fanCardApi('viewer/template'), undefined, body, 'application/json', headers)
}

export async function getViewerStreamerFanCard(target: string | number) {
  const headers = await useBiliAuth().getBiliAuthHeaders()
  return QueryGetAPI<ViewerStreamerSubmission>(fanCardApi('viewer/streamer'), { target: String(target) }, headers)
}

export async function submitViewerFanCard(body: {
  streamerId: number
  preferredNickname?: string
  pronunciation?: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  showBirthdayPublicly: boolean
  showCardPublicly: boolean
  likes?: string
  interactionPreference?: string
  bio?: string
  saveAsTemplate?: boolean
}) {
  const headers = await useBiliAuth().getBiliAuthHeaders()
  return QueryPostAPIWithParams<ViewerStreamerSubmission>(fanCardApi('viewer/submit'), undefined, body, 'application/json', headers)
}

export async function withdrawViewerFanCard(streamerId: number) {
  const headers = await useBiliAuth().getBiliAuthHeaders()
  return QueryPostAPIWithParams<boolean>(fanCardApi('viewer/withdraw'), { streamerId }, {}, 'application/json', headers)
}

export function getPublicStreamerFanCardConfig(target: string | number) {
  return QueryGetAPI<PublicStreamerFanCardConfig>(fanCardApi('public/config'), { target: String(target) })
}

export function getPublicFanCard(params: { target: string | number; ouid?: string; uid?: number }) {
  return QueryGetAPI<PublicFanCard | null>(fanCardApi('public/card'), {
    target: String(params.target),
    ouid: params.ouid,
    uid: params.uid,
  })
}
