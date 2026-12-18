import { computed, watch } from 'vue'
import { useRoute, useRouter, type RouteMeta } from 'vue-router'

import { useAccount } from '@/api/account'
import type { ResponseAccountInfo } from '@/api/generated/model'
import { usePersistedStorage } from '@/shared/storage/persist'
import { MANAGE_WORKSPACE_STATE_STORAGE_KEY } from '@/shared/storage/persistKeys'

export type ManageWorkspace = NonNullable<RouteMeta['workspace']>

export interface PersistedManageWorkspaceState {
  accountId: number
  workspace?: ManageWorkspace
  routes: Partial<Record<ManageWorkspace, string>>
}

export const WORKSPACE_LABELS: Record<ManageWorkspace, string> = {
  streamer: '主播后台',
  user: '用户中心',
}

const DEFAULT_ROUTES: Record<ManageWorkspace, string> = {
  streamer: '/manage',
  user: '/manage/user/points',
}

export function isAudienceOnlyAccount(account?: Partial<ResponseAccountInfo> | null): boolean {
  if (!account?.id || account.isDemo || account.isBiliVerified) return false
  return Boolean(account.biliUserAuthInfo?.id || account.isBiliAuthed)
}

export function resolveDefaultWorkspace(account?: Partial<ResponseAccountInfo> | null): ManageWorkspace {
  return isAudienceOnlyAccount(account) ? 'user' : 'streamer'
}

function workspaceOf(path: { meta: RouteMeta }): ManageWorkspace {
  return path.meta.workspace === 'user' ? 'user' : 'streamer'
}

function isManagePath(path: string) {
  return path === '/manage' || path.startsWith('/manage/')
}

export function useManageWorkspace() {
  const route = useRoute()
  const router = useRouter()
  const accountInfo = useAccount()
  const workspaceState = usePersistedStorage<PersistedManageWorkspaceState>(
    MANAGE_WORKSPACE_STATE_STORAGE_KEY,
    { accountId: 0, routes: {} },
    { writeDefaults: false },
  )

  const workspace = computed<ManageWorkspace>(() => workspaceOf(route))
  const activeAccountState = computed<PersistedManageWorkspaceState | null>(() => {
    const accountId = accountInfo.value.id
    if (!accountId || workspaceState.value.accountId !== accountId) return null
    return workspaceState.value
  })
  const lastWorkspace = computed<ManageWorkspace>(() => {
    const saved = activeAccountState.value?.workspace
    if (saved === 'user' || saved === 'streamer') {
      return saved
    }
    return resolveDefaultWorkspace(accountInfo.value)
  })

  watch(
    () => [workspace.value, route.fullPath, accountInfo.value.id] as const,
    ([currentWorkspace, fullPath, accountId]) => {
      if (!accountId || !isManagePath(route.path)) return
      // 纯观众进入 /manage 会被 ManageLayout 自动重定向至用户中心，跳过该过渡帧避免污染偏好
      if (
        currentWorkspace === 'streamer' &&
        route.name === 'manage-index' &&
        route.query.action !== 'bind-bili' &&
        isAudienceOnlyAccount(accountInfo.value)
      ) {
        return
      }
      const url = new URL(fullPath, window.location.origin)
      url.hash = ''
      url.searchParams.delete('auth')
      url.searchParams.delete('token')
      url.searchParams.delete('fromStreamerAutoRedirect')
      const baseRoutes = workspaceState.value.accountId === accountId ? workspaceState.value.routes : {}
      workspaceState.value = {
        accountId,
        workspace: currentWorkspace,
        routes: { ...baseRoutes, [currentWorkspace]: `${url.pathname}${url.search}` },
      }
    },
    { immediate: true },
  )

  function setPreferredWorkspace(target: ManageWorkspace, targetAccountId = accountInfo.value.id) {
    if (!targetAccountId) return
    const baseRoutes = workspaceState.value.accountId === targetAccountId ? workspaceState.value.routes : {}
    workspaceState.value = {
      accountId: targetAccountId,
      workspace: target,
      routes: { ...baseRoutes },
    }
  }

  function pathFor(target: ManageWorkspace) {
    const savedPath = activeAccountState.value?.routes?.[target]
    const destination = savedPath ? router.resolve(savedPath) : undefined
    const destinationWorkspace = destination ? workspaceOf(destination) : undefined
    return destination && destinationWorkspace === target ? destination.fullPath : DEFAULT_ROUTES[target]
  }

  async function switchWorkspace(target: ManageWorkspace) {
    if (target === workspace.value && isManagePath(route.path)) return
    await router.push(pathFor(target))
  }

  function enterLastWorkspace() {
    return router.push(pathFor(lastWorkspace.value))
  }

  return { workspace, lastWorkspace, setPreferredWorkspace, switchWorkspace, enterLastWorkspace }
}
