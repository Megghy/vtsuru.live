import { getDefaultApiClient } from '@vtsuru/api'
import type {
  DeleteApiObsStorePngtuberAssetsAssetIdParams,
  AvatarAssetItem,
  ResponseResultOfAvatarCleanupResult,
  ResponseResultOfBoolean,
  ResponseResultOfListOfAvatarAssetItem,
} from '@vtsuru/api/generated'
import {
  getGetApiObsStorePngtuberAssetsUserIdAssetIdUrl,
  postApiObsStorePngtuberAssets,
} from '@vtsuru/api/generated/obs-store'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  Popconfirm,
  ScrollArea,
  toast,
} from '@vtsuru/ui'
import { Check, Eraser, ImagePlus, RefreshCw, Trash2 } from 'lucide-react'
import { type ChangeEvent, useEffect, useRef, useState } from 'react'

export interface PngtuberAssetLibraryDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  isDemoMode: boolean
  currentUrl?: string
  onSelectUrl?: (url: string) => void
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.readAsDataURL(file)
  })
}

export function PngtuberAssetLibraryDialog({
  open,
  onOpenChange,
  isDemoMode,
  currentUrl,
  onSelectUrl,
}: PngtuberAssetLibraryDialogProps) {
  const [assets, setAssets] = useState<AvatarAssetItem[]>([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const refreshAssets = async () => {
    if (isDemoMode) {
      setAssets([])
      return
    }
    setLoading(true)
    try {
      const res = await getDefaultApiClient().request<ResponseResultOfListOfAvatarAssetItem>(
        '/api/obs-store/pngtuber/assets',
        { method: 'GET' },
      )
      if (res.code === 200) {
        setAssets(Array.isArray(res.data) ? res.data : [])
      } else {
        toast.error(res.message || '加载形象素材库失败')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载形象素材库失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open) return
    let cancelled = false
    void (async () => {
      await Promise.resolve()
      if (cancelled || isDemoMode) return
      setLoading(true)
      try {
        const res = await getDefaultApiClient().request<ResponseResultOfListOfAvatarAssetItem>(
          '/api/obs-store/pngtuber/assets',
          { method: 'GET' },
        )
        if (!cancelled && res.code === 200) {
          setAssets(Array.isArray(res.data) ? res.data : [])
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : '加载形象素材库失败')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, isDemoMode])

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (isDemoMode) {
      const dataUrl = await fileToDataUrl(file)
      const demoAsset: AvatarAssetItem = {
        userId: 0,
        assetId: `demo-${Date.now()}`,
        width: 0,
        height: 0,
        frameCount: 1,
        byteSize: file.size,
        createTime: new Date().toISOString(),
        url: dataUrl,
        inUse: false,
      }
      setAssets((prev) => [demoAsset, ...prev])
      if (onSelectUrl) {
        onSelectUrl(dataUrl)
        onOpenChange(false)
      }
      return
    }

    setUploading(true)
    try {
      const res = await postApiObsStorePngtuberAssets({ file })
      if (res.code === 200 && res.data) {
        toast.success('已上传立绘素材')
        await refreshAssets()
        const url = getGetApiObsStorePngtuberAssetsUserIdAssetIdUrl(
          res.data.userId,
          res.data.assetId,
        )
        if (onSelectUrl) {
          onSelectUrl(url)
          onOpenChange(false)
        }
      } else {
        toast.error(res.message || '上传失败')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传失败')
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (assetId: string, force: boolean) => {
    if (isDemoMode) {
      setAssets((prev) => prev.filter((a) => a.assetId !== assetId))
      return
    }
    try {
      const res = await getDefaultApiClient().request<ResponseResultOfBoolean>(
        `/api/obs-store/pngtuber/assets/${encodeURIComponent(assetId)}`,
        {
          method: 'DELETE',
          params: { force } satisfies DeleteApiObsStorePngtuberAssetsAssetIdParams,
        },
      )
      if (res.code === 200) {
        toast.success('已删除素材')
        setAssets((prev) => prev.filter((a) => a.assetId !== assetId))
      } else {
        toast.error(res.message || '删除失败')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  const handleCleanup = async () => {
    if (isDemoMode) {
      setAssets((prev) => prev.filter((a) => a.inUse))
      return
    }
    try {
      const res = await getDefaultApiClient().request<ResponseResultOfAvatarCleanupResult>(
        '/api/obs-store/pngtuber/assets/cleanup',
        { method: 'POST' },
      )
      if (res.code === 200 && res.data) {
        toast.success(
          `已清理 ${res.data.deletedCount} 个未使用素材（释放 ${formatBytes(res.data.freedBytes)}）`,
        )
        await refreshAssets()
      } else {
        toast.error(res.message || '清理失败')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '清理失败')
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>PNGTuber 立绘素材库</DialogTitle>
          <DialogDescription>
            上传透明背景 PNG / WebP / APNG / GIF，可直接绑定到任意立绘状态槽位
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              variant="default"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              <ImagePlus className="w-4 h-4 mr-1" />
              {uploading ? '上传中...' : '上传新素材'}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => void handleUpload(e)}
            />
            <Button
              variant="outline"
              disabled={loading}
              onClick={() => void refreshAssets()}
            >
              <RefreshCw className="w-4 h-4 mr-1" />
              刷新
            </Button>
          </div>

          <Popconfirm
            title="清理未引用素材"
            description="将删除当前未在状态槽位中使用的闲置图片，确认继续？"
            destructive
            onConfirm={handleCleanup}
          >
            <Button variant="outline">
              <Eraser className="w-4 h-4 mr-1" />
              清理闲置
            </Button>
          </Popconfirm>
        </div>

        <ScrollArea className="h-[360px] pr-2">
          {assets.length === 0 ? (
            <Empty description={loading ? '正在加载素材...' : '暂无已上传立绘素材'} />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {assets.map((asset) => {
                const resolvedUrl =
                  asset.url || `/api/obs-store/pngtuber/assets/${asset.userId}/${asset.assetId}`
                const isSelected = Boolean(currentUrl && currentUrl === resolvedUrl)
                return (
                  <div
                    key={asset.assetId}
                    className="rounded-lg border border-border/70 p-2 flex flex-col gap-2 bg-muted/20"
                  >
                    <div className="aspect-square rounded-md bg-background/60 border border-border/40 flex items-center justify-center overflow-hidden">
                      <img
                        src={resolvedUrl}
                        alt={asset.assetId}
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
                      <span className="truncate">
                        {asset.width > 0
                          ? `${asset.width}×${asset.height}`
                          : formatBytes(asset.byteSize)}
                      </span>
                      {asset.inUse ? <Badge variant="secondary">使用中</Badge> : null}
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      {onSelectUrl ? (
                        <Button
                          className="flex-1"
                          variant={isSelected ? 'default' : 'outline'}
                          onClick={() => {
                            onSelectUrl(resolvedUrl)
                            onOpenChange(false)
                          }}
                        >
                          <Check className="w-3.5 h-3.5 mr-1" />
                          {isSelected ? '当前选用' : '选用'}
                        </Button>
                      ) : (
                        <div className="flex-1" />
                      )}
                      <Popconfirm
                        title="确认删除该素材？"
                        description={
                          asset.inUse ? '该素材正在被立绘引用，强制删除会导致链接失效。' : undefined
                        }
                        destructive
                        onConfirm={() => handleDelete(asset.assetId, asset.inUse)}
                      >
                        <Button
                          variant="ghost"
                          size="icon"
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </Popconfirm>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
