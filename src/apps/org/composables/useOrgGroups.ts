import type { InjectionKey } from 'vue'
import { inject, provide, ref } from 'vue'

import { unwrapOk } from '@/api/query'
import { getUserErrorMessage, toast } from '@/shared/utils'

import { createOrgGroup, deleteOrgGroup, getOrgGroups, updateOrgGroup } from '../api'
import type { OrgGroupItem } from '../types'
import type { OrgContext } from './useOrgContext'

export function useOrgGroups(ctx: OrgContext) {
  const groups = ref<OrgGroupItem[]>([])
  const loading = ref(false)
  let loadSeq = 0

  function reset() {
    loadSeq += 1
    groups.value = []
    loading.value = false
  }

  async function load() {
    const targetOrgId = ctx.orgId.value
    if (!targetOrgId) return
    const seq = ++loadSeq
    loading.value = true
    try {
      const data = unwrapOk(await getOrgGroups(targetOrgId), '加载分组失败')
      if (seq !== loadSeq || targetOrgId !== ctx.orgId.value) return
      groups.value = data
    } catch (err) {
      if (seq !== loadSeq || targetOrgId !== ctx.orgId.value) return
      const status = (err as { response?: { status?: number } })?.response?.status
      if (status === 404 || (err instanceof Error && /\b404\b/.test(err.message))) {
        groups.value = []
        return
      }
      toast.error(getUserErrorMessage(err, '加载分组失败'))
    } finally {
      if (seq === loadSeq) {
        loading.value = false
      }
    }
  }

  async function create(payload: { name: string; color?: string; description?: string; sortOrder?: number }) {
    const created = unwrapOk(await createOrgGroup(ctx.orgId.value, payload), '创建分组失败')
    await load()
    return created
  }

  async function update(
    groupId: number,
    payload: { name: string; color?: string; description?: string; sortOrder?: number },
  ) {
    unwrapOk(await updateOrgGroup(ctx.orgId.value, groupId, payload), '更新分组失败')
    await load()
  }

  async function remove(groupId: number) {
    unwrapOk(await deleteOrgGroup(ctx.orgId.value, groupId), '删除分组失败')
    await load()
  }

  function groupNameById(id?: number | null): string | null {
    if (!id) return null
    return groups.value.find((g) => g.id === id)?.name ?? null
  }

  function groupColorById(id?: number | null): string | null {
    if (!id) return null
    return groups.value.find((g) => g.id === id)?.color ?? null
  }

  return { groups, loading, load, reset, create, update, remove, groupNameById, groupColorById }
}

export type OrgGroupsStore = ReturnType<typeof useOrgGroups>

const GROUPS_KEY: InjectionKey<OrgGroupsStore> = Symbol('org-groups')

export function provideOrgGroups(ctx: OrgContext): OrgGroupsStore {
  const store = useOrgGroups(ctx)
  provide(GROUPS_KEY, store)
  return store
}

export function injectOrgGroups(): OrgGroupsStore {
  const store = inject(GROUPS_KEY)
  if (!store) throw new Error('injectOrgGroups 必须在 provideOrgGroups 之后调用')
  return store
}
