<script setup lang="ts">
import { LayoutGrid } from 'lucide-vue-next'
import { computed, inject } from 'vue'

import {
  PAGE_LAYOUT_OPTIONS,
  resolvePageLayout,
} from '@/domains/user-page/block/pageLayout'
import type { PageLayoutMobileOrder, PageLayoutMode } from '@/domains/user-page/block/schemaTypes'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import { UserPageEditorKey } from '../../constants'

const editor = inject(UserPageEditorKey)
if (!editor) throw new Error('UserPageEditor context is missing')

const project = computed(() => editor.currentProject.value)
const resolved = computed(() => resolvePageLayout(project.value?.layout))

const sidebarWidthModel = computed({
  get: () => resolved.value.sidebarWidth,
  set(value: number) {
    const n = Math.round(Number(value) || 300)
    editor.updatePageLayout({ sidebarWidth: Math.min(480, Math.max(220, n)) })
  },
})

const sidebarStickyModel = computed({
  get: () => resolved.value.sidebarSticky,
  set(value: boolean) {
    editor.updatePageLayout({ sidebarSticky: value })
  },
})

const mobileOrderModel = computed<PageLayoutMobileOrder>({
  get: () => resolved.value.mobileOrder,
  set(value: PageLayoutMobileOrder) {
    editor.updatePageLayout({ mobileOrder: value })
  },
})

const bentoColumnsModel = computed({
  get: () => resolved.value.columns,
  set(value: number) {
    const n = Math.round(Number(value) || 3)
    editor.updatePageLayout({ columns: Math.min(6, Math.max(2, n)) })
  },
})

const layoutGapModel = computed({
  get: () => resolved.value.gap ?? 16,
  set(value: number) {
    const n = Math.round(Number(value))
    if (!Number.isFinite(n)) return
    editor.updatePageLayout({ gap: Math.min(80, Math.max(0, n)) })
  },
})

function selectMode(mode: PageLayoutMode) {
  if (resolved.value.mode === mode) return
  editor.setPageLayoutMode(mode)
}
</script>

<template>
  <div class="@container p-3 border border-border rounded-lg bg-card space-y-3">
    <div class="flex-between gap-2">
      <div class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
        <LayoutGrid class="size-3.5 text-primary" />
        <span>页面版式</span>
      </div>
      <span class="text-[11px] text-muted-foreground">{{ resolved.label }}</span>
    </div>

    <div class="layout-mode-grid grid grid-cols-3 gap-1">
      <SimpleTooltip
        v-for="opt in PAGE_LAYOUT_OPTIONS"
        :key="opt.mode"
        :content="opt.description"
      >
        <button
          type="button"
          class="flex flex-col items-center gap-1 rounded-md border p-1.5 text-center transition-colors cursor-pointer min-w-0"
          :class="
            resolved.mode === opt.mode
              ? 'border-primary bg-primary/8 text-foreground'
              : 'border-border bg-background/60 text-muted-foreground hover:bg-muted/60 hover:text-foreground'
          "
          @click="selectMode(opt.mode)"
        >
          <!-- 极简线框示意图 -->
          <div class="w-full h-7 rounded-sm border border-border/80 bg-muted/30 p-0.5 flex flex-col gap-0.5">
            <template v-if="opt.mode === 'stack'">
              <div class="flex-1 rounded-[2px] bg-current/20" />
              <div class="flex-1 rounded-[2px] bg-current/15" />
            </template>
            <template v-else-if="opt.mode === 'sidebar-left'">
              <div class="flex-1 flex gap-0.5">
                <div class="w-1/3 rounded-[2px] bg-primary/45" />
                <div class="flex-1 rounded-[2px] bg-current/20" />
              </div>
            </template>
            <template v-else-if="opt.mode === 'sidebar-right'">
              <div class="flex-1 flex gap-0.5">
                <div class="flex-1 rounded-[2px] bg-current/20" />
                <div class="w-1/3 rounded-[2px] bg-primary/45" />
              </div>
            </template>
            <template v-else-if="opt.mode === 'banner-sidebar-left'">
              <div class="h-2 rounded-[2px] bg-primary/35" />
              <div class="flex-1 flex gap-0.5">
                <div class="w-1/3 rounded-[2px] bg-primary/45" />
                <div class="flex-1 rounded-[2px] bg-current/20" />
              </div>
            </template>
            <template v-else-if="opt.mode === 'banner-sidebar-right'">
              <div class="h-2 rounded-[2px] bg-primary/35" />
              <div class="flex-1 flex gap-0.5">
                <div class="flex-1 rounded-[2px] bg-current/20" />
                <div class="w-1/3 rounded-[2px] bg-primary/45" />
              </div>
            </template>
            <template v-else>
              <div class="flex-1 grid grid-cols-3 gap-0.5">
                <div class="col-span-2 rounded-[2px] bg-primary/40" />
                <div class="rounded-[2px] bg-current/20" />
                <div class="rounded-[2px] bg-current/20" />
                <div class="col-span-2 rounded-[2px] bg-current/25" />
              </div>
            </template>
          </div>

          <span class="text-[11px] font-medium leading-tight truncate w-full">
            {{ opt.shortLabel }}
          </span>
        </button>
      </SimpleTooltip>
    </div>

    <!-- 双栏参数 -->
    <div
      v-if="resolved.hasSidebar"
      class="pt-2 border-t border-border space-y-2.5"
    >
      <div class="grid grid-cols-2 gap-2">
        <FormField
          label="侧栏宽度 (px)"
          class="min-w-0"
          data-validation-field="layout.sidebarWidth"
        >
          <NumberField
            v-model="sidebarWidthModel"
            :min="220"
            :max="480"
            :step="10"
            class="w-full"
          />
        </FormField>

        <FormField
          label="移动端顺序"
          class="min-w-0"
          data-validation-field="layout.mobileOrder"
        >
          <Select v-model="mobileOrderModel">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">跟随版式</SelectItem>
              <SelectItem value="main-first">主内容优先</SelectItem>
              <SelectItem value="aside-first">侧栏优先</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <SettingRow
        title="桌面端侧栏吸顶"
        description="滚动长页面时侧边栏保持贴顶可见"
        variant="none"
        class="py-0.5"
      >
        <Switch v-model:checked="sidebarStickyModel" />
      </SettingRow>
    </div>

    <!-- 整页 Bento 参数 -->
    <div
      v-else-if="resolved.isBento"
      class="pt-2 border-t border-border grid grid-cols-2 gap-2"
    >
      <FormField
        label="网格列数"
        class="min-w-0"
        data-validation-field="layout.columns"
      >
        <NumberField
          v-model="bentoColumnsModel"
          :min="2"
          :max="6"
          class="w-full"
        />
      </FormField>
      <FormField
        label="网格间距 (px)"
        class="min-w-0"
        data-validation-field="layout.gap"
      >
        <NumberField
          v-model="layoutGapModel"
          :min="0"
          :max="80"
          :step="4"
          class="w-full"
        />
      </FormField>
    </div>

    <div
      v-if="resolved.isMultiColumn"
      class="text-[11px] text-muted-foreground leading-relaxed"
    >
      提示：在预览画布中直接拖拽区块到目标左/右边缘可自动横向并排，拖入对应栏区即可调整所属区域。
    </div>
  </div>
</template>

<style scoped>
@container (max-width: 240px) {
  .layout-mode-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
