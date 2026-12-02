import { QueueFrom, type ResponseQueueModel } from '@vtsuru/api/generated'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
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
} from '@vtsuru/ui'
import { useState } from 'react'

import { getGuardLabel, getPaymentSummary } from './types'

export function QueueMemberBadges({
  item,
  showPayment,
  showFanMedal,
}: {
  item: ResponseQueueModel
  showPayment: boolean
  showFanMedal: boolean
}) {
  const guard = getGuardLabel(item.user?.guard_level)
  const payment = getPaymentSummary(item)

  return (
    <>
      {item.isPinned ? (
        <Badge
          variant="brand"
          size="xs"
        >
          置顶
        </Badge>
      ) : null}
      {guard ? (
        <Badge
          variant="secondary"
          size="xs"
        >
          {guard}
        </Badge>
      ) : null}
      {showFanMedal && (item.user?.fans_medal_level ?? 0) > 0 ? (
        <Badge
          variant={item.user?.fans_medal_wearing_status ? 'brand' : 'outline'}
          size="xs"
        >
          {item.user?.fans_medal_name || '粉丝牌'} Lv.{item.user?.fans_medal_level}
        </Badge>
      ) : null}
      {showPayment && payment.mysteryText ? (
        <Badge
          variant="warning"
          size="xs"
        >
          {payment.mysteryText}
        </Badge>
      ) : null}
      {showPayment && payment.giftPriceText ? (
        <Badge
          variant={item.from === QueueFrom.SC ? 'warning' : 'destructive'}
          size="xs"
        >
          {item.from === QueueFrom.SC
            ? `SC ¥${payment.giftPriceText}`
            : `¥${payment.giftPriceText}`}
        </Badge>
      ) : null}
      {item.from === QueueFrom.Web ? (
        <Badge
          variant="success"
          size="xs"
        >
          网页排队
        </Badge>
      ) : item.from === QueueFrom.SC && !payment.giftPriceText ? (
        <Badge
          variant="warning"
          size="xs"
        >
          SC
        </Badge>
      ) : item.from === QueueFrom.Manual ? (
        <Badge
          variant="secondary"
          size="xs"
        >
          手动添加
        </Badge>
      ) : null}
      {item.priorityLevel > 0 ? (
        <Badge
          variant="default"
          size="xs"
        >
          插队{item.priorityLevel > 1 ? ` ×${item.priorityLevel}` : ''}
        </Badge>
      ) : null}
      {(item.pointCost ?? 0) > 0 ? (
        <Badge
          variant="secondary"
          size="xs"
        >
          {item.pointCost} 积分
        </Badge>
      ) : null}
      {item.pointRefunded ? (
        <Badge
          variant="success"
          size="xs"
        >
          已退积分
        </Badge>
      ) : null}
    </>
  )
}

export function QueueEditItemDialog({
  item,
  isLoading,
  onClose,
  onSave,
}: {
  item: ResponseQueueModel | null
  isLoading: boolean
  onClose: () => void
  onSave: (
    id: number,
    payload: { content: string | null; userName: string | null },
  ) => Promise<boolean>
}) {
  const [editName, setEditName] = useState('')
  const [editContent, setEditContent] = useState('')
  const [lastItemId, setLastItemId] = useState<number | null>(null)

  const currentId = item?.id ?? null
  if (currentId !== lastItemId) {
    setLastItemId(currentId)
    setEditName(item?.user?.name ?? '')
    setEditContent(item?.content ?? '')
  }

  const handleSave = async () => {
    if (!item) return
    const ok = await onSave(item.id, {
      content: editContent.trim() || null,
      userName: item.from === QueueFrom.Manual ? editName.trim() || null : null,
    })
    if (ok) onClose()
  }

  return (
    <Dialog
      open={Boolean(item)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>编辑排队备注 / 游戏 ID</DialogTitle>
          <DialogDescription>
            为「{item?.user?.name || '该观众'}」补充或修改游戏 ID、大区、位置等上号信息。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-1">
          {item?.from === QueueFrom.Manual ? (
            <FormField label="观众昵称">
              <Input
                value={editName}
                maxLength={30}
                placeholder="输入观众昵称"
                onChange={(e) => setEditName(e.target.value)}
              />
            </FormField>
          ) : null}
          <FormField label="游戏 ID / 备注（最多 100 字）">
            <Input
              value={editContent}
              maxLength={100}
              placeholder="例如：艾欧尼亚 #1234 / 补位辅助"
              onChange={(e) => setEditContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSave()
              }}
            />
          </FormField>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
          >
            取消
          </Button>
          <Button
            disabled={isLoading}
            onClick={() => void handleSave()}
          >
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function QueueActionDialogs({
  cancelItem,
  onCloseCancelItem,
  onConfirmCancelItem,
  blockTarget,
  onCloseBlockTarget,
  onConfirmBlockTarget,
  cancelAllOpen,
  onCancelAllOpenChange,
  activeCount,
  hasRefundableActive,
  onConfirmCancelAll,
  batchCancelOpen,
  onBatchCancelOpenChange,
  selectedIds,
  hasRefundableSelected,
  onConfirmBatchCancel,
}: {
  cancelItem: ResponseQueueModel | null
  onCloseCancelItem: () => void
  onConfirmCancelItem: (item: ResponseQueueModel, refundPoint: boolean) => Promise<void>
  blockTarget: ResponseQueueModel | null
  onCloseBlockTarget: () => void
  onConfirmBlockTarget: (item: ResponseQueueModel) => Promise<void>
  cancelAllOpen: boolean
  onCancelAllOpenChange: (open: boolean) => void
  activeCount: number
  hasRefundableActive: boolean
  onConfirmCancelAll: (refundPoint: boolean) => Promise<void>
  batchCancelOpen: boolean
  onBatchCancelOpenChange: (open: boolean) => void
  selectedIds: number[]
  hasRefundableSelected: boolean
  onConfirmBatchCancel: (refundPoint: boolean) => Promise<void>
}) {
  const [refundItem, setRefundItem] = useState(false)
  const [lastCancelId, setLastCancelId] = useState<number | null>(null)
  const [refundAll, setRefundAll] = useState(false)
  const [lastAllOpen, setLastAllOpen] = useState(false)
  const [refundBatch, setRefundBatch] = useState(false)
  const [lastBatchOpen, setLastBatchOpen] = useState(false)

  const cancelId = cancelItem?.id ?? null
  if (cancelId !== lastCancelId) {
    setLastCancelId(cancelId)
    setRefundItem(
      Boolean(cancelItem && (cancelItem.pointCost ?? 0) > 0 && !cancelItem.pointRefunded),
    )
  }
  if (cancelAllOpen !== lastAllOpen) {
    setLastAllOpen(cancelAllOpen)
    if (cancelAllOpen) setRefundAll(hasRefundableActive)
  }
  if (batchCancelOpen !== lastBatchOpen) {
    setLastBatchOpen(batchCancelOpen)
    if (batchCancelOpen) setRefundBatch(hasRefundableSelected)
  }

  return (
    <>
      <AlertDialog
        open={Boolean(cancelItem)}
        onOpenChange={(open) => {
          if (!open) onCloseCancelItem()
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>取消此排队？</AlertDialogTitle>
            <AlertDialogDescription>
              确定要将「{cancelItem?.user?.name || '该观众'}」从当前队列中取消吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          {cancelItem && (cancelItem.pointCost ?? 0) > 0 && !cancelItem.pointRefunded ? (
            <label className="flex items-center gap-2 rounded-md border border-border bg-muted/30 p-2.5 text-xs cursor-pointer select-none">
              <Checkbox
                checked={refundItem}
                onCheckedChange={(v) => setRefundItem(Boolean(v))}
              />
              <span>同时退回观众消耗的 {cancelItem.pointCost} 积分</span>
            </label>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>保留</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                if (!cancelItem) return
                const canRefund = Boolean(
                  (cancelItem.pointCost ?? 0) > 0 && !cancelItem.pointRefunded,
                )
                await onConfirmCancelItem(cancelItem, canRefund && refundItem)
                onCloseCancelItem()
              }}
            >
              确认取消
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(blockTarget)}
        onOpenChange={(open) => {
          if (!open) onCloseBlockTarget()
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>拉黑用户？</AlertDialogTitle>
            <AlertDialogDescription>
              确定要将「{blockTarget?.user?.name}」加入 B 站黑名单并取消其当前排队吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                if (!blockTarget) return
                await onConfirmBlockTarget(blockTarget)
                onCloseBlockTarget()
              }}
            >
              确认拉黑
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={cancelAllOpen}
        onOpenChange={onCancelAllOpenChange}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>取消全部当前排队？</AlertDialogTitle>
            <AlertDialogDescription>
              确定取消当前排队中的 {activeCount} 位观众吗？记录将进入历史列表。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {hasRefundableActive ? (
            <label className="flex items-center gap-2 rounded-md border border-border bg-muted/30 p-2.5 text-xs cursor-pointer select-none">
              <Checkbox
                checked={refundAll}
                onCheckedChange={(v) => setRefundAll(Boolean(v))}
              />
              <span>同时退回尚未退款的积分消费</span>
            </label>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>保留</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                await onConfirmCancelAll(hasRefundableActive && refundAll)
                onCancelAllOpenChange(false)
              }}
            >
              确认取消全部
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={batchCancelOpen}
        onOpenChange={onBatchCancelOpenChange}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>批量取消选中的排队？</AlertDialogTitle>
            <AlertDialogDescription>
              确定将选中的 {selectedIds.length} 条排队记录标记为「已取消」吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          {hasRefundableSelected ? (
            <label className="flex items-center gap-2 rounded-md border border-border bg-muted/30 p-2.5 text-xs cursor-pointer select-none">
              <Checkbox
                checked={refundBatch}
                onCheckedChange={(v) => setRefundBatch(Boolean(v))}
              />
              <span>同时退回选中记录中已消费的积分</span>
            </label>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                await onConfirmBatchCancel(hasRefundableSelected && refundBatch)
                onBatchCancelOpenChange(false)
              }}
            >
              确认取消 ({selectedIds.length})
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
