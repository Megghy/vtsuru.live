import { SupportTicketType } from '@vtsuru/api/generated'
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@vtsuru/ui'
import { ImagePlus, X } from 'lucide-react'
import { useRef, type ChangeEvent } from 'react'

import type { PendingTicketImage } from './FeedbackDetailPanel'
import { SUPPORT_TICKET_MAX_IMAGES, SUPPORT_TICKET_TYPE_OPTIONS } from './supportTicket'

interface FeedbackCreateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  creating: boolean
  draftType: SupportTicketType
  draftTitle: string
  draftContent: string
  draftPublic: boolean
  draftEmailNotify: boolean
  draftImages: PendingTicketImage[]
  onDraftTypeChange: (type: SupportTicketType) => void
  onDraftTitleChange: (title: string) => void
  onDraftContentChange: (content: string) => void
  onDraftPublicChange: (val: boolean) => void
  onDraftEmailNotifyChange: (val: boolean) => void
  onAddFiles: (event: ChangeEvent<HTMLInputElement>) => void
  onRemoveImage: (id: string) => void
  onSubmit: () => void
}

export function FeedbackCreateDialog({
  open,
  onOpenChange,
  creating,
  draftType,
  draftTitle,
  draftContent,
  draftPublic,
  draftEmailNotify,
  draftImages,
  onDraftTypeChange,
  onDraftTitleChange,
  onDraftContentChange,
  onDraftPublicChange,
  onDraftEmailNotifyChange,
  onAddFiles,
  onRemoveImage,
  onSubmit,
}: FeedbackCreateDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>新建支持工单</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          <FormField
            label="类型"
            required
          >
            <Select
              value={String(draftType)}
              onValueChange={(v) => {
                if (v) onDraftTypeChange(Number(v) as SupportTicketType)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="选择类型" />
              </SelectTrigger>
              <SelectContent>
                {SUPPORT_TICKET_TYPE_OPTIONS.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={String(opt.value)}
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            label="标题"
            required
          >
            <Input
              maxLength={160}
              value={draftTitle}
              onChange={(e) => onDraftTitleChange(e.target.value)}
              placeholder="用一句话概括问题或建议"
            />
          </FormField>

          <FormField
            label="详细内容"
            required
          >
            <Textarea
              rows={5}
              maxLength={5000}
              value={draftContent}
              onChange={(e) => onDraftContentChange(e.target.value)}
              placeholder="说明发生了什么、如何复现，以及期望结果"
              className="resize-none"
            />
          </FormField>

          <FormField label={`图片附件（最多 ${SUPPORT_TICKET_MAX_IMAGES} 张）`}>
            <div className="space-y-2">
              {draftImages.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {draftImages.map((img) => (
                    <div
                      key={img.id}
                      className="relative size-14 rounded-md border border-border overflow-hidden"
                    >
                      <img
                        src={img.previewUrl}
                        alt={img.file.name}
                        className="size-full object-cover"
                      />
                      <Button
                        variant="secondary"
                        size="icon-xs"
                        className="absolute top-0.5 right-0.5 size-5 rounded-full"
                        aria-label="移除图片"
                        onClick={() => onRemoveImage(img.id)}
                      >
                        <X className="size-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={onAddFiles}
              />
              <Button
                variant="outline"
                disabled={creating || draftImages.length >= SUPPORT_TICKET_MAX_IMAGES}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="size-3.5" />
                <span>
                  添加截图 ({draftImages.length}/{SUPPORT_TICKET_MAX_IMAGES})
                </span>
              </Button>
            </div>
          </FormField>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <Checkbox
                checked={draftPublic}
                onCheckedChange={(checked) => onDraftPublicChange(Boolean(checked))}
              />
              <span>公开此工单</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <Checkbox
                checked={draftEmailNotify}
                onCheckedChange={(checked) => onDraftEmailNotifyChange(Boolean(checked))}
              />
              <span>站长回复时发送邮件</span>
            </label>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            disabled={creating}
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="brand"
            disabled={creating || !draftTitle.trim() || !draftContent.trim()}
            onClick={onSubmit}
          >
            {creating ? '提交中...' : '创建工单'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
