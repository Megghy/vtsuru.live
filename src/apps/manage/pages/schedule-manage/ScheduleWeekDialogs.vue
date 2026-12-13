<script setup lang="ts">
import { ref, watch } from 'vue'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/shared/ui/alert-dialog'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader } from '@/shared/ui/card'
import { ColorPicker } from '@/shared/ui/color-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'

import { normalizeColor } from './scheduleWeekModel'
import type { ScheduleWeekDialogsState } from './useScheduleWeekDialogs'
const { dialogs } = defineProps<{ dialogs: ScheduleWeekDialogsState }>()
const {
  showAddModal,
  showCopyModal,
  showUpdateModal,
  showItemTransferModal,
  showBatchAddModal,
  yearOptions,
  weekOptions,
  copyWeekOptions,
  scheduleConflict,
  copyMode,
  selectedScheduleYear,
  selectedScheduleWeek,
  loadLatestScheduleVersion,
  isFetching,
  addSchedule,
  onCopySchedule,
  dayOptions,
  updateScheduleModel,
  selectedDay,
  saveSchedule,
  onOpenItemTransferModal,
  addScheduleItem,
  removeScheduleItem,
  moveScheduleItem,
  itemTransferMode,
  itemTransferTargetDay,
  onConfirmItemTransfer,
  batchAddYear,
  batchAddWeekFrom,
  batchAddWeekTo,
  batchAddDay,
  batchAddItem,
  batchWeekOptions,
  batchDayOptions,
  onBatchAddSchedule,
} = dialogs
const pendingDay = ref('')
const initialDay = ref('')
function daySnapshot() {
  return JSON.stringify(updateScheduleModel.value.days[Number(selectedDay.value)])
}
watch([showUpdateModal, selectedDay, updateScheduleModel], () => {
  if (showUpdateModal.value) initialDay.value = daySnapshot()
}, { flush: 'post' })

function changeDay(day: string) {
  if (day === selectedDay.value) return
  if (daySnapshot() !== initialDay.value) pendingDay.value = day
  else selectedDay.value = day
}
</script>

<template>
  <!-- 添加周程弹窗 -->
  <Dialog v-model:open="showAddModal">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="text-base"> 添加周程 </DialogTitle>
        <DialogDescription class="text-xs"> 选择年份和未安排的周次以创建新的一周行程表。 </DialogDescription>
      </DialogHeader>

      <div class="space-y-3 py-2">
        <FormField label="年份">
          <Select v-model="selectedScheduleYear">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="y in yearOptions"
                :key="y.value"
                :value="y.value"
              >
                {{ y.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="第几周">
          <Select v-model="selectedScheduleWeek">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="w in weekOptions"
                :key="w.value"
                :value="w.value"
                :disabled="w.disabled"
              >
                {{ w.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          @click="showAddModal = false"
        >
          取消
        </Button>
        <Button
          variant="brand"
          :loading="isFetching"
          @click="addSchedule"
        >
          添加
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- 复制周程弹窗 -->
  <Dialog v-model:open="showCopyModal">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="text-base"> 复制周程 </DialogTitle>
        <DialogDescription class="text-xs"> 只复制手工行程，B 站同步预约不受影响。 </DialogDescription>
      </DialogHeader>

      <div class="space-y-3 py-2">
        <Alert
          size="sm"
          v-if="scheduleConflict"
          variant="destructive"
        >
          <AlertDescription class="flex-between">
            <span>源周或目标周已更新，请加载最新版本。</span>
            <Button
              size="xs"
              variant="outline"
              @click="loadLatestScheduleVersion"
            >
              加载最新
            </Button>
          </AlertDescription>
        </Alert>

        <FormField label="目标年份">
          <Select v-model="selectedScheduleYear">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="y in yearOptions"
                :key="y.value"
                :value="y.value"
              >
                {{ y.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="目标周">
          <Select v-model="selectedScheduleWeek">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="w in copyWeekOptions"
                :key="w.value"
                :value="w.value"
              >
                {{ w.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="复制方式">
          <Select v-model="copyMode">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="merge"> 合并（保留目标周已有行程） </SelectItem>
              <SelectItem value="replace"> 替换手工行程 </SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          @click="showCopyModal = false"
        >
          取消
        </Button>
        <Button
          variant="brand"
          :loading="isFetching"
          @click="onCopySchedule"
        >
          确认复制
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- 编辑周程弹窗 -->
  <AlertDialog :open="Boolean(pendingDay)" @update:open="(open) => { if (!open) pendingDay = '' }">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>切换星期？</AlertDialogTitle>
        <AlertDialogDescription>当天的修改尚未保存。切换前请先保存，或继续切换并保留草稿。</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>返回编辑</AlertDialogCancel>
        <AlertDialogAction @click="selectedDay = pendingDay">继续切换</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
  <Dialog v-model:open="showUpdateModal">
    <DialogContent class="sm:max-w-2xl max-h-[90vh] flex flex-col">
      <DialogHeader>
        <DialogTitle class="text-base"> 编辑周程项 </DialogTitle>
        <DialogDescription class="text-xs"> 选择星期并为当天安排标签、活动内容与开播时间。 </DialogDescription>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto space-y-3 py-2 -mx-1 pl-1 pr-2">
        <Alert
          size="sm"
          v-if="scheduleConflict"
          variant="destructive"
        >
          <AlertDescription class="flex-between">
            <span>当前草稿已保留，加载最新版本会替换草稿。</span>
            <Button
              size="xs"
              variant="outline"
              @click="loadLatestScheduleVersion"
            >
              加载最新版本
            </Button>
          </AlertDescription>
        </Alert>

        <div class="flex-between gap-3">
          <div class="flex-1">
            <Select :model-value="selectedDay" :disabled="isFetching" @update:model-value="changeDay(String($event))">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="d in dayOptions"
                  :key="d.value"
                  :value="d.value"
                >
                  {{ d.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            size="xs"
            variant="outline"
            @click="addScheduleItem"
          >
            + 添加行程项
          </Button>
        </div>

        <Separator />

        <!-- 当天行程项列表 -->
        <div class="space-y-3">
          <Card
            v-for="(item, itemIndex) in updateScheduleModel.days[Number(selectedDay)]"
            :key="itemIndex"
            class="border-/60"
            :style="{
              borderLeft: item.tagColor ? `4px solid ${item.tagColor}` : undefined,
            }"
          >
            <CardHeader class="p-3 flex-row items-center justify-between">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-semibold">行程 {{ itemIndex + 1 }}</span>
                <Button
                  v-if="itemIndex > 0"
                  size="icon-xs"
                  variant="ghost"
                  @click="moveScheduleItem(itemIndex, 'up')"
                >
                  ↑
                </Button>
                <Button
                  v-if="itemIndex < updateScheduleModel.days[Number(selectedDay)].length - 1"
                  size="icon-xs"
                  variant="ghost"
                  @click="moveScheduleItem(itemIndex, 'down')"
                >
                  ↓
                </Button>
              </div>

              <div class="flex items-center gap-1">
                <Button
                  size="xs"
                  variant="ghost"
                  @click="onOpenItemTransferModal('copy', itemIndex)"
                >
                  复制
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  @click="onOpenItemTransferModal('move', itemIndex)"
                >
                  移动
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  class="text-destructive hover:bg-destructive/10"
                  @click="removeScheduleItem(itemIndex)"
                >
                  删除
                </Button>
              </div>
            </CardHeader>

            <CardContent class="p-3 space-y-2.5">
              <div class="flex items-center gap-2 flex-wrap">
                <Input
                  size="xs"
                  v-model="item.title"
                  placeholder="事件内容描述"
                  class="flex-1 min-w-[180px]"
                  maxlength="50"
                />
              </div>

              <div class="flex items-center gap-2 flex-wrap">
                <div class="flex items-center gap-1">
                  <span class="text-xs text-muted-foreground">时间:</span>
                  <Input
                    v-model="item.time"
                    type="time"
                    class="w-24"
                  />
                </div>
                <Input
                  size="xs"
                  v-model="item.tag"
                  placeholder="标签名称 (如 杂谈)"
                  class="w-36"
                  maxlength="10"
                />
                <div class="flex items-center gap-1">
                  <span class="text-xs text-muted-foreground">颜色:</span>
                  <ColorPicker
                    :value="normalizeColor(item.tagColor)"
                    :swatches="['#18A058', '#2080F0', '#F0A020', '#D03050', '#9333EA', '#14B8A6']"
                    default-value="#2080F0"
                    :show-alpha="false"
                    :modes="['hex']"
                    size="small"
                    @update:value="(val) => (item.tagColor = normalizeColor(val))"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          @click="showUpdateModal = false"
        >
          取消
        </Button>
        <Button
          variant="brand"
          :loading="isFetching"
          @click="saveSchedule(Number(selectedDay))"
        >
          保存当天
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- 复制/移动跨星期弹窗 -->
  <Dialog v-model:open="showItemTransferModal">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="text-base">
          {{ itemTransferMode === 'copy' ? '复制行程项到其他星期' : '移动行程项到其他星期' }}
        </DialogTitle>
        <DialogDescription class="text-xs">
          {{
            itemTransferMode === 'copy'
              ? '复制会在目标星期新增一条行程项。'
              : '移动会把当前行程项从本星期移到目标星期。'
          }}
        </DialogDescription>
      </DialogHeader>

      <FormField
        label="目标星期"
        class="py-2"
      >
        <Select v-model="itemTransferTargetDay">
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="d in batchDayOptions"
              :key="d.value"
              :value="d.value"
            >
              {{ d.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      <DialogFooter>
        <Button
          variant="outline"
          @click="showItemTransferModal = false"
        >
          取消
        </Button>
        <Button
          variant="brand"
          @click="onConfirmItemTransfer"
        >
          确定
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- 批量添加固定行程弹窗 -->
  <Dialog v-model:open="showBatchAddModal">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle class="text-base"> 批量添加固定行程 </DialogTitle>
        <DialogDescription class="text-xs">
          一次性把同一条行程添加到连续周的同一天（不存在的周程会自动创建）。
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-3 py-2 text-xs">
        <div class="grid grid-cols-2 gap-2">
          <FormField
            label="年份"
            class="min-w-0"
          >
            <Select v-model="batchAddYear">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="y in yearOptions"
                  :key="y.value"
                  :value="y.value"
                >
                  {{ y.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            label="星期"
            class="min-w-0"
          >
            <Select v-model="batchAddDay">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="d in batchDayOptions"
                  :key="d.value"
                  :value="d.value"
                >
                  {{ d.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <FormField label="周范围">
          <div class="flex items-center gap-2">
            <Select v-model="batchAddWeekFrom">
              <SelectTrigger class="flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="w in batchWeekOptions"
                  :key="w.value"
                  :value="w.value"
                >
                  {{ w.label }}
                </SelectItem>
              </SelectContent>
            </Select>
            <span class="text-muted-foreground">至</span>
            <Select v-model="batchAddWeekTo">
              <SelectTrigger class="flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="w in batchWeekOptions"
                  :key="w.value"
                  :value="w.value"
                >
                  {{ w.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </FormField>

        <Separator />

        <div class="space-y-2">
          <div class="flex items-center gap-2">
            <Input
              v-model="batchAddItem.tag"
              placeholder="标签名称"
              class="w-36"
              maxlength="10"
            />
            <Input
              v-model="batchAddItem.title"
              placeholder="事件描述"
              class="flex-1"
              maxlength="50"
            />
          </div>

          <div class="flex items-center gap-3">
            <div class="flex items-center gap-1">
              <span class="text-muted-foreground">时间:</span>
              <Input
                v-model="batchAddItem.time"
                type="time"
                class="w-24"
              />
            </div>
            <div class="flex items-center gap-1">
              <span class="text-muted-foreground">颜色:</span>
              <ColorPicker
                :value="normalizeColor(batchAddItem.tagColor)"
                :swatches="['#18A058', '#2080F0', '#F0A020', '#D03050', '#9333EA', '#14B8A6']"
                default-value="#2080F0"
                :show-alpha="false"
                :modes="['hex']"
                size="small"
                @update:value="(val) => (batchAddItem.tagColor = normalizeColor(val))"
              />
            </div>
          </div>
        </div>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          @click="showBatchAddModal = false"
        >
          取消
        </Button>
        <Button
          variant="brand"
          :loading="isFetching"
          @click="onBatchAddSchedule"
        >
          批量添加
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
