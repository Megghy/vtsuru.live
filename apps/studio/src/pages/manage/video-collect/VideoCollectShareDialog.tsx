import {
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  QrCodeCanvas,
  toast,
} from '@vtsuru/ui'
import { Download } from 'lucide-react'
import { useRef } from 'react'

import { downloadDataUrl } from './utils'

interface VideoCollectShareDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  shareUrl: string
  tableName: string
}

export function VideoCollectShareDialog({
  open,
  onOpenChange,
  shareUrl,
  tableName,
}: VideoCollectShareDialogProps) {
  const qrWrapperRef = useRef<HTMLDivElement | null>(null)

  const handleDownloadQr = () => {
    const img = qrWrapperRef.current?.querySelector('img')
    if (!img?.src) {
      toast.warning('二维码尚未生成完成，请稍后重试')
      return
    }
    downloadDataUrl(`${tableName || '视频征集'}-二维码.png`, img.src)
    toast.success('二维码图片已保存')
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>分享视频征集</DialogTitle>
          <DialogDescription>观众扫码或打开链接即可直接提交视频投稿</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center space-y-3 py-2">
          <div
            ref={qrWrapperRef}
            className="p-3 bg-white rounded-lg border border-border"
          >
            <QrCodeCanvas
              value={shareUrl}
              size={160}
              alt={`${tableName || '视频征集'}投稿二维码`}
              className="block rounded-sm"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full">
            <Input
              value={shareUrl}
              readOnly
              className="font-mono flex-1"
            />
            <CopyButton
              text={shareUrl}
              variant="brand"
              label="复制"
              toastMessage="投稿链接已复制"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleDownloadQr}
          >
            <Download className="size-3.5" />
            保存二维码图片
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
