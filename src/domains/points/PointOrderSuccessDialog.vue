<script setup lang="ts">
import { Copy, Download as ArrowDownload24Regular, ExternalLink, KeyRound } from 'lucide-vue-next'
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import type { ResponsePointOrder2UserModel } from '@/api/generated/model'
import { GoodsTypes } from '@/api/generated/model'
import { getApiPointUserOrderAttachment } from '@/api/generated/point/point'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { copyToClipboard, toast } from '@/shared/utils'
import { getUserErrorMessage } from '@/shared/utils/userError'

import { extractOrderVirtualKeys, resolveSafeCollectUrl } from './pointOrderHelpers'

const props = defineProps<{ orders: ResponsePointOrder2UserModel[] }>()
const show = defineModel<boolean>('show', { required: true })
const router = useRouter()
const useAuth = useBiliAuth()
const downloadingId = ref<number | null>(null)

async function downloadAttachment(orderId: number, fileId: number) {
  downloadingId.value = fileId
  try {
    const res = await getApiPointUserOrderAttachment(
      { orderId, fileId },
      { headers: Object.fromEntries(await useAuth.getBiliAuthHeaders()) },
    )
    if (res.code === 200 && res.data) {
      window.open(res.data, '_blank', 'noopener,noreferrer')
    } else {
      toast.error(getUserErrorMessage(res.message, '获取下载链接失败'))
    }
  } catch {
    toast.error('获取下载链接失败')
  } finally {
    downloadingId.value = null
  }
}

function goToOrders() {
  show.value = false
  const singleOrderId = props.orders.length === 1 ? props.orders[0]?.id : undefined
  void router.push({
    name: 'bili-user-orders',
    query: singleOrderId ? { orderId: String(singleOrderId) } : undefined,
  })
}
</script>

<template>
  <Dialog v-model:open="show">
    <DialogContent class="sm:max-w-lg max-h-[82vh] flex flex-col p-4 gap-3">
      <DialogHeader class="pb-2 border-b border-border/60">
        <DialogTitle class="text-sm text-emerald-600 dark:text-emerald-400">
          兑换成功{{ orders.length > 1 ? ` · 共 ${orders.length} 个订单` : '' }}
        </DialogTitle>
      </DialogHeader>

      <ScrollArea class="flex-1 min-h-0 pr-2">
        <div class="space-y-2.5 text-xs">
          <div
            v-for="order in orders"
            :key="order.id"
            class="space-y-2 p-3 rounded-lg border border-border/70 bg-card/60"
          >
            <div class="flex-between gap-2">
              <strong class="font-medium text-foreground truncate">{{ order.goods?.name }}</strong>
              <span class="text-muted-foreground font-mono shrink-0">#{{ order.id }}</span>
            </div>
            <p
              v-if="order.selectedSubItems?.length"
              class="text-muted-foreground m-0"
            >
              {{ order.selectedSubItems.map((s) => `${s.nameSnapshot}×${s.quantity}`).join('、') }}
            </p>

            <!-- 虚拟内容 -->
            <div
              v-if="order.type === GoodsTypes.Virtual && order.goods?.content"
              class="space-y-1"
            >
              <div class="flex-between">
                <span class="text-muted-foreground font-medium">交付内容</span>
                <Button
                  size="xs"
                  variant="ghost"
                  class="gap-1"
                  @click="copyToClipboard(order.goods.content!, '已复制交付内容')"
                >
                  <Copy class="size-3" />
                  复制内容
                </Button>
              </div>
              <Alert
                size="sm"
                class="bg-muted/40 whitespace-pre-wrap break-all"
              >
                <AlertDescription>{{ order.goods.content }}</AlertDescription>
              </Alert>
            </div>

            <!-- 虚拟卡密明文 -->
            <div
              v-if="extractOrderVirtualKeys(order).length > 0"
              class="space-y-1"
            >
              <div class="flex-between">
                <span class="text-muted-foreground font-medium inline-flex items-center gap-1">
                  <KeyRound class="size-3 text-emerald-600 dark:text-emerald-400" />
                  专属卡密（{{ extractOrderVirtualKeys(order).length }}）
                </span>
                <Button
                  size="xs"
                  variant="ghost"
                  class="gap-1"
                  @click="copyToClipboard(extractOrderVirtualKeys(order).join('\n'), '已复制全部卡密')"
                >
                  <Copy class="size-3" />
                  复制全部
                </Button>
              </div>
              <div class="space-y-1">
                <div
                  v-for="(keyText, idx) in extractOrderVirtualKeys(order)"
                  :key="`${order.id}-key-${idx}`"
                  class="flex-between gap-2 px-2 py-1 rounded border border-border/70 bg-muted/30 font-mono"
                >
                  <span class="break-all select-all text-foreground">{{ keyText }}</span>
                  <Button
                    size="xs"
                    variant="ghost"
                    class="shrink-0"
                    aria-label="复制卡密"
                    @click="copyToClipboard(keyText, '已复制卡密')"
                  >
                    <Copy class="size-3" />
                  </Button>
                </div>
              </div>
            </div>

            <!-- 私有附件 -->
            <div
              v-if="order.type === GoodsTypes.Virtual && order.privateAttachments?.length"
              class="space-y-1 pt-0.5"
            >
              <div
                v-for="file in order.privateAttachments"
                :key="file.id"
                class="flex-between px-2 py-1.5 rounded border border-border bg-muted/30"
              >
                <span class="truncate pr-2">{{ file.name }}</span>
                <Button
                  size="xs"
                  variant="outline"
                  :loading="downloadingId === file.id"
                  @click="downloadAttachment(order.id, file.id)"
                >
                  <component
                    :is="ArrowDownload24Regular"
                    class="size-3.5 mr-1"
                  />
                  下载
                </Button>
              </div>
            </div>

            <!-- 站外收集表提醒 -->
            <div
              v-if="order.type === GoodsTypes.Physical && resolveSafeCollectUrl(order.goods?.collectUrl)"
              class="flex-between gap-2 p-2 rounded border border-border bg-muted/20"
            >
              <span class="text-muted-foreground">请前往外部表单填写收货信息</span>
              <Button
                as="a"
                size="xs"
                :href="resolveSafeCollectUrl(order.goods?.collectUrl)!.href"
                target="_blank"
                rel="noopener noreferrer"
                class="gap-1 shrink-0"
              >
                前往填写
                <ExternalLink class="size-3" />
              </Button>
            </div>
          </div>
        </div>
      </ScrollArea>

      <DialogFooter class="pt-2 border-t border-border/60">
        <Button
          variant="outline"
          @click="show = false"
        >
          关闭
        </Button>
        <Button @click="goToOrders">查看我的订单</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
