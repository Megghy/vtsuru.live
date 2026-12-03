import { FileKind, type APIFileModel } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  Input,
  Popconfirm,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  toast,
} from '@vtsuru/ui'
import {
  FileAudio,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useAccountDemoMode } from '../../auth/useAccount'
import {
  deleteBuilderFile,
  formatFileSize,
  guessFileAccept,
  listBuilderFiles,
  resolveBuilderFileUrl,
  uploadBuilderFiles,
} from './fileResources'

interface ResourcePickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind?: FileKind
  store?: string
  title?: string
  onSelect: (file: APIFileModel) => void
}

function isImageFile(file: APIFileModel): boolean {
  const target = `${file.name ?? ''} ${file.path ?? ''}`.toLowerCase()
  return /\.(png|jpe?g|webp|gif|svg|avif|bmp)(?:\?|$)/.test(target)
}

function isAudioFile(file: APIFileModel): boolean {
  const target = `${file.name ?? ''} ${file.path ?? ''}`.toLowerCase()
  return /\.(mp3|wav|ogg|m4a|flac|aac)(?:\?|$)/.test(target)
}

export function ResourcePickerDialog({
  open,
  onOpenChange,
  kind,
  store = 'user-page',
  title = '媒体资源库',
  onSelect,
}: ResourcePickerDialogProps) {
  const isDemoMode = useAccountDemoMode()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [files, setFiles] = useState<APIFileModel[]>([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [kindFilter, setKindFilter] = useState<string>(kind !== undefined ? String(kind) : 'all')

  const refreshFiles = useCallback(async () => {
    setLoading(true)
    try {
      const parsedKind = kindFilter === 'all' ? undefined : (Number(kindFilter) as FileKind)
      const res = await listBuilderFiles({ kind: parsedKind, isDemoMode })
      setFiles(res.items)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '加载资源列表失败')
    } finally {
      setLoading(false)
    }
  }, [isDemoMode, kindFilter])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    const parsedKind = kindFilter === 'all' ? undefined : (Number(kindFilter) as FileKind)
    queueMicrotask(() => {
      if (!cancelled) setLoading(true)
    })
    void listBuilderFiles({ kind: parsedKind, isDemoMode })
      .then((res) => {
        if (!cancelled) setFiles(res.items)
        return undefined
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : '加载资源列表失败')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isDemoMode, kindFilter, open])

  const filtered = useMemo(() => {
    const kw = search.trim().toLowerCase()
    if (!kw) return files
    return files.filter(
      (f) =>
        (f.name ?? '').toLowerCase().includes(kw) ||
        (f.path ?? '').toLowerCase().includes(kw) ||
        String(f.id).includes(kw),
    )
  }, [files, search])

  const handleUploadChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (picked.length === 0) return
    setUploading(true)
    try {
      const uploaded = await uploadBuilderFiles(picked, { store, isDemoMode })
      setFiles((prev) => [...uploaded, ...prev])
      toast.success(`已上传 ${uploaded.length} 个文件`)
      if (uploaded.length === 1 && uploaded[0]) {
        onSelect(uploaded[0])
        onOpenChange(false)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '上传失败')
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (file: APIFileModel) => {
    setDeletingId(file.id)
    try {
      await deleteBuilderFile(file.id, { isDemoMode })
      setFiles((prev) => prev.filter((item) => item.id !== file.id))
      toast.success('资源已删除')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '删除失败')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-3xl max-h-[82vh] flex flex-col gap-3">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderOpen className="size-4 text-primary" />
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription>
            上传新文件或从已上传的媒体库中复用图片、音频与自定义组件资源。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-44">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="按文件名或路径检索..."
              className="pl-8"
            />
          </div>
          <Select
            value={kindFilter}
            onValueChange={(v) => {
              if (v) setKindFilter(v)
            }}
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部类型</SelectItem>
              <SelectItem value={String(FileKind.Image)}>图片</SelectItem>
              <SelectItem value={String(FileKind.Audio)}>音频</SelectItem>
              <SelectItem value={String(FileKind.Video)}>视频</SelectItem>
              <SelectItem value={String(FileKind.Other)}>其他</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => void refreshFiles()}
          >
            <RefreshCw className="size-3.5" />
            刷新
          </Button>
          <Button
            variant="brand"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="size-3.5" />
            {uploading ? '上传中...' : '上传文件'}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={guessFileAccept(kind)}
            className="hidden"
            onChange={(e) => void handleUploadChange(e)}
          />
        </div>

        <ScrollArea className="flex-1 min-h-0 max-h-[50vh] border border-border rounded-lg p-2">
          {loading ? (
            <div className="py-16 flex-center">
              <Spin label="正在加载资源库..." />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12">
              <Empty title="暂无匹配资源，可点击右上角上传新文件" />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filtered.map((file) => {
                const url = resolveBuilderFileUrl(file.path)
                const isImg = isImageFile(file)
                const isAudio = isAudioFile(file)
                return (
                  <div
                    key={file.id}
                    className="group rounded-lg border border-border bg-card overflow-hidden flex flex-col"
                  >
                    <div className="h-28 bg-muted/50 flex-center overflow-hidden relative">
                      {isImg && url ? (
                        <img
                          src={url}
                          alt={file.name ?? ''}
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      ) : isAudio ? (
                        <FileAudio className="size-8 text-primary/70" />
                      ) : isImg ? (
                        <ImageIcon className="size-8 text-muted-foreground" />
                      ) : (
                        <FileText className="size-8 text-muted-foreground" />
                      )}
                      <Badge
                        variant="secondary"
                        className="absolute top-1.5 right-1.5 text-[10px]"
                      >
                        {formatFileSize(file.size)}
                      </Badge>
                    </div>
                    <div className="p-2 space-y-2 flex-1 flex flex-col justify-between">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-foreground truncate">
                          {file.name || `资源 #${file.id}`}
                        </div>
                        <div className="text-[10px] font-mono text-muted-foreground truncate">
                          {file.store} · #{file.id}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="xs"
                          className="flex-1"
                          onClick={() => {
                            onSelect(file)
                            onOpenChange(false)
                          }}
                        >
                          选择使用
                        </Button>
                        <Popconfirm
                          title="确认删除此文件？"
                          description="若当前页面仍引用该文件，删除后将无法加载。"
                          destructive
                          confirmText="删除"
                          onConfirm={() => handleDelete(file)}
                        >
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            disabled={deletingId === file.id}
                            className="text-destructive hover:text-destructive"
                            aria-label="删除资源"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </Popconfirm>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </ScrollArea>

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
