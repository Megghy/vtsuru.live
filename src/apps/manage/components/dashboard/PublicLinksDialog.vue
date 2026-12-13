<script setup lang="ts">
import { Copy, ExternalLink, SlidersHorizontal } from 'lucide-vue-next'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import type { ResponseAccountInfo } from '@/api/generated/model'
import { getAccountPublicLinkItems } from '@/domains/user-page/publicLinks'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { copyToClipboard } from '@/shared/utils'

const props = defineProps<{
  accountInfo: ResponseAccountInfo
}>()

const open = defineModel<boolean>('open', { default: false })
const router = useRouter()

const linkItems = computed(() => getAccountPublicLinkItems(props.accountInfo))

function openManagePage(routeName: string) {
  open.value = false
  void router.push({ name: routeName })
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-xl p-4 gap-3">
      <DialogHeader>
        <DialogTitle class="text-sm">全部公开展示链接</DialogTitle>
        <DialogDescription class="text-xs">
          已优先使用短链别名（若已设置），未启用的功能需先开启对应开关再分享给观众。
        </DialogDescription>
      </DialogHeader>

      <ScrollArea class="max-h-[60vh] pr-2 [&_[data-reka-scroll-area-viewport]>div]:!block">
        <div class="space-y-1.5">
          <div
            v-for="item in linkItems"
            :key="item.key"
            class="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
          >
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-medium text-foreground">{{ item.label }}</span>
                <Badge
                  v-if="item.functionType != null"
                  :variant="item.enabled ? 'success' : 'secondary'"
                  size="xs"
                >
                  {{ item.enabled ? '已启用' : '未启用' }}
                </Badge>
              </div>
              <div class="text-[11px] font-mono text-muted-foreground truncate">
                {{ item.url }}
              </div>
            </div>

            <div class="flex items-center gap-1 shrink-0">
              <SimpleTooltip content="复制链接">
                <Button
                  variant="outline"
                  size="icon-xs"
                  :aria-label="`复制${item.label}链接`"
                  @click="copyToClipboard(item.url, `已复制${item.label}链接`)"
                >
                  <Copy class="size-3.5" />
                </Button>
              </SimpleTooltip>

              <SimpleTooltip content="新窗口打开">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  :aria-label="`新窗口打开${item.label}`"
                  as-child
                >
                  <a
                    :href="item.url"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink class="size-3.5" />
                  </a>
                </Button>
              </SimpleTooltip>

              <SimpleTooltip content="前往管理页">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  :aria-label="`管理${item.label}`"
                  @click="openManagePage(item.manageRouteName)"
                >
                  <SlidersHorizontal class="size-3.5" />
                </Button>
              </SimpleTooltip>
            </div>
          </div>
        </div>
      </ScrollArea>
    </DialogContent>
  </Dialog>
</template>
