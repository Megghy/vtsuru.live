import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Spin,
  Textarea,
} from '@vtsuru/ui'
import { useState } from 'react'

const QUICK_REASONS = [
  '与本期主题不符',
  '视频时长或画质不合适',
  '内容重复',
  '存在版权或直播风险',
] as const

interface VideoRejectReasonDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  count: number
  targetTitle?: string
  loading?: boolean
  onConfirm: (reason: string) => void | Promise<void>
}

function RejectReasonBody({
  count,
  targetTitle,
  loading,
  onCancel,
  onConfirm,
}: {
  count: number
  targetTitle?: string
  loading: boolean
  onCancel: () => void
  onConfirm: (reason: string) => void | Promise<void>
}) {
  const [reason, setReason] = useState('')

  return (
    <>
      <DialogHeader>
        <DialogTitle>{count > 1 ? `批量拒绝 ${count} 个视频` : '拒绝该投稿'}</DialogTitle>
        <DialogDescription>
          {targetTitle
            ? `视频：${targetTitle}`
            : '可选填写拒绝理由，已绑定 B 站的投稿观众可在投稿页查看状态与理由。'}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3 py-1">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_REASONS.map((preset) => (
            <Button
              key={preset}
              type="button"
              variant={reason === preset ? 'secondary' : 'outline'}
              size="xs"
              onClick={() => setReason(preset)}
            >
              {preset}
            </Button>
          ))}
        </div>

        <FormField
          label="拒绝理由（选填）"
          extra={`${reason.length}/100`}
        >
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={100}
            placeholder="留空则直接拒绝，不附带理由"
          />
        </FormField>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          disabled={loading}
          onClick={onCancel}
        >
          取消
        </Button>
        <Button
          type="button"
          variant="destructive"
          disabled={loading}
          onClick={() => void onConfirm(reason.trim())}
        >
          {loading ? <Spin /> : null}
          确认拒绝
        </Button>
      </DialogFooter>
    </>
  )
}

export function VideoRejectReasonDialog({
  open,
  onOpenChange,
  count,
  targetTitle,
  loading = false,
  onConfirm,
}: VideoRejectReasonDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        {open ? (
          <RejectReasonBody
            key={`${count}:${targetTitle ?? ''}`}
            count={count}
            targetTitle={targetTitle}
            loading={loading}
            onCancel={() => onOpenChange(false)}
            onConfirm={onConfirm}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
