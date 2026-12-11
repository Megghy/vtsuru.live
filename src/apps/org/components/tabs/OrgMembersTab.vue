<script setup lang="ts">
import { ArrowRightLeft, FolderTree, Search, ShieldCheck, SlidersHorizontal, Trash2 } from 'lucide-vue-next'
import { format } from 'date-fns'
import { onMounted, ref, watch } from 'vue'

import { Alert, AlertDescription } from '@/shared/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Spin } from '@/shared/ui/spin'

import { useOrgContext } from '../../composables/useOrgContext'
import { injectOrgGroups } from '../../composables/useOrgGroups'
import { useOrgInvites } from '../../composables/useOrgInvites'
import { useOrgMembers } from '../../composables/useOrgMembers'
import {
  OrgPermissions,
  hasOrgPermission,
  type OrgInviteMemberListItem,
  type OrgMemberItem,
} from '../../types'
import { roleLabel } from '../../utils'
import OrgInviteManager from '../OrgInviteManager.vue'
import OrgUserAvatar from '../OrgUserAvatar.vue'

interface PermissionMeta {
  flag: number
  label: string
  desc: string
}

const PERMISSION_LIST: PermissionMeta[] = [
  { flag: OrgPermissions.ViewRevenue, label: '营收与流水', desc: '查看收入、大航海金额与付费统计' },
  { flag: OrgPermissions.ManageOrders, label: '订单与发货', desc: '查看积分订单、填写快递与处理履约' },
  { flag: OrgPermissions.ManagePoints, label: '积分代管', desc: '配置积分规则、上下架商品与手动调分' },
  { flag: OrgPermissions.ManageStreamers, label: '主播与分组', desc: '邀请/移除主播、维护分组与考核目标' },
  { flag: OrgPermissions.ManageMembers, label: '成员与分权', desc: '邀请/移出成员、配置成员岗位权限' },
  { flag: OrgPermissions.ViewAudit, label: '操作审计', desc: '查看组织操作日志' },
  { flag: OrgPermissions.ManageSchedule, label: '联合日程', desc: '代编辑已授权主播的周日程' },
  { flag: OrgPermissions.ManageOrg, label: '组织设置', desc: '编辑资料、公开展示页与通知推送' },
]

const PRESETS = [
  { key: 'admin', label: '全权总管', perms: OrgPermissions.All },
  { key: 'finance', label: '财务对账', perms: OrgPermissions.ViewRevenue | OrgPermissions.ViewAudit },
  { key: 'shipping', label: '发货专员', perms: OrgPermissions.ManageOrders },
  {
    key: 'operator',
    label: '分组运营',
    perms:
      OrgPermissions.ManageOrders
      | OrgPermissions.ManagePoints
      | OrgPermissions.ManageStreamers
      | OrgPermissions.ManageSchedule,
  },
  { key: 'member', label: '仅查看基础数据', perms: OrgPermissions.None },
] as const

const PRESET_LABEL_MAP: Record<string, string> = {
  admin: '总管',
  finance: '财务',
  shipping: '发货专员',
  operator: '分组运营',
  member: '基础成员',
  custom: '自定义权限',
}

const ctx = useOrgContext()
const { canManageMembers, myRole, orgInfo } = ctx
const groupsStore = injectOrgGroups()
const { loading, error, search, filtered, load, remove, updateRole, updatePermissions, transferOwner }
  = useOrgMembers(ctx)
const invites = useOrgInvites<OrgInviteMemberListItem>(ctx, 'member')

// 权限与分组配置弹窗
const permTarget = ref<OrgMemberItem | null>(null)
const permPreset = ref<string>('custom')
const permMask = ref<number>(0)
const permGroupIds = ref<number[]>([])
const savingPerm = ref(false)

function resolveEffectiveMask(m: OrgMemberItem): number {
  if (typeof m.permissions === 'number') return m.permissions
  if (m.role <= 1) return OrgPermissions.All
  return m.canViewRevenue ? OrgPermissions.ViewRevenue : OrgPermissions.None
}

function activePermLabels(m: OrgMemberItem): string[] {
  const mask = resolveEffectiveMask(m)
  if (mask === OrgPermissions.All) return []
  return PERMISSION_LIST.filter((p) => hasOrgPermission(mask, p.flag)).map((p) => p.label)
}

function openPermissionDialog(m: OrgMemberItem) {
  permTarget.value = m
  permMask.value = resolveEffectiveMask(m)
  permGroupIds.value = [...(m.allowedGroupIds ?? [])]
  const matched = PRESETS.find((p) => p.perms === permMask.value)
  permPreset.value = m.presetKey || matched?.key || 'custom'
}

function applyPreset(key: string) {
  permPreset.value = key
  const found = PRESETS.find((p) => p.key === key)
  if (found) permMask.value = found.perms
}

function togglePermFlag(flag: number, checked: boolean) {
  if (checked) {
    permMask.value = permMask.value | flag
  } else {
    permMask.value = permMask.value & ~flag
  }
  const matched = PRESETS.find((p) => p.perms === permMask.value)
  permPreset.value = matched ? matched.key : 'custom'
}

function toggleGroupScope(groupId: number, checked: boolean) {
  if (checked) {
    if (!permGroupIds.value.includes(groupId)) permGroupIds.value = [...permGroupIds.value, groupId]
  } else {
    permGroupIds.value = permGroupIds.value.filter((id) => id !== groupId)
  }
}

async function savePermissions() {
  if (!permTarget.value) return
  savingPerm.value = true
  try {
    const ok = await updatePermissions(permTarget.value.user.id, {
      permissions: permMask.value,
      presetKey: permPreset.value,
      allowedGroupIds: permGroupIds.value,
    })
    if (ok) permTarget.value = null
  } finally {
    savingPerm.value = false
  }
}

function canEditTarget(m: OrgMemberItem): boolean {
  if (!canManageMembers.value || m.role === 0) return false
  if (myRole.value === 0) return true
  return m.role === 2
}

// 移交所有权
const transferTarget = ref<OrgMemberItem | null>(null)
const transferConfirmInput = ref('')
const transferring = ref(false)

function openTransferDialog(member: OrgMemberItem) {
  transferTarget.value = member
  transferConfirmInput.value = ''
}

async function confirmTransferOwner() {
  if (!transferTarget.value || transferConfirmInput.value.trim() !== transferTarget.value.user.name) return
  transferring.value = true
  try {
    const ok = await transferOwner(transferTarget.value.user.id)
    if (ok) transferTarget.value = null
  } finally {
    transferring.value = false
  }
}

watch(canManageMembers, (can) => {
  if (can && invites.invites.value.length === 0) void invites.load()
})

watch(
  () => ctx.refreshTick.value,
  () => {
    void load()
    if (canManageMembers.value) void invites.load()
  },
)

onMounted(async () => {
  await load()
  if (canManageMembers.value) await invites.load()
})
</script>

<template>
  <div class="space-y-4 text-xs">
    <OrgInviteManager
      v-if="canManageMembers"
      kind="member"
      with-role
      :can-invite-admin="myRole === 0"
      :invites="invites.invites.value"
      :loading="invites.loading.value"
      :creating="invites.creating.value"
      @create="invites.create"
      @refresh="invites.load"
      @revoke="invites.revoke"
    />

    <!-- 工具栏 -->
    <div class="flex-between gap-3 flex-wrap">
      <div class="relative w-60 max-w-full">
        <Input
          v-model="search"
          placeholder="搜索成员名称或 ID"
          class="pl-8"
        />
        <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>
      <span class="text-[11px] text-muted-foreground font-mono tabular-nums">共 {{ filtered.length }} 位成员</span>
    </div>

    <Alert
      v-if="error"
      variant="destructive"
    >
      <AlertDescription class="flex-between gap-2">
        <span>{{ error }}</span>
        <Button
          variant="outline"
          size="xs"
          @click="load"
        >
          重试
        </Button>
      </AlertDescription>
    </Alert>

    <div
      v-else-if="loading && filtered.length === 0"
      class="py-12 flex-center"
    >
      <Spin />
    </div>

    <div
      v-else-if="filtered.length === 0"
      class="py-10"
    >
      <Empty description="暂无匹配成员" />
    </div>

    <!-- 成员列表 -->
    <Card
      v-else
      class="overflow-hidden"
    >
      <CardContent class="p-0">
        <div class="divide-y divide-border/60">
          <div
            v-for="m in filtered"
            :key="m.user.id"
            class="p-3.5 flex-between gap-3 flex-wrap hover:bg-muted/30 transition-colors"
          >
            <div class="flex items-start gap-3 min-w-0 flex-1">
              <OrgUserAvatar
                :face-url="m.user.faceUrl"
                :size="38"
              />

              <div class="min-w-0 flex flex-col gap-1">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <strong class="font-medium text-foreground text-sm truncate">{{ m.user.name }}</strong>
                  <Badge
                    variant="outline"
                    size="xs"
                    :class="
                      m.role === 0
                        ? 'text-primary border-primary/40 bg-primary/10'
                        : m.role === 1
                          ? 'text-sky-600 border-sky-500/30 bg-sky-500/10'
                          : 'text-muted-foreground border-border/60'
                    "
                  >
                    {{ roleLabel(m.role) }}
                  </Badge>
                  <Badge
                    v-if="m.role !== 0 && m.presetKey && PRESET_LABEL_MAP[m.presetKey]"
                    variant="secondary"
                    size="xs"
                    class="gap-1"
                  >
                    <ShieldCheck class="size-3" />
                    {{ PRESET_LABEL_MAP[m.presetKey] }}
                  </Badge>
                  <Badge
                    v-if="m.allowedGroupIds && m.allowedGroupIds.length > 0"
                    variant="outline"
                    size="xs"
                    class="gap-1 text-amber-600 border-amber-500/30"
                  >
                    <FolderTree class="size-3" />
                    限 {{ m.allowedGroupIds.map((id) => groupsStore.groupNameById(id) || `#${id}`).join(' / ') }}
                  </Badge>
                </div>

                <div
                  v-if="m.role !== 0 && activePermLabels(m).length > 0"
                  class="flex items-center gap-1 flex-wrap"
                >
                  <Badge
                    v-for="label in activePermLabels(m)"
                    :key="label"
                    variant="outline"
                    size="xs"
                    class="text-muted-foreground font-normal"
                  >
                    {{ label }}
                  </Badge>
                </div>

                <div class="text-[11px] text-muted-foreground font-mono tabular-nums">
                  ID: {{ m.user.id }} · 加入于 {{ format(m.joinedAt, 'yyyy-MM-dd') }}
                </div>
              </div>
            </div>

            <div class="flex items-center gap-2 shrink-0 flex-wrap">
              <Button
                v-if="canEditTarget(m)"
                size="xs"
                variant="outline"
                class="gap-1"
                @click="openPermissionDialog(m)"
              >
                <SlidersHorizontal class="size-3" />
                权限与分组
              </Button>

              <template v-if="myRole === 0 && m.role !== 0 && m.user.id !== orgInfo?.ownerUserId">
                <Select
                  :model-value="String(m.role)"
                  @update:model-value="updateRole(m.user.id, Number($event))"
                >
                  <SelectTrigger class="w-26">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Admin</SelectItem>
                    <SelectItem value="2">Member</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  size="xs"
                  variant="outline"
                  class="text-amber-600 border-amber-500/30 hover:bg-amber-500/10 gap-1"
                  @click="openTransferDialog(m)"
                >
                  <ArrowRightLeft class="size-3" />
                  移交所有权
                </Button>
              </template>

              <Popconfirm
                v-if="canManageMembers && myRole != null && m.role > myRole"
                :title="`确定要将「${m.user.name}」移出组织吗？若其为签约主播，授权也将同步解除。`"
                positive-text="确认移出"
                negative-text="取消"
                @positive-click="() => remove(m.user.id)"
              >
                <template #trigger>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    class="rounded-full text-destructive hover:bg-destructive/10"
                    aria-label="移出成员"
                  >
                    <Trash2 class="size-3.5" />
                  </Button>
                </template>
              </Popconfirm>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- 细粒度权限与分组范围弹窗 -->
    <Dialog
      :open="!!permTarget"
      @update:open="(v) => { if (!v) permTarget = null }"
    >
      <DialogContent class="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>权限与分组范围 · {{ permTarget?.user.name }}</DialogTitle>
        </DialogHeader>

        <div class="space-y-4 py-1 text-xs">
          <FormField label="快速岗位预设">
            <div class="flex items-center gap-1.5 flex-wrap">
              <Button
                v-for="preset in PRESETS"
                :key="preset.key"
                size="xs"
                :variant="permPreset === preset.key ? 'default' : 'outline'"
                @click="applyPreset(preset.key)"
              >
                {{ preset.label }}
              </Button>
            </div>
          </FormField>

          <FormField label="功能权限项">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label
                v-for="item in PERMISSION_LIST"
                :key="item.flag"
                class="flex items-start gap-2.5 p-2.5 rounded-md border border-border/70 bg-muted/15 hover:bg-muted/35 transition-colors cursor-pointer"
              >
                <Checkbox
                  :checked="hasOrgPermission(permMask, item.flag)"
                  class="mt-0.5"
                  @update:checked="(val) => togglePermFlag(item.flag, val)"
                />
                <div class="min-w-0 space-y-0.5">
                  <div class="font-medium text-foreground">{{ item.label }}</div>
                  <div class="text-[11px] text-muted-foreground leading-snug">{{ item.desc }}</div>
                </div>
              </label>
            </div>
          </FormField>

          <FormField
            label="可见主播分组范围"
            description="不勾选任何分组时默认可访问组织内全部主播；勾选后仅能查看和管理所选分组的主播数据与订单。"
          >
            <div
              v-if="groupsStore.groups.value.length === 0"
              class="text-[11px] text-muted-foreground py-2"
            >
              当前尚未创建主播分组，默认可访问全部主播。可在「主播管理」中先建立分组。
            </div>
            <div
              v-else
              class="flex items-center gap-2 flex-wrap"
            >
              <label
                v-for="g in groupsStore.groups.value"
                :key="g.id"
                class="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-border/70 bg-background hover:bg-muted/40 cursor-pointer"
              >
                <Checkbox
                  :checked="permGroupIds.includes(g.id)"
                  @update:checked="(val) => toggleGroupScope(g.id, val)"
                />
                <span
                  class="size-2 rounded-full"
                  :style="{ backgroundColor: g.color || '#6366f1' }"
                />
                <span>{{ g.name }}</span>
              </label>
            </div>
          </FormField>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="permTarget = null"
          >
            取消
          </Button>
          <Button
            :loading="savingPerm"
            @click="savePermissions"
          >
            保存权限
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 移交所有权强确认弹窗 -->
    <AlertDialog
      :open="!!transferTarget"
      @update:open="(v) => { if (!v) transferTarget = null }"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>确认移交组织所有权？</AlertDialogTitle>
          <AlertDialogDescription>
            你将把组织所有权移交给
            <strong class="text-foreground">{{ transferTarget?.user.name }}</strong>
            ，移交后你的角色将变更为 Admin。请输入对方用户名以确认。
          </AlertDialogDescription>
        </AlertDialogHeader>

        <FormField label="输入目标成员用户名确认">
          <Input
            v-model="transferConfirmInput"
            :placeholder="transferTarget?.user.name || ''"
          />
        </FormField>

        <AlertDialogFooter>
          <AlertDialogCancel :disabled="transferring">取消</AlertDialogCancel>
          <AlertDialogAction
            class="bg-amber-600 text-white hover:bg-amber-700"
            :disabled="transferring || transferConfirmInput.trim() !== transferTarget?.user.name"
            @click="confirmTransferOwner"
          >
            {{ transferring ? '移交中...' : '确认移交' }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
