<script setup lang="ts">
import { format } from 'date-fns'
import { saveAs } from 'file-saver'
import { Copy, Download, FileLock2, History, Trash2, Upload } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import type { UploadPointGoodsModel } from '@/api/client-types'
import {
  GoodsTypes,
  type VirtualAttachmentModel,
  VirtualKeySelectionMode,
  type VirtualKeyUsageRecord,
} from '@/api/generated/model'
import { FileStore, uploadFiles } from '@/shared/services/fileUpload'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Tag } from '@/shared/ui/tag'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { copyToClipboard, objectsToCSV, toast } from '@/shared/utils'

import ServiceGoodsConfig from '../ServiceGoodsConfig.vue'
import { COLLECT_MODE_HINTS, KEY_SELECTION_MODE_HINTS } from './goodsFieldHints'
import GoodsHintList from './GoodsHintList.vue'
import GoodsInfoTooltip from './GoodsInfoTooltip.vue'

const props = defineProps<{
  consumedVirtualKeys?: VirtualKeyUsageRecord[] | null
}>()

const goods = defineModel<UploadPointGoodsModel>('goods', { required: true })
const privateAttachments = defineModel<VirtualAttachmentModel[]>('privateAttachments', { required: true })
const isAllowedPrivacyPolicy = defineModel<boolean>('isAllowedPrivacyPolicy', { required: true })

const keySelectionModeOptions = [
  { label: '不使用密钥', value: VirtualKeySelectionMode.None },
  { label: '随机分配', value: VirtualKeySelectionMode.Random },
  { label: '顺序分配', value: VirtualKeySelectionMode.Sequential },
]

const virtualKeyInput = ref('')
const uploadingPrivateFile = ref(false)
const privateFileInputRef = ref<HTMLInputElement>()
const keyFileInputRef = ref<HTMLInputElement>()
const showConsumedDialog = ref(false)

const isDirectCollect = computed(() => goods.value.collectUrl == null)
const consumedList = computed(() => props.consumedVirtualKeys ?? [])
const consumedSet = computed(() => new Set(consumedList.value.map((r) => r.key)))

function mergeNewKeys(rawParts: string[]) {
  const merged = [...(goods.value.virtualKeys ?? [])]
  const existing = new Set(merged)
  let added = 0
  let skippedDup = 0
  let skippedConsumed = 0

  for (const raw of rawParts) {
    const key = raw.trim()
    if (!key) continue
    if (consumedSet.value.has(key)) {
      skippedConsumed += 1
      continue
    }
    if (existing.has(key)) {
      skippedDup += 1
      continue
    }
    existing.add(key)
    merged.push(key)
    added += 1
  }
  goods.value.virtualKeys = merged
  return { added, skippedDup, skippedConsumed }
}

function addVirtualKeys() {
  const parts = virtualKeyInput.value
    .split(/\r?\n/)
    .map((k) => k.trim())
    .filter(Boolean)
  if (!parts.length) return
  const { added, skippedDup, skippedConsumed } = mergeNewKeys(parts)
  virtualKeyInput.value = ''
  if (skippedConsumed > 0 || skippedDup > 0) {
    toast.info(`已添加 ${added} 个卡密（跳过重复 ${skippedDup} 个、已发放 ${skippedConsumed} 个）`)
  }
}

async function handleImportKeysFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const text = await file.text()
    const lines = text
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((line) => line.split(',')[0]?.replace(/^"|"$/g, '').trim() ?? '')
      .filter((k) => k && k !== '卡密' && k.toLowerCase() !== 'key')
    if (!lines.length) {
      toast.warning('文件中未解析到有效卡密')
      return
    }
    const { added, skippedDup, skippedConsumed } = mergeNewKeys(lines)
    toast.success(`导入 ${added} 个卡密（跳过重复 ${skippedDup} 个、已发放 ${skippedConsumed} 个）`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '导入卡密失败')
  }
}

function exportVirtualKeys() {
  const rows: Array<Record<string, string | number>> = []
  for (const key of goods.value.virtualKeys ?? []) {
    rows.push({ 卡密: key, 状态: '待发放', 订单号: '', 发放时间: '' })
  }
  for (const item of consumedList.value) {
    rows.push({
      卡密: item.key,
      状态: '已发放',
      订单号: item.orderId ? `#${item.orderId}` : '',
      发放时间: item.usedAt ? format(item.usedAt, 'yyyy-MM-dd HH:mm:ss') : '',
    })
  }
  if (!rows.length) {
    toast.warning('暂无可导出的卡密')
    return
  }
  const csv = objectsToCSV(rows)
  const bom = new Uint8Array([0xef, 0xbb, 0xbf])
  saveAs(
    new Blob([bom, new TextEncoder().encode(csv)], { type: 'text/csv;charset=utf-8;' }),
    `卡密_${goods.value.name || '未命名'}_${format(Date.now(), 'yyyyMMdd_HHmm')}.csv`,
  )
}

function removeVirtualKey(key: string) {
  goods.value.virtualKeys = (goods.value.virtualKeys ?? []).filter((k) => k !== key)
}

function toggleCollectMode(mode: string | undefined) {
  if (!mode) return
  if (mode === 'direct') {
    goods.value.collectUrl = undefined
    goods.value.embedCollectUrl = false
  } else {
    goods.value.collectUrl ??= ''
  }
}

async function handlePrivateFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = input.files ? Array.from(input.files) : []
  input.value = ''
  if (!files.length) return
  uploadingPrivateFile.value = true
  try {
    const uploaded = await uploadFiles(files, FileStore.GoodsPrivate)
    for (const file of uploaded) {
      if (!privateAttachments.value.some((existing) => existing.id === file.id)) {
        privateAttachments.value.push({
          id: file.id,
          name: file.name || `附件_${file.id}`,
          size: file.size ?? 0,
        })
      }
    }
    toast.success(`已上传 ${uploaded.length} 个私有附件`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '私有附件上传失败')
  } finally {
    uploadingPrivateFile.value = false
  }
}

function removePrivateAttachment(fileId: number) {
  privateAttachments.value = privateAttachments.value.filter((f) => f.id !== fileId)
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

async function copyKey(key: string) {
  const ok = await copyToClipboard(key)
  if (ok) toast.success('已复制卡密')
}
</script>

<template>
  <div class="space-y-4">
    <!-- 虚拟商品 -->
    <template v-if="goods.type === GoodsTypes.Virtual">
      <div id="goods-virtual-content">
        <FormField
          label="交付内容"
          required
          hint="支持使用 {key} 占位符，启用密钥自动发放时将自动替换为分配的密钥"
        >
          <Textarea
            :model-value="goods.content ?? ''"
            placeholder="兑换后向用户展示的虚拟内容（如网盘链接、兑换码模板 {key} 等）"
            :maxlength="500"
            rows="3"
            @update:model-value="goods.content = String($event)"
          />
        </FormField>
      </div>

      <FormField label="卡密 / 密钥自动发放">
        <template #hint>
          <GoodsHintList :items="KEY_SELECTION_MODE_HINTS" />
        </template>
        <ToggleGroup
          type="single"
          :model-value="String(goods.keySelectionMode)"
          @update:model-value="
            (val) => val !== undefined && (goods.keySelectionMode = Number(val) as VirtualKeySelectionMode)
          "
        >
          <ToggleGroupItem
            v-for="opt in keySelectionModeOptions"
            :key="opt.value"
            :value="String(opt.value)"
          >
            {{ opt.label }}
          </ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      <FormField
        v-if="goods.keySelectionMode !== VirtualKeySelectionMode.None"
        label="卡密库"
        extra="每次兑换将自动核销并移出可用池，不会重复发放"
      >
        <div class="space-y-2">
          <div class="flex-between flex-wrap gap-2">
            <div class="flex items-center gap-1.5">
              <Badge
                :variant="(goods.virtualKeys?.length ?? 0) === 0 && consumedList.length > 0 ? 'destructive' : 'secondary'"
                size="xs"
                class="font-mono"
              >
                可用 {{ goods.virtualKeys?.length ?? 0 }}
              </Badge>
              <Badge
                v-if="consumedList.length > 0"
                variant="outline"
                size="xs"
                class="font-mono"
              >
                已发放 {{ consumedList.length }}
              </Badge>
            </div>

            <div class="flex items-center gap-1.5 flex-wrap">
              <input
                ref="keyFileInputRef"
                type="file"
                accept=".txt,.csv"
                class="hidden"
                @change="handleImportKeysFile"
              />
              <Button
                type="button"
                variant="outline"
                size="xs"
                @click="keyFileInputRef?.click()"
              >
                <Upload class="size-3 mr-1" />
                导入 TXT/CSV
              </Button>
              <Button
                v-if="(goods.virtualKeys?.length ?? 0) > 0 || consumedList.length > 0"
                type="button"
                variant="outline"
                size="xs"
                @click="exportVirtualKeys"
              >
                <Download class="size-3 mr-1" />
                导出 CSV
              </Button>
              <Button
                v-if="consumedList.length > 0"
                type="button"
                variant="ghost"
                size="xs"
                @click="showConsumedDialog = true"
              >
                <History class="size-3 mr-1" />
                已发放记录 ({{ consumedList.length }})
              </Button>
            </div>
          </div>

          <div class="flex items-start gap-2">
            <Textarea
              v-model="virtualKeyInput"
              placeholder="输入卡密或密钥（支持每行一个批量粘贴）"
              rows="2"
              class="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              :disabled="!virtualKeyInput.trim()"
              @click="addVirtualKeys"
            >
              添加
            </Button>
          </div>
          <div
            v-if="goods.virtualKeys?.length"
            class="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto scrollbar-thin p-1"
          >
            <Tag
              v-for="key in goods.virtualKeys"
              :key="key"
              type="info"
              closable
              @close="removeVirtualKey(key)"
            >
              {{ key }}
            </Tag>
          </div>
        </div>
      </FormField>

      <FormField
        label="私有附件文件"
        extra="支持图片、音视频、文档及 zip/7z/rar 压缩包；仅对已兑换用户签发 15 分钟临期下载链接"
      >
        <div class="space-y-2">
          <div class="flex items-center gap-2">
            <input
              ref="privateFileInputRef"
              type="file"
              multiple
              class="hidden"
              @change="handlePrivateFileChange"
            />
            <Button
              type="button"
              variant="outline"
              :loading="uploadingPrivateFile"
              @click="privateFileInputRef?.click()"
            >
              <FileLock2 class="size-3.5 mr-1" />
              上传私有附件 (≤10MB)
            </Button>
          </div>
          <div
            v-if="privateAttachments.length"
            class="space-y-1"
          >
            <div
              v-for="file in privateAttachments"
              :key="file.id"
              class="flex-between px-2.5 py-1.5 rounded border border-border bg-muted/30 text-xs"
            >
              <span class="truncate font-medium">{{ file.name }}</span>
              <div class="flex items-center gap-2 shrink-0">
                <span class="text-muted-foreground tabular-nums">{{ formatFileSize(file.size) }}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  @click="removePrivateAttachment(file.id)"
                >
                  <Trash2 class="size-3.5 text-destructive" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </FormField>
    </template>

    <!-- 实体商品 -->
    <template v-else-if="goods.type === GoodsTypes.Physical">
      <FormField label="收货地址收集方式">
        <template #hint>
          <GoodsHintList :items="COLLECT_MODE_HINTS" />
        </template>
        <ToggleGroup
          type="single"
          :model-value="isDirectCollect ? 'direct' : 'external'"
          @update:model-value="toggleCollectMode"
        >
          <ToggleGroupItem value="direct">通过本站直接收集</ToggleGroupItem>
          <ToggleGroupItem value="external">使用站外链接收集</ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      <div
        v-if="isDirectCollect"
        class="flex items-center gap-2 rounded-md border bg-muted/30 p-3"
      >
        <Checkbox
          id="goods-privacy-policy"
          :checked="isAllowedPrivacyPolicy"
          @update:checked="(v) => (isAllowedPrivacyPolicy = Boolean(v))"
        />
        <label
          for="goods-privacy-policy"
          class="text-xs cursor-pointer"
        >
          我已阅读并同意本站收货信息收集与隐私保护协议，并承诺仅用于礼物寄送
        </label>
      </div>

      <div
        v-else
        id="goods-collect-url"
        class="space-y-3"
      >
        <FormField
          label="站外收集链接"
          required
          v-model="goods.collectUrl"
          placeholder="请输入收集表单链接（如腾讯文档、问卷星、表单链接等）"
          :maxlength="300"
        />
        <div class="flex items-center gap-2">
          <Checkbox
            id="goods-embed-collect"
            :checked="Boolean(goods.embedCollectUrl)"
            @update:checked="(v) => (goods.embedCollectUrl = Boolean(v))"
          />
          <label
            for="goods-embed-collect"
            class="text-xs cursor-pointer"
          >
            尝试将外部收集表单直接内嵌到网页中展示
          </label>
          <GoodsInfoTooltip
            label="内嵌展示说明"
            content="开启后会在兑换结果页尝试以网页内嵌方式展示表单；若目标站点不允许嵌入，会自动回退为外部跳转链接"
          />
        </div>
      </div>
    </template>

    <!-- 服务商品 -->
    <template v-else-if="goods.type === GoodsTypes.Service">
      <ServiceGoodsConfig v-model="goods.serviceConfig" />
    </template>

    <!-- 已发放卡密记录弹窗 -->
    <Dialog v-model:open="showConsumedDialog">
      <DialogContent class="sm:max-w-lg max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle class="text-sm font-semibold">已发放卡密记录 ({{ consumedList.length }})</DialogTitle>
        </DialogHeader>
        <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin">
          <Empty
            v-if="!consumedList.length"
            description="暂无发放记录"
            class="py-8"
          />
          <Table v-else>
            <TableHeader>
              <TableRow>
                <TableHead>卡密</TableHead>
                <TableHead class="w-24">订单</TableHead>
                <TableHead class="w-36">发放时间</TableHead>
                <TableHead class="w-14 text-right">复制</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow
                v-for="(item, idx) in consumedList"
                :key="`${item.key}-${idx}`"
              >
                <TableCell class="font-mono text-xs break-all">{{ item.key }}</TableCell>
                <TableCell class="font-mono text-xs text-muted-foreground">
                  {{ item.orderId ? `#${item.orderId}` : '—' }}
                </TableCell>
                <TableCell class="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                  {{ item.usedAt ? format(item.usedAt, 'yyyy-MM-dd HH:mm') : '—' }}
                </TableCell>
                <TableCell class="text-right">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    aria-label="复制卡密"
                    @click="copyKey(item.key)"
                  >
                    <Copy class="size-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>
