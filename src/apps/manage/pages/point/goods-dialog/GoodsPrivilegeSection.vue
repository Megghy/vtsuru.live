<script setup lang="ts">
import { AlertTriangle, ArrowRight, CheckCircle2, Info, Send } from 'lucide-vue-next'
import { computed } from 'vue'

import type { UploadPointGoodsModel } from '@/api/client-types'
import { GuardLevel } from '@/api/generated/model'
import type { GrantRuleModel } from '@/api/point-grants'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { SettingRow } from '@/shared/ui/setting-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { GUARD_FREE_MIN_LEVEL_HINTS, GUARD_THRESHOLD_HINTS } from './goodsFieldHints'
import GoodsHintList from './GoodsHintList.vue'
import GoodsInfoTooltip from './GoodsInfoTooltip.vue'
import GuardMonthRulePicker from './GuardMonthRulePicker.vue'

const props = withDefaults(
  defineProps<{
    relatedRules?: GrantRuleModel[]
    loadingRules?: boolean
    isGrantOnlyDirty?: boolean
    savingForJump?: boolean
  }>(),
  {
    relatedRules: () => [],
    loadingRules: false,
    isGrantOnlyDirty: false,
    savingForJump: false,
  },
)

const emit = defineEmits<{
  'go-to-grants': [action: 'create-rule' | 'manage']
}>()

const goods = defineModel<UploadPointGoodsModel>('goods', { required: true })

const guardLevelOptions = [
  { label: '不限', value: GuardLevel.None },
  { label: '舰长', value: GuardLevel.Jianzhang },
  { label: '提督', value: GuardLevel.Tidu },
  { label: '总督', value: GuardLevel.Zongdu },
]

const guardThresholdOptions = [
  { label: '不限', value: GuardLevel.None },
  { label: '舰长及以上', value: GuardLevel.Jianzhang },
  { label: '提督及以上', value: GuardLevel.Tidu },
  { label: '仅总督', value: GuardLevel.Zongdu },
]

const currentSetting = computed(() => goods.value.setting!)
const isGrantOnly = computed(() => Boolean(currentSetting.value.grantOnly))
const isShowInShop = computed(() => isGrantOnly.value && Boolean(currentSetting.value.showGrantOnlyInShop))
const isEditMode = computed(() => Boolean(goods.value.id && goods.value.id > 0))
const enabledRules = computed(() => props.relatedRules.filter((r) => r.enabled))
</script>

<template>
  <div class="space-y-4">
    <SettingRow
      v-model="currentSetting.grantOnly"
      type="switch"
      variant="compact"
      title="仅限定向发放"
      description="开启后不支持观众用积分自助兑换，仅用于上舰自动发放或主播手动定向发放；默认不在公开礼物页显示"
    />

    <!-- 仅限定向发放模式：隐藏不适用的商城自助兑换规则，改为状态摘要与快捷引导 -->
    <template v-if="isGrantOnly">
      <SettingRow
        v-model="currentSetting.showGrantOnlyInShop"
        type="switch"
        variant="compact"
        title="在公开礼物页展示（不可兑换）"
        description="开启后将在公开礼物页、个人主页精选礼物及 OBS 展示挂件中陈列该礼物，观众仅可浏览详情，无法自助兑换"
      />

      <div
        v-if="!isEditMode"
        class="rounded-md border border-border/80 bg-muted/30 p-3 space-y-2.5 text-xs"
      >
        <div class="flex items-start gap-2">
          <Info class="size-4 text-brand shrink-0 mt-0.5" />
          <div class="space-y-1 min-w-0">
            <div class="font-medium text-foreground">发放规则在「定向发放」标签页配置</div>
            <p class="text-[11px] text-muted-foreground leading-relaxed m-0">
              {{
                isShowInShop
                  ? '当前礼物会在公开礼物页仅作展示（不可兑换），重复兑换、舰长免费与兑换门槛等自助规则不生效。保存此礼物后，请前往积分管理页顶部的「定向发放」新建上舰自动发放规则或手动补发。'
                  : '当前模式不会在公开礼物页展示，重复兑换、舰长免费与兑换门槛等自助规则不生效。保存此礼物后，请前往积分管理页顶部的「定向发放」新建上舰自动发放规则或手动补发。'
              }}
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2 pl-6">
          <Button
            type="button"
            variant="outline"
            size="xs"
            :loading="savingForJump"
            @click="emit('go-to-grants', 'create-rule')"
          >
            <Send class="size-3.5 mr-1" />
            保存并去配置自动发放规则
          </Button>
        </div>
      </div>

      <div
        v-else-if="loadingRules"
        class="rounded-md border border-border/80 bg-muted/20 p-3 text-xs text-muted-foreground"
      >
        正在检查该礼物已关联的自动发放规则...
      </div>

      <div
        v-else-if="enabledRules.length > 0"
        class="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2.5 text-xs"
      >
        <div class="flex items-start gap-2">
          <CheckCircle2 class="size-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div class="space-y-1.5 min-w-0 flex-1">
            <div class="font-medium text-foreground">
              已关联 {{ relatedRules.length }} 条上舰自动发放规则（{{ enabledRules.length }} 条已启用）
            </div>
            <div class="flex flex-wrap gap-1.5">
              <Badge
                v-for="rule in relatedRules.slice(0, 3)"
                :key="rule.id"
                :variant="rule.enabled ? 'secondary' : 'outline'"
                size="xs"
              >
                {{ rule.name }}{{ rule.enabled ? '' : '（已停用）' }}
              </Badge>
              <Badge
                v-if="relatedRules.length > 3"
                variant="outline"
                size="xs"
              >
                +{{ relatedRules.length - 3 }}
              </Badge>
            </div>
            <p class="text-[11px] text-muted-foreground leading-relaxed m-0">
              {{
                isShowInShop
                  ? '已在公开礼物页展示（不可兑换）；限购、舰长免费与兑换门槛等自助兑换规则在此模式下不生效。'
                  : '公开礼物页自助兑换规则（限购、舰长免费、兑换门槛）在此模式下不生效。'
              }}
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2 pl-6">
          <Button
            type="button"
            variant="outline"
            size="xs"
            :loading="savingForJump"
            @click="emit('go-to-grants', 'manage')"
          >
            {{ isGrantOnlyDirty ? '保存并前往定向发放管理' : '前往定向发放管理' }}
            <ArrowRight class="size-3.5 ml-1" />
          </Button>
        </div>
      </div>

      <div
        v-else
        class="rounded-md border border-amber-500/40 bg-amber-500/8 p-3 space-y-2.5 text-xs"
      >
        <div class="flex items-start gap-2">
          <AlertTriangle class="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div class="space-y-1 min-w-0">
            <div class="font-medium text-foreground">
              {{
                relatedRules.length > 0
                  ? `已关联 ${relatedRules.length} 条发放规则，但均已停用`
                  : '尚未配置自动发放规则，观众目前无法获得该礼物'
              }}
            </div>
            <p class="text-[11px] text-muted-foreground leading-relaxed m-0">
              开启「仅限定向发放」后，自助兑换规则不会生效{{
                isShowInShop ? '（当前已勾选在公开礼物页仅作展示）' : '，且礼物默认不在公开礼物页展示'
              }}。请前往顶部「定向发放」标签页{{
                relatedRules.length > 0 ? '启用规则或手动定向发放' : '新建上舰自动发放规则或手动补发'
              }}；若希望舰长在公开礼物页自助免费兑换，请关闭上方开关。
            </p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 pl-6">
          <Button
            type="button"
            variant="outline"
            size="xs"
            :loading="savingForJump"
            @click="emit('go-to-grants', relatedRules.length > 0 ? 'manage' : 'create-rule')"
          >
            <Send class="size-3.5 mr-1" />
            {{
              isGrantOnlyDirty
                ? relatedRules.length > 0
                  ? '保存并前往定向发放'
                  : '保存并去配置自动规则'
                : relatedRules.length > 0
                  ? '前往定向发放启用规则'
                  : '去配置自动发放规则'
            }}
          </Button>
          <Button
            v-if="relatedRules.length === 0"
            type="button"
            variant="ghost"
            size="xs"
            :disabled="savingForJump"
            @click="emit('go-to-grants', 'manage')"
          >
            打开定向发放页
            <ArrowRight class="size-3.5 ml-1" />
          </Button>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormField label="重复兑换">
          <div class="flex items-center gap-2 min-h-8">
            <Checkbox
              id="goods-rebuy"
              :checked="Boolean(goods.isAllowRebuy)"
              @update:checked="(v) => (goods.isAllowRebuy = Boolean(v))"
            />
            <label
              for="goods-rebuy"
              class="text-xs cursor-pointer"
            >
              允许同一用户多次重复兑换
            </label>
          </div>
        </FormField>

        <div
          v-if="goods.isAllowRebuy"
          id="goods-max-buy-count"
        >
          <FormField label="单人最大兑换数量">
            <NumberField
              :model-value="goods.maxBuyCount ?? 1"
              :min="1"
              @update:model-value="goods.maxBuyCount = $event ?? 1"
            />
          </FormField>
        </div>
      </div>

      <!-- 舰长免费特权 -->
      <div class="rounded-md border p-3 bg-muted/20 space-y-3">
        <GuardMonthRulePicker
          v-model:months="currentSetting.guardFreeMonths"
          enable-checkbox-id="goods-guard-free"
          enable-label="允许舰长免费兑换"
          current-only-checkbox-id="goods-guard-free-current"
          current-only-label="当前在舰即可生效（不限特定上舰月份）"
          specific-title="指定上舰月份（在以下任意月份有上舰记录即可免费兑换）："
        >
          <template #header-extra>
            <GoodsInfoTooltip
              label="舰长免费特权说明"
              content="符合条件的舰长在兑换此礼物时无需消耗积分（仍受限购数量与库存限制）"
            />
          </template>

          <template #before-months>
            <FormField label="最低免费兑换等级">
              <template #hint>
                <GoodsHintList :items="GUARD_FREE_MIN_LEVEL_HINTS" />
              </template>
              <ToggleGroup
                type="single"
                size="xs"
                :model-value="String(currentSetting.allowGuardFreeMinLevel ?? GuardLevel.None)"
                @update:model-value="
                  (val) => val !== undefined && (currentSetting.allowGuardFreeMinLevel = Number(val) as GuardLevel)
                "
              >
                <ToggleGroupItem
                  v-for="opt in guardLevelOptions"
                  :key="opt.value"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </ToggleGroupItem>
              </ToggleGroup>
            </FormField>
          </template>
        </GuardMonthRulePicker>
      </div>

      <!-- 舰长门槛限制 -->
      <div class="rounded-md border p-3 bg-muted/20 space-y-3">
        <FormField label="兑换门槛 (最低舰长等级限制)">
          <template #hint>
            <GoodsHintList :items="GUARD_THRESHOLD_HINTS" />
          </template>
          <ToggleGroup
            type="single"
            size="xs"
            :model-value="String(currentSetting.allowGuardLevel ?? GuardLevel.None)"
            @update:model-value="
              (val) => val !== undefined && (currentSetting.allowGuardLevel = Number(val) as GuardLevel)
            "
          >
            <ToggleGroupItem
              v-for="opt in guardThresholdOptions"
              :key="opt.value"
              :value="String(opt.value)"
            >
              {{ opt.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <div
          v-if="(currentSetting.allowGuardLevel ?? GuardLevel.None) !== GuardLevel.None"
          class="pl-3 border-l-2 border-primary/30"
        >
          <GuardMonthRulePicker
            v-model:months="currentSetting.guardLevelMonths"
            enable-checkbox-id="goods-guard-level-limit"
            enable-label="限定特定上舰月份（不勾选则仅要求当前在舰）"
            current-only-checkbox-id="goods-guard-level-current"
            current-only-label="当前在舰即可"
            specific-title="指定上舰月份（在以下任意月份有上舰记录即可满足条件）："
          />
        </div>
      </div>
    </template>
  </div>
</template>
