<script setup lang="ts">
import { AlertTriangle, PackagePlus } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

import type { GuardLevel } from '@/api/generated/model'
import type { AutoActionRule } from '@/apps/client/store/autoAction/types'
import { TriggerType } from '@/apps/client/store/autoAction/types'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { Tag } from '@/shared/ui/tag'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const props = defineProps<{
  rule: AutoActionRule
}>()

const tempGiftCodeLevel = ref('3')
const tempGiftCode = ref('')
const showBulkImport = ref(false)
const bulkImportText = ref('')

const selectedGuardLevels = computed({
  get: () => (props.rule.triggerConfig.guardLevels ?? []).map(String),
  set: (vals: string[]) => {
    props.rule.triggerConfig.guardLevels = vals.map((v) => Number(v) as GuardLevel)
  },
})

const totalGiftCodeCount = computed(() =>
  (props.rule.triggerConfig.giftCodes ?? []).reduce((sum, item) => sum + item.codes.length, 0),
)

const lowStockThreshold = computed(() => props.rule.triggerConfig.giftCodeLowStockThreshold ?? 3)

const isLowStock = computed(
  () =>
    Boolean(props.rule.triggerConfig.consumeGiftCode) &&
    totalGiftCodeCount.value <= lowStockThreshold.value &&
    lowStockThreshold.value > 0,
)

function ensureLevelGroup(levelNum: number) {
  props.rule.triggerConfig.giftCodes ??= []
  let group = props.rule.triggerConfig.giftCodes.find((gc) => gc.level === levelNum)
  if (!group) {
    group = { level: levelNum, codes: [] }
    props.rule.triggerConfig.giftCodes.push(group)
  }
  return group
}

function addGiftCode() {
  const code = tempGiftCode.value.trim()
  if (!code) return

  const group = ensureLevelGroup(Number(tempGiftCodeLevel.value))
  if (!group.codes.includes(code)) {
    group.codes.push(code)
    tempGiftCode.value = ''
  } else {
    toast.warning('此礼品码已存在')
  }
}

function importBulkCodes() {
  const lines = bulkImportText.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length === 0) {
    toast.warning('请先粘贴至少一行礼品码')
    return
  }

  const group = ensureLevelGroup(Number(tempGiftCodeLevel.value))
  const existing = new Set(group.codes)
  let added = 0
  for (const line of lines) {
    if (!existing.has(line)) {
      existing.add(line)
      group.codes.push(line)
      added++
    }
  }
  const skipped = lines.length - added
  bulkImportText.value = ''
  showBulkImport.value = false
  toast.success(skipped > 0 ? `已导入 ${added} 个礼品码（去重跳过 ${skipped} 个）` : `已导入 ${added} 个礼品码`)
}

function removeGiftCode(levelIndex: number, codeIndex: number) {
  const group = props.rule.triggerConfig.giftCodes?.[levelIndex]
  if (!group?.codes) return
  group.codes.splice(codeIndex, 1)
  if (group.codes.length === 0) {
    props.rule.triggerConfig.giftCodes?.splice(levelIndex, 1)
  }
}

function getGuardLevelName(level: number): string {
  switch (level) {
    case 1:
      return '总督'
    case 2:
      return '提督'
    case 3:
      return '舰长'
    default:
      return '通用'
  }
}

function getGuardBadgeClass(level: number): string {
  if (level === 3) return 'border-sky-500/40 text-sky-600 dark:text-sky-400 bg-sky-500/10'
  if (level === 2) return 'border-violet-500/40 text-violet-600 dark:text-violet-400 bg-violet-500/10'
  if (level === 1) return 'border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10'
  return ''
}
</script>

<template>
  <div
    v-if="rule.triggerType === TriggerType.GUARD"
    class="guard-trigger-settings space-y-3"
  >
    <FormField
      label="适用大航海等级"
      description="不选则匹配所有大航海等级"
    >
      <ToggleGroup
        v-model="selectedGuardLevels"
        type="multiple"
        class="justify-start"
      >
        <ToggleGroupItem value="3">舰长</ToggleGroupItem>
        <ToggleGroupItem value="2">提督</ToggleGroupItem>
        <ToggleGroupItem value="1">总督</ToggleGroupItem>
      </ToggleGroup>
    </FormField>

    <div class="space-y-3 p-3 rounded-md border bg-muted/20">
      <div class="flex items-center justify-between gap-2 border-b pb-2">
        <div class="flex items-center gap-2">
          <span class="font-semibold text-xs text-foreground">礼品码库存</span>
          <Badge
            :variant="isLowStock ? 'destructive' : 'secondary'"
            size="xs"
            class="tabular-nums gap-1"
          >
            <AlertTriangle
              v-if="isLowStock"
              class="size-3"
            />
            剩余 {{ totalGiftCodeCount }}
          </Badge>
        </div>
        <Button
          type="button"
          variant="outline"
          size="xs"
          class="gap-1"
          @click="showBulkImport = !showBulkImport"
        >
          <PackagePlus class="size-3.5" />
          {{ showBulkImport ? '收起批量导入' : '批量粘贴导入' }}
        </Button>
      </div>

      <p class="text-xs text-muted-foreground">
        在步骤模板中引用 <code v-pre class="px-1 rounded bg-muted font-mono">{{guard.giftCode}}</code> 与
        <code v-pre class="px-1 rounded bg-muted font-mono">{{guard.giftCodeRemaining}}</code>，支持配合条件分支做库存耗尽兜底。
      </p>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <SettingRow
          variant="compact"
          title="发放后自动消耗"
        >
          <Switch v-model:checked="rule.triggerConfig.consumeGiftCode" />
        </SettingRow>

        <SettingRow
          variant="compact"
          title="低库存告警阈值"
        >
          <NumberField
            :model-value="rule.triggerConfig.giftCodeLowStockThreshold ?? 3"
            :min="0"
            :max="999"
            class="w-24"
            @update:model-value="rule.triggerConfig.giftCodeLowStockThreshold = Math.max(0, Number($event ?? 0))"
          />
        </SettingRow>
      </div>

      <div class="flex items-center gap-2">
        <div class="w-24 shrink-0">
          <Select v-model="tempGiftCodeLevel">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="3">舰长</SelectItem>
              <SelectItem value="2">提督</SelectItem>
              <SelectItem value="1">总督</SelectItem>
              <SelectItem value="0">通用</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Input
          v-model="tempGiftCode"
          placeholder="输入单个礼品码后回车添加..."
          class="flex-1"
          @keyup.enter="addGiftCode"
        />
        <Button
          type="button"
          @click="addGiftCode"
        >
          添加
        </Button>
      </div>

      <div
        v-if="showBulkImport"
        class="space-y-2 p-2.5 rounded border bg-card"
      >
        <Textarea
          v-model="bulkImportText"
          :rows="4"
          placeholder="每行粘贴一个礼品码，将自动去重追加到上方所选等级..."
          class="font-mono text-xs"
        />
        <div class="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            @click="showBulkImport = false"
          >
            取消
          </Button>
          <Button
            type="button"
            size="xs"
            @click="importBulkCodes"
          >
            导入至「{{ getGuardLevelName(Number(tempGiftCodeLevel)) }}」
          </Button>
        </div>
      </div>

      <div
        v-if="rule.triggerConfig.giftCodes && rule.triggerConfig.giftCodes.length > 0"
        class="space-y-2 pt-1"
      >
        <div
          v-for="(levelCodes, levelIndex) in rule.triggerConfig.giftCodes"
          :key="levelCodes.level"
          class="flex items-start gap-2 p-2 rounded border bg-card"
        >
          <Badge
            variant="outline"
            size="xs"
            class="shrink-0 mt-0.5 tabular-nums"
            :class="getGuardBadgeClass(levelCodes.level)"
          >
            {{ getGuardLevelName(levelCodes.level) }} · {{ levelCodes.codes.length }}
          </Badge>

          <div class="flex flex-wrap items-center gap-1.5 flex-1">
            <Tag
              v-for="(code, codeIndex) in levelCodes.codes"
              :key="code"
              closable
              @close="removeGiftCode(levelIndex, codeIndex)"
            >
              {{ code }}
            </Tag>
          </div>
        </div>
      </div>
      <div
        v-else
        class="text-xs italic text-muted-foreground text-center py-2"
      >
        暂无库存礼品码
      </div>

      <FormField label="库存耗尽兜底文本（可选）">
        <Input
          :model-value="rule.triggerConfig.giftCodeFallbackTemplate ?? ''"
          placeholder="当无可用礼品码时，{{guard.giftCode}} 将替换为此文本"
          @update:model-value="rule.triggerConfig.giftCodeFallbackTemplate = String($event ?? '')"
        />
      </FormField>
    </div>
  </div>
</template>
