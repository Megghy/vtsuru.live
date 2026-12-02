import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  NumberField,
} from '@vtsuru/ui'
import { AlertTriangle } from 'lucide-react'

import type { ResponsePointUserModel } from './types'

export const RESET_CONFIRM_TEXT = '我确认删除'

interface GivePointDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  presetTargetUser: ResponsePointUserModel | null
  onClearPreset: () => void
  manualUidInput: string
  onManualUidChange: (val: string) => void
  addPointCount: number
  onAddPointCountChange: (val: number) => void
  addPointReason: string
  onAddPointReasonChange: (val: string) => void
  isSubmitting: boolean
  canSubmit: boolean
  onSubmit: () => void
}

export function GivePointDialog({
  open,
  onOpenChange,
  presetTargetUser,
  onClearPreset,
  manualUidInput,
  onManualUidChange,
  addPointCount,
  onAddPointCountChange,
  addPointReason,
  onAddPointReasonChange,
  isSubmitting,
  canSubmit,
  onSubmit,
}: GivePointDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold">给予 / 扣除积分</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          {presetTargetUser ? (
            <div className="flex-between p-2.5 rounded-lg border border-border bg-muted/30 text-xs">
              <div>
                <span className="font-semibold text-foreground block">
                  {presetTargetUser.info?.name || '未知用户'}
                </span>
                <span className="text-muted-foreground font-mono text-[11px]">
                  当前积分: {Number(presetTargetUser.point.toFixed(1))}
                </span>
              </div>
              <Button
                variant="ghost"
                size="xs"
                onClick={onClearPreset}
              >
                更换用户
              </Button>
            </div>
          ) : (
            <FormField
              label="目标 B 站用户 UID"
              required
            >
              <Input
                value={manualUidInput}
                onChange={(e) => onManualUidChange(e.target.value)}
                placeholder="请输入 B 站用户数字 UID"
                className="font-mono"
              />
            </FormField>
          )}

          <FormField
            label="积分数量"
            description="正数为给予，负数为扣除"
          >
            <NumberField
              value={addPointCount}
              onValueChange={(v) => onAddPointCountChange(v ?? 0)}
              placeholder="输入要给予或扣除的积分"
            />
          </FormField>

          <FormField label="备注说明 (选填)">
            <Input
              value={addPointReason}
              onChange={(e) => onAddPointReasonChange(e.target.value)}
              placeholder="请输入备注"
              maxLength={100}
            />
          </FormField>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="brand"
            disabled={isSubmitting || !canSubmit}
            onClick={onSubmit}
          >
            {addPointCount === 0 ? '确定' : addPointCount > 0 ? '确认给予' : '确认扣除'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface SeasonResetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  seasonNameInput: string
  onSeasonNameChange: (val: string) => void
  seasonCarryOverPercent: number
  onCarryOverPercentChange: (val: number) => void
  totalBefore: number
  estimatedAfter: number
  seasonUpdateSetting: boolean
  onUpdateSettingChange: (val: boolean) => void
  isSubmitting: boolean
  onSubmit: () => void
}

export function SeasonResetDialog({
  open,
  onOpenChange,
  seasonNameInput,
  onSeasonNameChange,
  seasonCarryOverPercent,
  onCarryOverPercentChange,
  totalBefore,
  estimatedAfter,
  seasonUpdateSetting,
  onUpdateSettingChange,
  isSubmitting,
  onSubmit,
}: SeasonResetDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold">赛季结算与积分结转</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            按指定比例保留观众当前积分（例如
            20%），清除溢出部分并写入结算流水，同时保留用户账号与连续签到记录。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3.5 py-2 text-xs">
          <FormField label="新赛季 / 结算标识 (选填)">
            <Input
              value={seasonNameInput}
              onChange={(e) => onSeasonNameChange(e.target.value)}
              placeholder="例如: 2026 夏日祭 S2"
              maxLength={64}
            />
          </FormField>
          <FormField
            label="积分结转比例 (%)"
            extra={
              <span className="inline-flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => onCarryOverPercentChange(0)}
                >
                  清零 0%
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => onCarryOverPercentChange(20)}
                >
                  20%
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => onCarryOverPercentChange(50)}
                >
                  50%
                </Button>
              </span>
            }
          >
            <NumberField
              min={0}
              max={100}
              value={seasonCarryOverPercent}
              onValueChange={(v) => onCarryOverPercentChange(v ?? 0)}
            />
          </FormField>
          <div className="p-2.5 rounded-lg border border-border/70 bg-muted/30 space-y-1">
            <div className="flex-between">
              <span className="text-muted-foreground">结算前总积分</span>
              <span className="font-mono font-semibold">{totalBefore}</span>
            </div>
            <div className="flex-between">
              <span className="text-muted-foreground">预计结转后总积分</span>
              <span className="font-mono font-semibold text-primary">{estimatedAfter}</span>
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={seasonUpdateSetting}
              onCheckedChange={(v) => onUpdateSettingChange(Boolean(v))}
            />
            <span>同步记录当前赛季名称与默认结转比例到积分规则</span>
          </label>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="brand"
            disabled={isSubmitting}
            onClick={onSubmit}
          >
            确认执行结算
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface ResetAllPointsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  confirmText: string
  onConfirmTextChange: (val: string) => void
  isSubmitting: boolean
  onSubmit: () => void
}

export function ResetAllPointsDialog({
  open,
  onOpenChange,
  confirmText,
  onConfirmTextChange,
  isSubmitting,
  onSubmit,
}: ResetAllPointsDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm text-destructive flex items-center gap-2">
            <AlertTriangle className="size-4" />
            重置所有用户积分
          </DialogTitle>
          <DialogDescription className="text-xs text-destructive">
            警告：此操作将清空所有用户的积分记录，且不可恢复！
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2 text-xs">
          <p className="text-foreground m-0">
            请输入 <strong className="text-destructive">"{RESET_CONFIRM_TEXT}"</strong> 以确认操作
          </p>
          <Input
            value={confirmText}
            onChange={(e) => onConfirmTextChange(e.target.value)}
            placeholder="请输入确认文本"
          />
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="destructive"
            disabled={isSubmitting || confirmText !== RESET_CONFIRM_TEXT}
            onClick={onSubmit}
          >
            确认重置所有用户积分
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
