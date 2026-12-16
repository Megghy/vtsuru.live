<script setup lang="ts">
import { EyeOff, RotateCcw, Search } from 'lucide-vue-next'
import { computed, ref, toRef } from 'vue'

import type { ResponseAccountInfo } from '@/api/generated/model'
import {
  type ManageNavItem,
  useManageNavigation,
} from '@/apps/manage/composables/useManageNavigation'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { SettingRow } from '@/shared/ui/setting-row'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/ui/sheet'
import { useMessage } from '@/shared/utils'

const props = defineProps<{
  accountInfo: ResponseAccountInfo
}>()

const open = defineModel<boolean>('open', { default: false })

const message = useMessage()
const searchKeyword = ref('')

const {
  siderStreamerGroups,
  isHidden,
  setItemHidden,
  setItemsHidden,
  resetHidden,
} = useManageNavigation(toRef(props, 'accountInfo'))

const enabledFunctionSet = computed(
  () => new Set(props.accountInfo.settings?.enableFunctions ?? []),
)

const allSiderItems = computed(() =>
  siderStreamerGroups.value.flatMap((group) => group.items),
)

const hiddenCount = computed(
  () => allSiderItems.value.filter((item) => isHidden(item.key)).length,
)

const unhiddenDisabledFunctionKeys = computed(() =>
  allSiderItems.value
    .filter(
      (item) =>
        item.functionType !== undefined &&
        !item.lockVisible &&
        !enabledFunctionSet.value.has(item.functionType) &&
        !isHidden(item.key),
    )
    .map((item) => item.key),
)

const filteredGroups = computed(() => {
  const keyword = searchKeyword.value.trim().toLowerCase()
  if (!keyword) return siderStreamerGroups.value
  return siderStreamerGroups.value
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.label.toLowerCase().includes(keyword) ||
          (item.description?.toLowerCase().includes(keyword) ?? false),
      ),
    }))
    .filter((group) => group.items.length > 0)
})

function isFunctionNotEnabled(item: ManageNavItem): boolean {
  return (
    item.functionType !== undefined &&
    !enabledFunctionSet.value.has(item.functionType)
  )
}

function getGroupToggleableKeys(items: ManageNavItem[]): string[] {
  return items.filter((item) => !item.lockVisible).map((item) => item.key)
}

function isGroupAllHidden(items: ManageNavItem[]): boolean {
  const keys = getGroupToggleableKeys(items)
  return keys.length > 0 && keys.every((key) => isHidden(key))
}

function getGroupVisibleCount(items: ManageNavItem[]): number {
  return items.filter((item) => !isHidden(item.key)).length
}

function toggleGroupVisibility(items: ManageNavItem[]) {
  const keys = getGroupToggleableKeys(items)
  if (keys.length === 0) return
  setItemsHidden(keys, !isGroupAllHidden(items))
}

function hideDisabledFunctions() {
  const keys = unhiddenDisabledFunctionKeys.value
  if (keys.length === 0) return
  setItemsHidden(keys, true)
  message.success(`已隐藏 ${keys.length} 个未开启的功能栏目`)
}

function handleResetHidden() {
  resetHidden()
  message.success('已恢复显示全部侧栏栏目')
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      side="left"
      class="w-full sm:max-w-md p-0 flex flex-col gap-0 overflow-hidden"
    >
      <SheetHeader class="px-4 pt-4 pb-3 border-b border-border/70 space-y-1">
        <div class="flex items-center gap-2 pr-7">
          <SheetTitle class="text-sm font-semibold">自定义侧栏</SheetTitle>
          <Badge
            size="sm"
            variant="secondary"
            class="tabular-nums"
          >
            已隐藏 {{ hiddenCount }} / {{ allSiderItems.length }}
          </Badge>
        </div>
        <SheetDescription class="text-xs">
          隐藏不常用的栏目后，仍可从侧栏底部「更多」或 Ctrl+K 搜索进入。
        </SheetDescription>
      </SheetHeader>

      <div class="px-4 py-3 border-b border-border/70 space-y-2">
        <div class="relative">
          <Search
            class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <Input
            v-model="searchKeyword"
            placeholder="搜索栏目名称或说明..."
            class="pl-8"
          />
        </div>

        <div class="flex items-center justify-between gap-2 flex-wrap">
          <Button
            size="xs"
            variant="outline"
            :disabled="unhiddenDisabledFunctionKeys.length === 0"
            @click="hideDisabledFunctions"
          >
            <EyeOff class="size-3.5" />
            隐藏未开启功能
            <span
              v-if="unhiddenDisabledFunctionKeys.length > 0"
              class="text-muted-foreground tabular-nums"
            >
              ({{ unhiddenDisabledFunctionKeys.length }})
            </span>
          </Button>

          <Button
            v-if="hiddenCount > 0"
            size="xs"
            variant="ghost"
            class="text-muted-foreground hover:text-foreground"
            @click="handleResetHidden"
          >
            <RotateCcw class="size-3.5" />
            恢复默认
          </Button>
        </div>
      </div>

      <ScrollArea class="flex-1 min-h-0 min-w-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
        <div class="p-4 space-y-4">
          <template v-if="filteredGroups.length > 0">
            <div
              v-for="group in filteredGroups"
              :key="group.id"
              class="space-y-2"
            >
              <div class="flex-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="text-xs font-semibold text-foreground">{{ group.label }}</span>
                  <span class="text-[11px] text-muted-foreground tabular-nums">
                    {{ getGroupVisibleCount(group.items) }} / {{ group.items.length }}
                  </span>
                </div>

                <Button
                  v-if="getGroupToggleableKeys(group.items).length > 0"
                  size="xs"
                  variant="ghost"
                  class="text-muted-foreground hover:text-foreground"
                  @click="toggleGroupVisibility(group.items)"
                >
                  {{ isGroupAllHidden(group.items) ? '全部显示' : '全部隐藏' }}
                </Button>
              </div>

              <div class="space-y-1.5">
                <SettingRow
                  v-for="item in group.items"
                  :key="item.key"
                  variant="compact"
                  type="switch"
                  :model-value="!isHidden(item.key)"
                  :disabled="Boolean(item.lockVisible)"
                  :badge="item.lockVisible ? '始终显示' : isFunctionNotEnabled(item) ? '未开启' : undefined"
                  :description="item.description"
                  @update:model-value="(visible: boolean) => setItemHidden(item.key, !visible)"
                >
                  <template #title>
                    <component
                      :is="item.icon"
                      class="size-3.5 shrink-0 text-muted-foreground"
                    />
                    <span class="font-medium text-foreground truncate">{{ item.label }}</span>
                  </template>
                </SettingRow>
              </div>
            </div>
          </template>

          <Empty
            v-else
            description="没有找到匹配的栏目"
          />
        </div>
      </ScrollArea>
    </SheetContent>
  </Sheet>
</template>
