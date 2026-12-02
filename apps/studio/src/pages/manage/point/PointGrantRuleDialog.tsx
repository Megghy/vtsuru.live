import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@vtsuru/ui'

import {
  getGoodsTypeText,
  GrantLimitMode,
  GuardLevel,
  GuardLevelMatchMode,
  GuardQuantityMode,
  type ResponsePointGoodsModel,
  type ResponseSubPointGoodsModel,
} from './types'

export interface RuleFormState {
  id?: number
  name: string
  enabled: boolean
  guardLevel: GuardLevel
  guardMatchMode: GuardLevelMatchMode
  goodsId: string
  subItemId: string
  quantityMode: GuardQuantityMode
  quantity: number
  limitMode: GrantLimitMode
  expireDays: number
  remark: string
}

interface PointGrantRuleDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  ruleForm: RuleFormState
  onRuleFormChange: (updater: (prev: RuleFormState) => RuleFormState) => void
  selectableGoods: ResponsePointGoodsModel[]
  formSubItems: ResponseSubPointGoodsModel[]
  savingRule: boolean
  onSave: () => void
}

export function PointGrantRuleDialog({
  open,
  onOpenChange,
  ruleForm,
  onRuleFormChange,
  selectableGoods,
  formSubItems,
  savingRule,
  onSave,
}: PointGrantRuleDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-lg max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold">
            {ruleForm.id ? '编辑上舰自动发放规则' : '新建上舰自动发放规则'}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            设置观众上舰后自动发放到其待领取信箱的积分礼物与多月策略。
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin pr-1 space-y-3.5">
          <FormField
            label="规则名称"
            description="留空将根据舰长等级和礼物名称自动生成"
          >
            <Input
              value={ruleForm.name}
              maxLength={120}
              placeholder="例如：月度舰长礼自动发放"
              onChange={(e) => onRuleFormChange((prev) => ({ ...prev, name: e.target.value }))}
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label="触发大航海等级"
              required
            >
              <ToggleGroup
                className="w-full grid grid-cols-3"
                value={[String(ruleForm.guardLevel)]}
                onValueChange={(vals) => {
                  const v = vals[vals.length - 1]
                  if (v !== undefined) {
                    onRuleFormChange((prev) => ({
                      ...prev,
                      guardLevel: Number(v) as GuardLevel,
                    }))
                  }
                }}
              >
                <ToggleGroupItem value={String(GuardLevel.Jianzhang)}>舰长</ToggleGroupItem>
                <ToggleGroupItem value={String(GuardLevel.Tidu)}>提督</ToggleGroupItem>
                <ToggleGroupItem value={String(GuardLevel.Zongdu)}>总督</ToggleGroupItem>
              </ToggleGroup>
            </FormField>

            <FormField
              label="等级匹配方式"
              required
            >
              <ToggleGroup
                className="w-full grid grid-cols-2"
                value={[String(ruleForm.guardMatchMode)]}
                onValueChange={(vals) => {
                  const v = vals[vals.length - 1]
                  if (v !== undefined) {
                    onRuleFormChange((prev) => ({
                      ...prev,
                      guardMatchMode: Number(v) as GuardLevelMatchMode,
                    }))
                  }
                }}
              >
                <ToggleGroupItem value={String(GuardLevelMatchMode.Exact)}>
                  仅该等级
                </ToggleGroupItem>
                <ToggleGroupItem value={String(GuardLevelMatchMode.AtLeast)}>
                  该等级及以上
                </ToggleGroupItem>
              </ToggleGroup>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label="关联积分礼物"
              required
            >
              <Select
                value={ruleForm.goodsId}
                onValueChange={(v) => {
                  if (!v) return
                  const nextGoods = selectableGoods.find((g) => String(g.id) === String(v))
                  const firstSub = nextGoods?.subItems?.[0]
                  onRuleFormChange((prev) => ({
                    ...prev,
                    goodsId: String(v),
                    subItemId: firstSub ? String(firstSub.id) : '',
                  }))
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="选择积分礼物" />
                </SelectTrigger>
                <SelectContent>
                  {selectableGoods.map((item) => (
                    <SelectItem
                      key={item.id}
                      value={String(item.id)}
                    >
                      [{getGoodsTypeText(item.type)}] {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            {formSubItems.length > 0 && (
              <FormField
                label="发放款式"
                required
              >
                <Select
                  value={ruleForm.subItemId}
                  onValueChange={(v) =>
                    v && onRuleFormChange((prev) => ({ ...prev, subItemId: String(v) }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="选择款式" />
                  </SelectTrigger>
                  <SelectContent>
                    {formSubItems.map((sub) => (
                      <SelectItem
                        key={sub.id}
                        value={String(sub.id)}
                      >
                        {sub.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label="多月连开发放策略"
              description="当观众一次开通多月大航海时的发放份数规则"
            >
              <ToggleGroup
                className="w-full grid grid-cols-2"
                value={[String(ruleForm.quantityMode)]}
                onValueChange={(vals) => {
                  const v = vals[vals.length - 1]
                  if (v !== undefined) {
                    onRuleFormChange((prev) => ({
                      ...prev,
                      quantityMode: Number(v) as GuardQuantityMode,
                    }))
                  }
                }}
              >
                <ToggleGroupItem value={String(GuardQuantityMode.Fixed)}>
                  按次固定发
                </ToggleGroupItem>
                <ToggleGroupItem value={String(GuardQuantityMode.PerMonth)}>
                  按月数翻倍
                </ToggleGroupItem>
              </ToggleGroup>
            </FormField>

            <FormField
              label={
                ruleForm.quantityMode === GuardQuantityMode.PerMonth
                  ? '每月发放份数'
                  : '单次发放份数'
              }
              required
            >
              <NumberField
                min={1}
                max={99}
                value={ruleForm.quantity}
                onValueChange={(v) => onRuleFormChange((prev) => ({ ...prev, quantity: v ?? 1 }))}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="同一观众限领频次">
              <ToggleGroup
                className="w-full grid grid-cols-3"
                value={[String(ruleForm.limitMode)]}
                onValueChange={(vals) => {
                  const v = vals[vals.length - 1]
                  if (v !== undefined) {
                    onRuleFormChange((prev) => ({
                      ...prev,
                      limitMode: Number(v) as GrantLimitMode,
                    }))
                  }
                }}
              >
                <ToggleGroupItem value={String(GrantLimitMode.Unlimited)}>每次都发</ToggleGroupItem>
                <ToggleGroupItem value={String(GrantLimitMode.OncePerMonth)}>
                  每月 1 次
                </ToggleGroupItem>
                <ToggleGroupItem value={String(GrantLimitMode.OnceForever)}>
                  终生 1 次
                </ToggleGroupItem>
              </ToggleGroup>
            </FormField>

            <FormField
              label="领取有效期 (天)"
              description="填 0 为永不过期，超时未领自动退还库存"
            >
              <NumberField
                min={0}
                max={3650}
                value={ruleForm.expireDays}
                onValueChange={(v) => onRuleFormChange((prev) => ({ ...prev, expireDays: v ?? 0 }))}
              />
            </FormField>
          </div>

          <FormField label="附带留言（可选）">
            <Input
              value={ruleForm.remark}
              maxLength={300}
              placeholder="留空默认提示「开通 X 个月舰长自动发放」"
              onChange={(e) => onRuleFormChange((prev) => ({ ...prev, remark: e.target.value }))}
            />
          </FormField>

          <SettingRow
            title="保存后立即启用规则"
            variant="compact"
          >
            <Switch
              checked={ruleForm.enabled}
              onCheckedChange={(v) =>
                onRuleFormChange((prev) => ({ ...prev, enabled: Boolean(v) }))
              }
            />
          </SettingRow>
        </div>

        <DialogFooter className="pt-2 border-t border-border/60">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="brand"
            disabled={savingRule || !ruleForm.goodsId}
            onClick={onSave}
          >
            {savingRule ? '保存中...' : '保存规则'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
