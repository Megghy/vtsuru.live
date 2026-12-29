import type { InjectionKey, Ref } from 'vue'
import { computed, inject, provide, ref } from 'vue'

import { isLoggedIn } from '@/api/account'
import { getApiOrgOrgId } from '@/api/generated/org/org'
import { getUserErrorMessage } from '@/shared/utils/userError'

import type { OrgInfoModel } from '../types'
import { hasOrgPermission, OrgPermissions } from '../types'

export interface OrgContext {
  orgId: Ref<number>
  orgInfo: Ref<OrgInfoModel | null>
  orgName: Ref<string>
  loadingOrgInfo: Ref<boolean>
  orgError: Ref<string | null>
  myRole: Ref<number | null>
  isOrgOwner: Ref<boolean>
  isOrgAdmin: Ref<boolean>
  permissions: Ref<number>
  allowedGroupIds: Ref<number[]>
  hasPermission: (flag: number) => boolean
  canViewRevenue: Ref<boolean>
  canManageOrders: Ref<boolean>
  canManagePoints: Ref<boolean>
  canManageStreamers: Ref<boolean>
  canManageMembers: Ref<boolean>
  canViewAudit: Ref<boolean>
  canManageSchedule: Ref<boolean>
  canManageOrg: Ref<boolean>
  refreshTick: Ref<number>
  loadOrgInfo: () => Promise<boolean>
  reset: () => void
  bumpRefresh: () => void
}

const ORG_CONTEXT_KEY: InjectionKey<OrgContext> = Symbol('org-context')

export function provideOrgContext(orgId: Ref<number>): OrgContext {
  const orgInfo = ref<OrgInfoModel | null>(null)
  const orgName = ref('')
  const loadingOrgInfo = ref(false)
  const orgError = ref<string | null>(null)
  const refreshTick = ref(0)
  let loadSeq = 0

  const myRole = computed(() => orgInfo.value?.role ?? null)
  const isOrgOwner = computed(() => myRole.value === 0)
  const isOrgAdmin = computed(() => myRole.value === 0 || myRole.value === 1)

  const permissions = computed(() => {
    const info = orgInfo.value
    if (!info) return 0
    if (typeof info.permissions === 'number') return info.permissions
    if (info.role === 0 || info.role === 1) return OrgPermissions.All
    return info.canViewRevenue ? OrgPermissions.ViewRevenue : OrgPermissions.None
  })

  const allowedGroupIds = computed(() => orgInfo.value?.allowedGroupIds ?? [])

  function hasPermission(flag: number): boolean {
    return hasOrgPermission(permissions.value, flag)
  }

  const canViewRevenue = computed(() => hasPermission(OrgPermissions.ViewRevenue))
  const canManageOrders = computed(() => hasPermission(OrgPermissions.ManageOrders))
  const canManagePoints = computed(() => hasPermission(OrgPermissions.ManagePoints))
  const canManageStreamers = computed(() => hasPermission(OrgPermissions.ManageStreamers))
  const canManageMembers = computed(() => hasPermission(OrgPermissions.ManageMembers))
  const canViewAudit = computed(() => hasPermission(OrgPermissions.ViewAudit))
  const canManageSchedule = computed(() => hasPermission(OrgPermissions.ManageSchedule))
  const canManageOrg = computed(() => hasPermission(OrgPermissions.ManageOrg))

  function reset() {
    loadSeq += 1
    orgInfo.value = null
    orgName.value = ''
    orgError.value = null
    loadingOrgInfo.value = false
  }

  async function loadOrgInfo(): Promise<boolean> {
    if (!isLoggedIn.value) return false
    const seq = ++loadSeq
    const targetOrgId = orgId.value
    if (!Number.isInteger(targetOrgId) || targetOrgId <= 0) {
      orgInfo.value = null
      orgName.value = ''
      orgError.value = '无效的组织 ID'
      loadingOrgInfo.value = false
      return false
    }
    loadingOrgInfo.value = true
    orgError.value = null
    try {
      const resp = await getApiOrgOrgId(targetOrgId)
      if (seq !== loadSeq || targetOrgId !== orgId.value) return false
      if (resp.code === 200 && resp.data) {
        orgInfo.value = resp.data as OrgInfoModel
        orgName.value = resp.data.name
        return true
      }
      orgInfo.value = null
      orgName.value = ''
      orgError.value = getUserErrorMessage(resp.message, '无法加载组织信息或你不是该组织成员')
      return false
    } catch (err) {
      if (seq !== loadSeq || targetOrgId !== orgId.value) return false
      orgInfo.value = null
      orgName.value = ''
      orgError.value = getUserErrorMessage(err, '加载组织信息失败')
      return false
    } finally {
      if (seq === loadSeq) {
        loadingOrgInfo.value = false
      }
    }
  }

  function bumpRefresh() {
    refreshTick.value += 1
  }

  const ctx: OrgContext = {
    orgId,
    orgInfo,
    orgName,
    loadingOrgInfo,
    orgError,
    myRole,
    isOrgOwner,
    isOrgAdmin,
    permissions,
    allowedGroupIds,
    hasPermission,
    canViewRevenue,
    canManageOrders,
    canManagePoints,
    canManageStreamers,
    canManageMembers,
    canViewAudit,
    canManageSchedule,
    canManageOrg,
    refreshTick,
    loadOrgInfo,
    reset,
    bumpRefresh,
  }
  provide(ORG_CONTEXT_KEY, ctx)
  return ctx
}

export function useOrgContext(): OrgContext {
  const ctx = inject(ORG_CONTEXT_KEY)
  if (!ctx) throw new Error('useOrgContext 必须在 provideOrgContext 之后调用')
  return ctx
}
