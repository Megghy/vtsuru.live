<script setup lang="ts">
import { Monitor, Moon, Smartphone, Sun, Terminal, Trash2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import type { ResponseUserInfo } from '@/api/generated/model'
import CustomHtmlBlock from '@/domains/user-page/block/blocks/layout/CustomHtmlBlock.vue'
import type { CustomHtmlAsset, CustomHtmlProps } from '@/domains/user-page/block/customHtmlContract'
import type { CustomHtmlTheme } from '@/domains/user-page/block/customHtmlRuntime'
import type { SandboxConsoleEntry } from '@/domains/user-page/runtime/customHtmlBridge'
import type { ScopedCustomCssPart } from '@/domains/user-page/runtime/customCss'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Switch } from '@/shared/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { useScopedCustomCssPreview } from '../../previewThemeContext'

defineOptions({ name: 'CustomHtmlPreviewPane' })

const props = defineProps<{
  previewProps: CustomHtmlProps
  previewStale: boolean
  theme: CustomHtmlTheme
  stageStyle: Record<string, string | undefined>
  userInfo?: ResponseUserInfo
  pageMode: 'block' | 'custom'
  pageSlug?: string | null
  customCss?: ScopedCustomCssPart[] | string
  customCssAssets?: CustomHtmlAsset[]
}>()

const livePreview = defineModel<boolean>('livePreview', { required: true })
const previewDevice = defineModel<'desktop' | 'mobile'>('previewDevice', { required: true })
const previewDark = defineModel<boolean>('previewDark', { required: true })

const emit = defineEmits<{
  refresh: []
}>()

const consoleOpen = ref(false)
const consoleEntries = ref<SandboxConsoleEntry[]>([])
const errorCount = computed(() => consoleEntries.value.filter((item) => item.level === 'error').length)

useScopedCustomCssPreview(
  '.custom-html-modal-preview-scope',
  () => props.customCss ?? '',
  () => props.customCssAssets,
)

watch(
  () => props.previewProps.source,
  () => {
    consoleEntries.value = []
  },
)

function pushConsole(entry: SandboxConsoleEntry) {
  consoleEntries.value = [...consoleEntries.value.slice(-49), entry]
  if (entry.level === 'error') consoleOpen.value = true
}

function pushRuntimeError(message: string) {
  pushConsole({ level: 'error', message, at: Date.now() })
}

function handleDeviceChange(value: unknown) {
  if (value === 'desktop' || value === 'mobile') previewDevice.value = value
}
</script>

<template>
  <section class="preview-pane flex flex-col min-h-0 bg-muted/10">
    <div class="pane-toolbar preview-toolbar flex justify-between items-center px-3 py-2 border-b bg-card shrink-0">
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-xs font-semibold text-foreground">预览</span>
        <label class="inline-flex-center gap-1.5 text-xs text-muted-foreground">
          实时更新
          <Switch v-model="livePreview" />
        </label>
        <Button
          v-if="!livePreview"
          size="xs"
          :variant="previewStale ? 'default' : 'outline'"
          @click="emit('refresh')"
        >
          更新预览
        </Button>
      </div>
      <div class="flex items-center gap-1.5">
        <ToggleGroup
          :model-value="previewDevice"
          type="single"
          size="xs"
          aria-label="预览视口"
          @update:model-value="handleDeviceChange"
        >
          <ToggleGroupItem
            value="desktop"
            aria-label="桌面预览"
          >
            <Monitor class="size-3.5" />
          </ToggleGroupItem>
          <ToggleGroupItem
            value="mobile"
            aria-label="移动预览"
          >
            <Smartphone class="size-3.5" />
          </ToggleGroupItem>
        </ToggleGroup>
          <Button
            size="icon-xs"
            :variant="consoleOpen ? 'secondary' : 'ghost'"
            aria-label="切换沙盒控制台"
            @click="consoleOpen = !consoleOpen"
          >
            <Terminal class="size-3.5" />
          </Button>
          <Badge
            v-if="errorCount"
            variant="destructive"
            size="xs"
          >
            {{ errorCount }}
          </Badge>
          <Button
            size="icon-xs"
            variant="ghost"
            :aria-label="previewDark ? '切换亮色预览' : '切换暗色预览'"
            @click="previewDark = !previewDark"
          >
          <Sun
            v-if="previewDark"
            class="size-4"
          />
          <Moon
            v-else
            class="size-4"
          />
        </Button>
      </div>
    </div>
    <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin">
      <div
        class="preview-stage custom-html-modal-preview-scope relative min-h-full p-4 flex justify-center transition-colors duration-150"
        :class="{ dark: previewDark }"
        :style="stageStyle"
      >
        <div
          class="preview-content"
          :style="{
            width: previewDevice === 'mobile' ? '390px' : '100%',
            maxWidth: '100%',
          }"
        >
          <CustomHtmlBlock
            :block-props="previewProps"
            :theme="theme"
            :user-info="userInfo"
            :page-mode="pageMode"
            :page-slug="pageSlug"
            enable-console
            @console="pushConsole"
            @error="pushRuntimeError"
          />
        </div>
      </div>
    </div>
    <div
      v-if="consoleOpen"
      class="border-t bg-card shrink-0 flex flex-col max-h-44"
    >
      <div class="flex items-center justify-between px-3 py-1.5 border-b text-xs">
        <span class="font-medium text-foreground">沙盒控制台 ({{ consoleEntries.length }})</span>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="清空控制台"
          :disabled="!consoleEntries.length"
          @click="consoleEntries = []"
        >
          <Trash2 class="size-3.5" />
        </Button>
      </div>
      <div class="flex-1 min-h-0 overflow-y-auto px-3 py-1.5 font-mono text-[11px] space-y-1">
        <div
          v-if="!consoleEntries.length"
          class="text-muted-foreground py-2"
        >
          暂无输出
        </div>
        <div
          v-for="(entry, index) in consoleEntries"
          :key="`${entry.at}-${index}`"
          class="flex items-start gap-2 break-all"
          :class="{
            'text-destructive': entry.level === 'error',
            'text-amber-600 dark:text-amber-400': entry.level === 'warn',
            'text-foreground': entry.level === 'log' || entry.level === 'info',
          }"
        >
          <span class="uppercase opacity-70 shrink-0">[{{ entry.level }}]</span>
          <span>{{ entry.message }}</span>
        </div>
      </div>
    </div>
  </section>
</template>
