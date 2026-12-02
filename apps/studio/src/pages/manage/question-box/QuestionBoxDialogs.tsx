import {
  Badge,
  Button,
  confirm,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  Separator,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { ImagePlus, ShieldBan, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { getQuestionSenderLabel, type QABlockedSenders, type QAItem } from './types'

const MAX_REPLY_IMAGES = 9
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const QUICK_PHRASES = ['收到啦，谢谢提问！', '直播间已经读过啦~', '好问题，安排上了！'] as const

interface PendingImage {
  file: File
  previewUrl: string
}

function ReplyDialogForm({
  question,
  saving,
  onCancel,
  onSubmit,
}: {
  question: QAItem
  saving: boolean
  onCancel: () => void
  onSubmit: (id: number, message: string, files: File[]) => Promise<boolean>
}) {
  const [replyText, setReplyText] = useState(() => {
    const saved =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(`vtsuru-qa-reply-draft:${question.id}`)
        : null
    return saved ?? question.answer?.message ?? ''
  })
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([])
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (typeof localStorage === 'undefined') return
    const key = `vtsuru-qa-reply-draft:${question.id}`
    if (replyText.trim()) {
      localStorage.setItem(key, replyText)
    } else {
      localStorage.removeItem(key)
    }
  }, [question.id, replyText])

  const appendFiles = (list: FileList | File[]) => {
    const incoming = Array.from(list)
    setPendingImages((prev) => {
      const next = [...prev]
      for (const file of incoming) {
        if (!file.type.startsWith('image/')) {
          toast.warning(`「${file.name}」不是有效的图片格式`)
          continue
        }
        if (file.size > MAX_IMAGE_BYTES) {
          toast.warning(`图片「${file.name}」不能超过 10MB`)
          continue
        }
        if (next.length >= MAX_REPLY_IMAGES) {
          toast.warning(`最多只能附加 ${MAX_REPLY_IMAGES} 张图片`)
          break
        }
        next.push({ file, previewUrl: URL.createObjectURL(file) })
      }
      return next
    })
  }

  const removeImage = (idx: number) => {
    setPendingImages((prev) => {
      const target = prev[idx]
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((_, i) => i !== idx)
    })
  }

  const handleSubmit = async () => {
    if (!replyText.trim() || saving) return
    const files = pendingImages.map((p) => p.file)
    const ok = await onSubmit(question.id, replyText.trim(), files)
    if (ok) {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(`vtsuru-qa-reply-draft:${question.id}`)
      }
      for (const item of pendingImages) {
        URL.revokeObjectURL(item.previewUrl)
      }
      onCancel()
    }
  }

  return (
    <>
      <div className="space-y-3 py-1">
        <div className="flex-between text-xs text-muted-foreground">
          <span>{getQuestionSenderLabel(question)}</span>
          {question.tag ? <Badge variant="secondary">#{question.tag}</Badge> : null}
        </div>

        <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-foreground whitespace-pre-wrap break-words max-h-36 overflow-y-auto scrollbar-thin">
          {question.question.message}
        </div>

        <Separator />

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-muted-foreground">快捷短语：</span>
          {QUICK_PHRASES.map((phrase) => (
            <Button
              key={phrase}
              size="xs"
              variant="outline"
              onClick={() =>
                setReplyText((prev) => (prev.trim() ? `${prev.trim()}\n${phrase}` : phrase))
              }
            >
              {phrase}
            </Button>
          ))}
        </div>

        <Textarea
          rows={5}
          maxLength={10000}
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault()
              void handleSubmit()
            }
          }}
          onPaste={(e) => {
            const items = e.clipboardData?.items
            if (!items) return
            const files: File[] = []
            for (const item of items) {
              if (item.kind === 'file' && item.type.startsWith('image/')) {
                const f = item.getAsFile()
                if (f) files.push(f)
              }
            }
            if (files.length > 0) appendFiles(files)
          }}
          placeholder="输入回复内容（支持粘贴图片、Ctrl + Enter 快捷发送）..."
        />

        <div className="flex-between gap-2 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                if (e.target.files?.length) appendFiles(e.target.files)
                e.target.value = ''
              }}
            />
            <Button
              size="xs"
              variant="outline"
              disabled={pendingImages.length >= MAX_REPLY_IMAGES}
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="size-3.5" />
              添加附图 ({pendingImages.length}/{MAX_REPLY_IMAGES})
            </Button>
            {question.answerImages?.length && pendingImages.length === 0 ? (
              <span>已附 {question.answerImages.length} 张图（上传新图将替换）</span>
            ) : null}
          </div>
          <span className="tabular-nums">{replyText.length} / 10000</span>
        </div>

        {pendingImages.length > 0 ? (
          <div className="flex items-center gap-2 flex-wrap pt-1">
            {pendingImages.map((item, idx) => (
              <div
                key={item.previewUrl}
                className="relative rounded-md overflow-hidden border border-border size-16 bg-muted/40"
              >
                <img
                  src={item.previewUrl}
                  alt=""
                  className="size-full object-cover"
                />
                <Button
                  size="icon-xs"
                  variant="secondary"
                  aria-label="移除图片"
                  className="absolute top-0.5 right-0.5 rounded-full"
                  onClick={() => removeImage(idx)}
                >
                  <X className="size-2.5" />
                </Button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <DialogFooter className="flex-between sm:justify-between w-full pt-2">
        <span className="text-[11px] text-muted-foreground">按 Ctrl + Enter 快捷发送</span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => {
              for (const item of pendingImages) URL.revokeObjectURL(item.previewUrl)
              onCancel()
            }}
          >
            取消
          </Button>
          <Button
            variant="brand"
            disabled={!replyText.trim() || saving}
            onClick={() => void handleSubmit()}
          >
            {saving ? '发送中...' : question.answer ? '保存修改' : '发送回复'}
          </Button>
        </div>
      </DialogFooter>
    </>
  )
}

export function QuestionReplyDialog({
  open,
  onOpenChange,
  question,
  saving,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  question: QAItem | null
  saving: boolean
  onSubmit: (id: number, message: string, files: File[]) => Promise<boolean>
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>{question?.answer ? '修改回复' : '回复提问'}</DialogTitle>
          <DialogDescription>
            {question ? `正在回复给：${getQuestionSenderLabel(question)}` : ''}
          </DialogDescription>
        </DialogHeader>
        {open && question ? (
          <ReplyDialogForm
            key={question.id}
            question={question}
            saving={saving}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export function BlockedSendersDialog({
  open,
  onOpenChange,
  blockedSenders,
  updating,
  onUnblockUid,
  onClearAnonymous,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  blockedSenders: QABlockedSenders
  updating: boolean
  onUnblockUid: (uid: number) => Promise<void>
  onClearAnonymous: () => Promise<void>
}) {
  const handleClearConfirm = async () => {
    const ok = await confirm({
      title: '清空匿名黑名单？',
      description: '清空后之前被拉黑的匿名来源将恢复投稿权限。',
      confirmText: '确认清空',
      destructive: true,
    })
    if (ok) await onClearAnonymous()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldBan className="size-4 text-muted-foreground" />
            已屏蔽提问来源管理
          </DialogTitle>
          <DialogDescription>
            管理通过匿名哈希或 B 站 UID 拉黑的提问来源；站内注册用户黑名单请在系统设置管理。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-xs">
          <div className="flex-between rounded-md border border-border bg-muted/25 px-3 py-2.5">
            <div>
              <div className="font-medium text-foreground">匿名来源黑名单</div>
              <div className="text-[11px] text-muted-foreground">
                当前已屏蔽 {blockedSenders.anonymousHashCount} 个匿名指纹
              </div>
            </div>
            <Button
              size="xs"
              variant="outline"
              disabled={updating || blockedSenders.anonymousHashCount === 0}
              onClick={() => void handleClearConfirm()}
            >
              清空匿名屏蔽
            </Button>
          </div>

          <div className="space-y-2">
            <div className="font-medium text-foreground">
              已屏蔽的 B 站 UID ({blockedSenders.blockedBiliUids.length})
            </div>
            {blockedSenders.blockedBiliUids.length === 0 ? (
              <Empty
                title="暂无已屏蔽的 B 站 UID"
                className="py-4"
              />
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto scrollbar-thin">
                {blockedSenders.blockedBiliUids.map((uid) => (
                  <Badge
                    key={uid}
                    variant="outline"
                    className="gap-1 pr-1 tabular-nums"
                  >
                    <span>UID {uid}</span>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      disabled={updating}
                      aria-label={`解除 UID ${uid} 拉黑`}
                      onClick={() => void onUnblockUid(uid)}
                    >
                      <X className="size-2.5" />
                    </Button>
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
