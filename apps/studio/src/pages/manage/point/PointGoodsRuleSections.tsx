import {
  Button,
  Checkbox,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  SimpleTooltip,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@vtsuru/ui'
import { Info, Plus, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'

import {
  fromDatetimeLocalValue,
  GuardLevel,
  toDatetimeLocalValue,
  type RequestPointGoodsModel,
  type TempGuardFreeDate,
} from './types'

interface GuardMonthRulePickerProps {
  months: TempGuardFreeDate[] | null | undefined
  onChange: (next: TempGuardFreeDate[] | null | undefined) => void
  enableCheckboxId: string
  enableLabel: string
  currentOnlyCheckboxId: string
  currentOnlyLabel: string
  specificTitle: string
  headerExtra?: ReactNode
  beforeMonths?: ReactNode
}

const INITIAL_YEAR = new Date().getFullYear()
const YEAR_OPTIONS = Array.from({ length: 10 }, (_, idx) => {
  const year = INITIAL_YEAR - 2 + idx
  return { label: `${year}年`, value: String(year) }
})
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, idx) => {
  const month = idx + 1
  return { label: `${month}月`, value: String(month) }
})

function getCurrentYearMonth(): TempGuardFreeDate {
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth() + 1 }
}

function GuardMonthRulePicker({
  months,
  onChange,
  enableCheckboxId,
  enableLabel,
  currentOnlyCheckboxId,
  currentOnlyLabel,
  specificTitle,
  headerExtra,
  beforeMonths,
}: GuardMonthRulePickerProps) {
  const yearOptions = YEAR_OPTIONS
  const monthOptions = MONTH_OPTIONS

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Checkbox
            id={enableCheckboxId}
            checked={months !== undefined && months !== null}
            onCheckedChange={(v) => onChange(v ? [getCurrentYearMonth()] : undefined)}
          />
          <label
            htmlFor={enableCheckboxId}
            className="text-xs font-medium cursor-pointer"
          >
            {enableLabel}
          </label>
        </div>
        {headerExtra}
      </div>

      {months !== undefined && months !== null && (
        <div className="space-y-3 pl-5 border-l-2 border-primary/30">
          {beforeMonths}
          <div className="flex items-center gap-2">
            <Checkbox
              id={currentOnlyCheckboxId}
              checked={months.length === 0}
              onCheckedChange={(v) => onChange(v ? [] : [getCurrentYearMonth()])}
            />
            <label
              htmlFor={currentOnlyCheckboxId}
              className="text-xs cursor-pointer"
            >
              {currentOnlyLabel}
            </label>
          </div>

          {months.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs text-muted-foreground">{specificTitle}</div>
              {months.map((ym, idx) => (
                <div
                  key={`ym-${idx}`}
                  className="flex items-center gap-2"
                >
                  <Select
                    value={String(ym.year)}
                    onValueChange={(val) => {
                      const num = Number(val)
                      if (!Number.isFinite(num)) return
                      onChange(months.map((item, i) => (i === idx ? { ...item, year: num } : item)))
                    }}
                  >
                    <SelectTrigger className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {yearOptions.map((y) => (
                        <SelectItem
                          key={y.value}
                          value={y.value}
                        >
                          {y.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={String(ym.month)}
                    onValueChange={(val) => {
                      const num = Number(val)
                      if (!Number.isFinite(num)) return
                      onChange(
                        months.map((item, i) => (i === idx ? { ...item, month: num } : item)),
                      )
                    }}
                  >
                    <SelectTrigger className="w-24">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {monthOptions.map((m) => (
                        <SelectItem
                          key={m.value}
                          value={m.value}
                        >
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="text-destructive"
                    disabled={months.length <= 1}
                    onClick={() => onChange(months.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => onChange([...months, getCurrentYearMonth()])}
              >
                <Plus className="size-3" />
                添加月份
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

interface GoodsScheduleSectionProps {
  goods: RequestPointGoodsModel
  onGoodsChange: (updater: (prev: RequestPointGoodsModel) => RequestPointGoodsModel) => void
}

export function GoodsScheduleSection({ goods, onGoodsChange }: GoodsScheduleSectionProps) {
  const hasDiscount = goods.discountPrice != null

  const setRatio = (ratio: number) => {
    const base = Number(goods.price ?? 0)
    onGoodsChange((prev) => ({
      ...prev,
      discountPrice: Math.max(0, Number((base * ratio).toFixed(2))),
    }))
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="space-y-2.5">
        <div className="flex-between">
          <span className="font-medium text-foreground">定时售卖时间窗</span>
          {(goods.saleStartTime || goods.saleEndTime) && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              onClick={() =>
                onGoodsChange((prev) => ({
                  ...prev,
                  saleStartTime: undefined,
                  saleEndTime: undefined,
                }))
              }
            >
              清空时间窗
            </Button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            label="开售时间"
            extra="留空表示立即开售"
          >
            <Input
              type="datetime-local"
              value={toDatetimeLocalValue(goods.saleStartTime)}
              onChange={(e) =>
                onGoodsChange((prev) => ({
                  ...prev,
                  saleStartTime: fromDatetimeLocalValue(e.target.value),
                }))
              }
            />
          </FormField>
          <FormField
            label="停售时间"
            extra="留空表示长期可售"
          >
            <Input
              type="datetime-local"
              value={toDatetimeLocalValue(goods.saleEndTime)}
              onChange={(e) =>
                onGoodsChange((prev) => ({
                  ...prev,
                  saleEndTime: fromDatetimeLocalValue(e.target.value),
                }))
              }
            />
          </FormField>
        </div>
      </div>

      <Separator />

      <div className="space-y-3">
        <div className="flex-between gap-2">
          <div className="flex items-center gap-2">
            <Checkbox
              id="goods-has-discount"
              checked={hasDiscount}
              onCheckedChange={(enabled) => {
                if (enabled) {
                  const suggested = Math.max(0, Math.floor((goods.price ?? 0) * 0.8))
                  onGoodsChange((prev) => ({ ...prev, discountPrice: suggested }))
                } else {
                  onGoodsChange((prev) => ({
                    ...prev,
                    discountPrice: undefined,
                    discountStartTime: undefined,
                    discountEndTime: undefined,
                  }))
                }
              }}
            />
            <label
              htmlFor="goods-has-discount"
              className="font-medium text-foreground cursor-pointer"
            >
              启用限时折扣价
            </label>
          </div>

          {hasDiscount && (goods.price ?? 0) > 0 && (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setRatio(0.9)}
              >
                9折
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setRatio(0.8)}
              >
                8折
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setRatio(0.5)}
              >
                5折
              </Button>
            </div>
          )}
        </div>

        {hasDiscount && (
          <div className="space-y-3 rounded-lg border border-border/70 p-3 bg-muted/20">
            <FormField
              label="折后积分"
              description="若礼物配置了多款式，所有款式在折扣期间将按同比例折算"
            >
              <NumberField
                min={0}
                value={goods.discountPrice ?? 0}
                onValueChange={(v) => onGoodsChange((prev) => ({ ...prev, discountPrice: v ?? 0 }))}
              />
            </FormField>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                label="折扣开始时间"
                extra="留空表示保存后立即生效"
              >
                <Input
                  type="datetime-local"
                  value={toDatetimeLocalValue(goods.discountStartTime)}
                  onChange={(e) =>
                    onGoodsChange((prev) => ({
                      ...prev,
                      discountStartTime: fromDatetimeLocalValue(e.target.value),
                    }))
                  }
                />
              </FormField>
              <FormField
                label="折扣结束时间"
                extra="留空表示持续特惠"
              >
                <Input
                  type="datetime-local"
                  value={toDatetimeLocalValue(goods.discountEndTime)}
                  onChange={(e) =>
                    onGoodsChange((prev) => ({
                      ...prev,
                      discountEndTime: fromDatetimeLocalValue(e.target.value),
                    }))
                  }
                />
              </FormField>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

interface GoodsPrivilegeSectionProps {
  goods: RequestPointGoodsModel
  onGoodsChange: (updater: (prev: RequestPointGoodsModel) => RequestPointGoodsModel) => void
}

export function GoodsPrivilegeSection({ goods, onGoodsChange }: GoodsPrivilegeSectionProps) {
  const setting = goods.setting

  return (
    <div className="space-y-4">
      <SettingRow
        title="仅限定向发放"
        description="开启后不在公开积分商城展示，也不支持观众自助兑换，仅用于上舰自动发放或主播手动定向发放"
        variant="compact"
      >
        <Switch
          checked={Boolean(setting.grantOnly)}
          onCheckedChange={(v) =>
            onGoodsChange((prev) => ({ ...prev, setting: { ...prev.setting, grantOnly: v } }))
          }
        />
      </SettingRow>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormField label="重复兑换">
          <div className="flex items-center gap-2 min-h-8">
            <Checkbox
              id="goods-rebuy"
              checked={Boolean(goods.isAllowRebuy)}
              onCheckedChange={(v) =>
                onGoodsChange((prev) => ({ ...prev, isAllowRebuy: Boolean(v) }))
              }
            />
            <label
              htmlFor="goods-rebuy"
              className="text-xs cursor-pointer"
            >
              允许同一用户多次重复兑换
            </label>
          </div>
        </FormField>

        {goods.isAllowRebuy && (
          <FormField label="单人最大兑换数量">
            <NumberField
              min={1}
              value={goods.maxBuyCount ?? 1}
              onValueChange={(v) => onGoodsChange((prev) => ({ ...prev, maxBuyCount: v ?? 1 }))}
            />
          </FormField>
        )}
      </div>

      <div className="rounded-md border border-border p-3 bg-muted/20 space-y-3">
        <GuardMonthRulePicker
          months={setting.guardFreeMonths}
          onChange={(next) =>
            onGoodsChange((prev) => ({
              ...prev,
              setting: { ...prev.setting, guardFreeMonths: next },
            }))
          }
          enableCheckboxId="goods-guard-free"
          enableLabel="允许舰长免费兑换"
          currentOnlyCheckboxId="goods-guard-free-current"
          currentOnlyLabel="当前在舰即可生效（不限特定上舰月份）"
          specificTitle="指定上舰月份（在以下任意月份有上舰记录即可免费兑换）："
          headerExtra={
            <SimpleTooltip content="符合条件的舰长在兑换此礼物时无需消耗积分（仍受限购数量与库存限制）">
              <Info className="size-3.5 text-muted-foreground cursor-help" />
            </SimpleTooltip>
          }
          beforeMonths={
            <FormField label="最低免费兑换等级">
              <ToggleGroup
                value={[String(setting.allowGuardFreeMinLevel ?? GuardLevel.None)]}
                onValueChange={(vals) => {
                  const next = vals[vals.length - 1]
                  if (next !== undefined) {
                    onGoodsChange((prev) => ({
                      ...prev,
                      setting: {
                        ...prev.setting,
                        allowGuardFreeMinLevel: Number(next) as GuardLevel,
                      },
                    }))
                  }
                }}
              >
                <ToggleGroupItem value={String(GuardLevel.None)}>不限</ToggleGroupItem>
                <ToggleGroupItem value={String(GuardLevel.Jianzhang)}>舰长</ToggleGroupItem>
                <ToggleGroupItem value={String(GuardLevel.Tidu)}>提督</ToggleGroupItem>
                <ToggleGroupItem value={String(GuardLevel.Zongdu)}>总督</ToggleGroupItem>
              </ToggleGroup>
            </FormField>
          }
        />
      </div>

      <div className="rounded-md border border-border p-3 bg-muted/20 space-y-3">
        <FormField label="兑换门槛 (最低舰长等级限制)">
          <ToggleGroup
            value={[String(setting.allowGuardLevel ?? GuardLevel.None)]}
            onValueChange={(vals) => {
              const next = vals[vals.length - 1]
              if (next !== undefined) {
                onGoodsChange((prev) => ({
                  ...prev,
                  setting: { ...prev.setting, allowGuardLevel: Number(next) as GuardLevel },
                }))
              }
            }}
          >
            <ToggleGroupItem value={String(GuardLevel.None)}>不限</ToggleGroupItem>
            <ToggleGroupItem value={String(GuardLevel.Jianzhang)}>舰长及以上</ToggleGroupItem>
            <ToggleGroupItem value={String(GuardLevel.Tidu)}>提督及以上</ToggleGroupItem>
            <ToggleGroupItem value={String(GuardLevel.Zongdu)}>仅总督</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        {(setting.allowGuardLevel ?? GuardLevel.None) !== GuardLevel.None && (
          <div className="pl-3 border-l-2 border-primary/30">
            <GuardMonthRulePicker
              months={setting.guardLevelMonths}
              onChange={(next) =>
                onGoodsChange((prev) => ({
                  ...prev,
                  setting: { ...prev.setting, guardLevelMonths: next },
                }))
              }
              enableCheckboxId="goods-guard-level-limit"
              enableLabel="限定特定上舰月份（不勾选则仅要求当前在舰）"
              currentOnlyCheckboxId="goods-guard-level-current"
              currentOnlyLabel="当前在舰即可"
              specificTitle="指定上舰月份（在以下任意月份有上舰记录即可满足条件）："
            />
          </div>
        )}
      </div>
    </div>
  )
}
