<script setup lang="ts">
import { FolderPlus, Pencil, Radio, Search, SlidersHorizontal, Tag, Target, Trash2 } from 'lucide-vue-next'
import { format } from 'date-fns'
import { computed, onMounted, ref, watch } from 'vue'

import { useFollowingStates } from '@/api/following'
import FollowButton from '@/domains/auth/FollowButton.vue'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Spin } from '@/shared/ui/spin'
import { Switch } from '@/shared/ui/switch'
import { Textarea } from '@/shared/ui/textarea'
import { toast } from '@/shared/utils'

import { useOrgContext } from '../../composables/useOrgContext'
import { injectOrgGroups } from '../../composables/useOrgGroups'
import { useOrgInvites } from '../../composables/useOrgInvites'
import { injectOrgStreamers, useStreamerDetail } from '../../composables/useOrgStreamers'
import type { OrgGroupItem, OrgInviteStreamerListItem, OrgStreamerItem } from '../../types'
import { formatMinutes, streamerStatusBadgeClass, streamerStatusLabel } from '../../utils'
import OrgInviteManager from '../OrgInviteManager.vue'
import OrgStreamerDetailDrawer from '../OrgStreamerDetailDrawer.vue'
import OrgUserAvatar from '../OrgUserAvatar.vue'

const GROUP_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444', '#14b8a6']

const ctx = useOrgContext()
const { canManageStreamers } = ctx
const groupsStore = injectOrgGroups()
const { streamers, loading, error, includeAll, search, groupFilter, filtered, load, updateConfig, remove }
  = injectOrgStreamers()
const follows = useFollowingStates(() => filtered.value.map((s) => s.streamer.id))
const invites = useOrgInvites<OrgInviteStreamerListItem>(ctx, 'streamer')
const detail = useStreamerDetail(ctx)

const ungroupedCount = computed(() => streamers.value.filter((s) => !s.groupId).length)

// 分组新建/编辑弹窗
const showGroupModal = ref(false)
const editingGroup = ref<OrgGroupItem | null>(null)
const groupName = ref('')
const groupColor = ref(GROUP_COLORS[0])
const groupDesc = ref('')
const savingGroup = ref(false)

function openCreateGroup() {
  editingGroup.value = null
  groupName.value = ''
  groupColor.value = GROUP_COLORS[groupsStore.groups.value.length % GROUP_COLORS.length]
  groupDesc.value = ''
  showGroupModal.value = true
}

function openEditGroup(group: OrgGroupItem) {
  editingGroup.value = group
  groupName.value = group.name
  groupColor.value = group.color || GROUP_COLORS[0]
  groupDesc.value = group.description || ''
  showGroupModal.value = true
}

async function saveGroup() {
  const name = groupName.value.trim()
  if (!name) {
    toast.warning('请输入分组名称')
    return
  }
  savingGroup.value = true
  try {
    if (editingGroup.value) {
      await groupsStore.update(editingGroup.value.id, {
        name,
        color: groupColor.value,
        description: groupDesc.value.trim() || undefined,
      })
      toast.success('分组已更新')
    } else {
      await groupsStore.create({
        name,
        color: groupColor.value,
        description: groupDesc.value.trim() || undefined,
      })
      toast.success('分组已创建')
    }
    showGroupModal.value = false
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '保存分组失败')
  } finally {
    savingGroup.value = false
  }
}

async function handleDeleteGroup(group: OrgGroupItem) {
  try {
    await groupsStore.remove(group.id)
    if (groupFilter.value === String(group.id)) groupFilter.value = 'all'
    toast.success(`已删除分组「${group.name}」`)
    await load()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '删除分组失败')
  }
}

// 主播分组/考核目标配置弹窗
const configTarget = ref<OrgStreamerItem | null>(null)
const cfgGroupId = ref<string>('none')
const cfgTags = ref('')
const cfgTargetDays = ref<number>(0)
const cfgTargetHours = ref<number>(0)
const cfgNote = ref('')
const savingCfg = ref(false)

function openConfigModal(item: OrgStreamerItem) {
  configTarget.value = item
  cfgGroupId.value = item.groupId ? String(item.groupId) : 'none'
  cfgTags.value = item.tags || ''
  cfgTargetDays.value = item.monthlyTargetDays ?? 0
  cfgTargetHours.value = item.monthlyTargetMinutes ? Math.round((item.monthlyTargetMinutes / 60) * 10) / 10 : 0
  cfgNote.value = item.note || ''
}

async function saveStreamerConfig() {
  if (!configTarget.value) return
  savingCfg.value = true
  try {
    const clearGroup = cfgGroupId.value === 'none'
    await updateConfig({
      targetStreamerUserId: configTarget.value.streamer.id,
      groupId: clearGroup ? undefined : Number(cfgGroupId.value),
      clearGroup,
      tags: cfgTags.value.trim(),
      monthlyTargetDays: cfgTargetDays.value > 0 ? Math.round(cfgTargetDays.value) : 0,
      monthlyTargetMinutes: cfgTargetHours.value > 0 ? Math.round(cfgTargetHours.value * 60) : 0,
      note: cfgNote.value.trim(),
    })
    configTarget.value = null
    await groupsStore.load()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '保存主播配置失败')
  } finally {
    savingCfg.value = false
  }
}

function parseTags(raw?: string | null): string[] {
  if (!raw) return []
  return raw
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6)
}

watch(canManageStreamers, (can) => {
  if (can && invites.invites.value.length === 0) void invites.load()
})

watch(
  () => ctx.refreshTick.value,
  () => {
    void load()
    void groupsStore.load()
    if (canManageStreamers.value) void invites.load()
  },
)

onMounted(() => {
  if (canManageStreamers.value) void invites.load()
})

async function onSaved() {
  await load()
}
</script>

<template>
  <div class="space-y-4 text-xs">
    <OrgInviteManager
      v-if="canManageStreamers"
      kind="streamer"
      :invites="invites.invites.value"
      :loading="invites.loading.value"
      :creating="invites.creating.value"
      @create="invites.create"
      @refresh="invites.load"
      @revoke="invites.revoke"
    />

    <!-- 分组筛选与管理条 -->
    <div class="p-2.5 rounded-lg border border-border/80 bg-card flex items-center justify-between gap-2 flex-wrap">
      <div class="flex items-center gap-1.5 flex-wrap">
        <Button
          size="xs"
          :variant="groupFilter === 'all' ? 'default' : 'outline'"
          @click="groupFilter = 'all'"
        >
          全部 ({{ streamers.length }})
        </Button>

        <Button
          size="xs"
          :variant="groupFilter === 'ungrouped' ? 'default' : 'outline'"
          @click="groupFilter = 'ungrouped'"
        >
          未分组 ({{ ungroupedCount }})
        </Button>

        <div
          v-for="g in groupsStore.groups.value"
          :key="g.id"
          class="inline-flex items-center rounded-md border border-border/70 bg-background overflow-hidden"
          :class="groupFilter === String(g.id) ? 'border-primary bg-primary/10' : ''"
        >
          <button
            type="button"
            class="px-2 py-1 text-xs inline-flex items-center gap-1.5 cursor-pointer bg-transparent border-0"
            :class="groupFilter === String(g.id) ? 'text-primary font-medium' : 'text-foreground hover:bg-muted/60'"
            @click="groupFilter = String(g.id)"
          >
            <span
              class="size-2 rounded-full shrink-0"
              :style="{ backgroundColor: g.color || '#6366f1' }"
            />
            <span>{{ g.name }}</span>
            <span class="text-[11px] text-muted-foreground font-mono tabular-nums">
              {{ g.streamerCount ?? 0 }}
            </span>
          </button>

          <template v-if="canManageStreamers">
            <button
              type="button"
              class="px-1.5 py-1 text-muted-foreground hover:text-foreground hover:bg-muted/60 cursor-pointer bg-transparent border-0 border-l border-border/60"
              aria-label="编辑分组"
              @click="openEditGroup(g)"
            >
              <Pencil class="size-3" />
            </button>
            <Popconfirm
              :title="`确定删除分组「${g.name}」吗？该分组下的主播将变为未分组。`"
              positive-text="确认删除"
              negative-text="取消"
              @positive-click="handleDeleteGroup(g)"
            >
              <template #trigger>
                <button
                  type="button"
                  class="px-1.5 py-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer bg-transparent border-0 border-l border-border/60"
                  aria-label="删除分组"
                >
                  <Trash2 class="size-3" />
                </button>
              </template>
            </Popconfirm>
          </template>
        </div>
      </div>

      <Button
        v-if="canManageStreamers"
        size="xs"
        variant="outline"
        class="gap-1 shrink-0"
        @click="openCreateGroup"
      >
        <FolderPlus class="size-3.5" />
        新建分组
      </Button>
    </div>

    <!-- 搜索与开关 -->
    <div class="flex-between gap-3 flex-wrap">
      <div class="relative w-64 max-w-full">
        <Input
          v-model="search"
          placeholder="搜索主播名称、ID、标签或备注"
          class="pl-8"
        />
        <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      <SettingRow
        v-if="canManageStreamers"
        title="包含非授权状态"
        variant="none"
        class="gap-2"
      >
        <Switch v-model:checked="includeAll" />
      </SettingRow>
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
      <Empty description="暂无匹配主播" />
    </div>

    <!-- 主播列表 -->
    <Card
      v-else
      class="overflow-hidden"
    >
      <CardContent class="p-0">
        <div class="divide-y divide-border/60">
          <div
            v-for="s in filtered"
            :key="s.streamer.id"
            class="p-3.5 flex-between gap-3 flex-wrap hover:bg-muted/30 transition-colors cursor-pointer select-none"
            @click="detail.open(s.streamer.id)"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div @click.stop>
                <FollowButton
                  :user-id="s.streamer.id"
                  :following="follows.states.value[s.streamer.id]?.isFollowing"
                  @changed="follows.refresh"
                />
              </div>

              <OrgUserAvatar
                :face-url="s.streamer.faceUrl"
                :size="40"
              />

              <div class="min-w-0 flex flex-col gap-1">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <strong class="font-medium text-foreground text-sm truncate">{{ s.streamer.name }}</strong>
                  <Badge
                    v-if="s.isLiving"
                    variant="outline"
                    size="xs"
                    class="text-emerald-600 border-emerald-500/40 bg-emerald-500/10 gap-1"
                  >
                    <Radio class="size-2.5 animate-pulse" />
                    在播
                  </Badge>
                  <Badge
                    v-if="groupsStore.groupNameById(s.groupId)"
                    variant="outline"
                    size="xs"
                    class="gap-1"
                  >
                    <span
                      class="size-1.5 rounded-full"
                      :style="{ backgroundColor: groupsStore.groupColorById(s.groupId) || '#6366f1' }"
                    />
                    {{ groupsStore.groupNameById(s.groupId) }}
                  </Badge>
                  <Badge
                    variant="outline"
                    size="xs"
                    :class="streamerStatusBadgeClass(s.status)"
                  >
                    {{ streamerStatusLabel(s.status) }}
                  </Badge>
                  <Badge
                    variant="outline"
                    size="xs"
                    :class="
                      s.streamer.isBiliAuthed
                        ? 'text-emerald-600 border-emerald-500/30'
                        : 'text-muted-foreground border-border/60'
                    "
                  >
                    {{ s.streamer.isBiliAuthed ? '已绑定 B 站' : '未绑定' }}
                  </Badge>
                  <Badge
                    v-if="s.status === 1 && s.allowPointManage === false"
                    variant="outline"
                    size="xs"
                    class="text-muted-foreground"
                  >
                    仅直播数据
                  </Badge>
                  <Badge
                    v-if="s.status === 1 && s.allowScheduleManage"
                    variant="secondary"
                    size="xs"
                  >
                    日程已授权
                  </Badge>
                </div>

                <div class="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
                  <span class="font-mono tabular-nums">ID: {{ s.streamer.id }}</span>
                  <span
                    v-if="s.monthlyTargetDays || s.monthlyTargetMinutes"
                    class="inline-flex items-center gap-1 font-mono tabular-nums text-foreground/80"
                  >
                    <Target class="size-3 text-primary" />
                    目标
                    <template v-if="s.monthlyTargetDays">{{ s.monthlyTargetDays }}天</template>
                    <template v-if="s.monthlyTargetDays && s.monthlyTargetMinutes"> / </template>
                    <template v-if="s.monthlyTargetMinutes">{{ formatMinutes(s.monthlyTargetMinutes) }}</template>
                  </span>
                  <template
                    v-for="tag in parseTags(s.tags)"
                    :key="tag"
                  >
                    <Badge
                      variant="secondary"
                      size="xs"
                      class="gap-0.5 font-normal"
                    >
                      <Tag class="size-2.5" />
                      {{ tag }}
                    </Badge>
                  </template>
                  <span
                    v-if="s.note"
                    class="truncate max-w-xs"
                  >
                    · {{ s.note }}
                  </span>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <div class="text-[11px] text-muted-foreground font-mono tabular-nums text-right space-y-0.5 mr-1">
                <div>加入: {{ format(s.addedAt, 'yyyy-MM-dd') }}</div>
                <div v-if="s.respondedAt">响应: {{ format(s.respondedAt, 'yyyy-MM-dd') }}</div>
              </div>

              <div
                v-if="canManageStreamers"
                class="flex items-center gap-1"
                @click.stop
              >
                <Button
                  size="xs"
                  variant="outline"
                  class="gap-1"
                  @click="openConfigModal(s)"
                >
                  <SlidersHorizontal class="size-3" />
                  配置
                </Button>

                <Popconfirm
                  v-if="s.status === 1"
                  :title="`确定解除主播「${s.streamer.name}」的绑定吗？解除后如需恢复须重新发起邀请。`"
                  positive-text="确认移除"
                  negative-text="取消"
                  @positive-click="remove(s.streamer.id)"
                >
                  <template #trigger>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      class="rounded-full text-destructive hover:bg-destructive/10"
                      aria-label="移除主播"
                    >
                      <Trash2 class="size-3.5" />
                    </Button>
                  </template>
                </Popconfirm>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  </div>

  <!-- 新建/编辑分组弹窗 -->
  <Dialog v-model:open="showGroupModal">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ editingGroup ? '编辑主播分组' : '新建主播分组' }}</DialogTitle>
      </DialogHeader>
      <div class="space-y-3 py-1">
        <FormField
          label="分组名称"
          required
        >
          <Input
            v-model="groupName"
            placeholder="例如：一期生、游戏组、声优组"
            maxlength="40"
          />
        </FormField>

        <FormField label="标识色">
          <div class="flex items-center gap-2 flex-wrap">
            <button
              v-for="color in GROUP_COLORS"
              :key="color"
              type="button"
              class="size-6 rounded-full border-2 transition-transform cursor-pointer"
              :class="groupColor === color ? 'border-foreground scale-110' : 'border-transparent'"
              :style="{ backgroundColor: color }"
              :aria-label="`选择颜色 ${color}`"
              @click="groupColor = color"
            />
          </div>
        </FormField>

        <FormField label="分组说明">
          <Textarea
            v-model="groupDesc"
            :rows="2"
            placeholder="选填，用于标注分管范围或排班说明"
            maxlength="200"
          />
        </FormField>
      </div>
      <DialogFooter>
        <Button
          variant="outline"
          @click="showGroupModal = false"
        >
          取消
        </Button>
        <Button
          :loading="savingGroup"
          @click="saveGroup"
        >
          保存
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- 主播分组与考核目标弹窗 -->
  <Dialog
    :open="!!configTarget"
    @update:open="(v) => { if (!v) configTarget = null }"
  >
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>主播配置 · {{ configTarget?.streamer.name }}</DialogTitle>
      </DialogHeader>
      <div class="space-y-3 py-1">
        <FormField label="所属分组">
          <Select v-model="cfgGroupId">
            <SelectTrigger>
              <SelectValue placeholder="选择分组" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">未分组</SelectItem>
              <SelectItem
                v-for="g in groupsStore.groups.value"
                :key="g.id"
                :value="String(g.id)"
              >
                {{ g.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <div class="grid grid-cols-2 gap-3">
          <FormField
            label="月目标有效天数"
            description="填 0 表示不考核"
          >
            <NumberField
              v-model="cfgTargetDays"
              :min="0"
              :max="31"
              :step="1"
            />
          </FormField>

          <FormField
            label="月目标时长（小时）"
            description="填 0 表示不考核"
          >
            <NumberField
              v-model="cfgTargetHours"
              :min="0"
              :max="744"
              :step="5"
            />
          </FormField>
        </div>

        <FormField
          label="标签"
          description="多个标签用逗号或空格分隔，将用于筛选与公开页展示"
        >
          <Input
            v-model="cfgTags"
            placeholder="例如：歌势, 杂谈, 一期生"
            maxlength="120"
          />
        </FormField>

        <FormField label="内部备注">
          <Textarea
            v-model="cfgNote"
            :rows="2"
            placeholder="运营内部备忘，不对观众公开"
            maxlength="300"
          />
        </FormField>
      </div>
      <DialogFooter>
        <Button
          variant="outline"
          @click="configTarget = null"
        >
          取消
        </Button>
        <Button
          :loading="savingCfg"
          @click="saveStreamerConfig"
        >
          保存配置
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <OrgStreamerDetailDrawer
    :detail="detail"
    @saved="onSaved"
  />
</template>
