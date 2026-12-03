import { FileKind, type APIFileModel } from '@vtsuru/api/generated'
import type { BlockNode, UserPageConfig } from '@vtsuru/scene-core/user-page'
import { USER_FEATURE_DEFINITIONS } from '@vtsuru/scene-core/user-page'
import {
  Button,
  ColorPicker,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  SimpleTooltip,
  Switch,
  toast,
} from '@vtsuru/ui'
import { ArrowDown, ArrowUp, FolderOpen, Music, Trash2, Upload } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'

import { useAccountDemoMode } from '../../../auth/useAccount'
import { resolveBuilderFileUrl, resolveFileModelUrl, uploadBuilderFiles } from '../fileResources'
import { ResourcePickerDialog } from '../ResourcePickerDialog'

export interface BlockEditorProps {
  block: BlockNode
  setProp: (key: string, value: unknown) => void
  onOpenCustomBlockCode: (block: BlockNode) => void
  internalPages: Array<{ value: string; label: string }>
}

export function buildInternalPageOptions(
  pages?: Record<string, UserPageConfig>,
): Array<{ value: string; label: string }> {
  const base: Array<{ value: string; label: string }> = [
    { value: 'home', label: '首页 (/)' },
    ...USER_FEATURE_DEFINITIONS.filter((f) => f.showInDefaultNav).map((f) => ({
      value: f.pathSegment,
      label: `功能：${f.label}`,
    })),
  ]
  for (const [slug, cfg] of Object.entries(pages ?? {})) {
    base.push({
      value: slug,
      label: `子页：${cfg.title || slug} (/${slug})`,
    })
  }
  return base
}

export function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

export function asNum(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

export function asArr<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

export function withRowKeys<T extends object>(
  items: T[],
  prefix: string,
): Array<{ item: T; rowKey: string; pos: number }> {
  const seen = new Map<string, number>()
  return items.map((item, pos) => {
    const rec = item as Record<string, unknown>
    const rawId = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : ''
    const base = rawId || `${prefix}-${pos}`
    const count = (seen.get(base) ?? 0) + 1
    seen.set(base, count)
    return { item, rowKey: count === 1 ? base : `${base}-${count}`, pos }
  })
}

export function FileAssetField({
  label,
  description,
  kind = FileKind.Image,
  fileValue,
  urlValue,
  urlPlaceholder = 'https://...',
  onFileChange,
  onUrlChange,
}: {
  label: string
  description?: string
  kind?: FileKind
  fileValue: { id?: number; path?: string; name?: string } | null | undefined
  urlValue?: string
  urlPlaceholder?: string
  onFileChange: (file: { id?: number; path?: string; name?: string } | null) => void
  onUrlChange?: (url: string) => void
}) {
  const isDemoMode = useAccountDemoMode()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)

  const previewUrl = resolveFileModelUrl(fileValue) || resolveBuilderFileUrl(urlValue)

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploading(true)
    try {
      const uploaded = await uploadBuilderFiles([file], { store: 'user-page', isDemoMode })
      const first = uploaded[0]
      if (first) {
        onFileChange({
          id: first.id,
          path: resolveBuilderFileUrl(first.path),
          name: first.name ?? file.name,
        })
        toast.success(`已上传「${first.name ?? file.name}」`)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '上传失败')
    } finally {
      setUploading(false)
    }
  }

  const handlePickFromLibrary = (file: APIFileModel) => {
    onFileChange({
      id: file.id,
      path: resolveBuilderFileUrl(file.path),
      name: file.name ?? `资源 #${file.id}`,
    })
  }

  return (
    <FormField
      label={label}
      description={description}
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="xs"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {kind === FileKind.Audio ? <Music className="size-3" /> : <Upload className="size-3" />}
            <span>{uploading ? '上传中...' : kind === FileKind.Audio ? '上传音频' : '上传'}</span>
          </Button>
          <Button
            variant="outline"
            size="xs"
            onClick={() => setPickerOpen(true)}
          >
            <FolderOpen className="size-3" />
            <span>资源库</span>
          </Button>
          {fileValue ? (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => onFileChange(null)}
            >
              清除文件
            </Button>
          ) : null}
          {kind === FileKind.Image && previewUrl ? (
            <img
              src={previewUrl}
              alt={label}
              className="size-7 rounded border border-border object-cover shrink-0"
            />
          ) : fileValue?.name ? (
            <span className="text-[11px] text-muted-foreground truncate max-w-40">
              {fileValue.name}
            </span>
          ) : null}
        </div>

        {onUrlChange ? (
          <Input
            value={urlValue ?? ''}
            placeholder={urlPlaceholder}
            onChange={(e) => onUrlChange(e.target.value)}
          />
        ) : null}

        <input
          ref={inputRef}
          type="file"
          accept={
            kind === FileKind.Audio
              ? 'audio/*,.mp3,.wav,.ogg,.m4a,.flac'
              : kind === FileKind.Image
                ? 'image/*'
                : '*/*'
          }
          className="hidden"
          onChange={(e) => void handleFileUpload(e)}
        />

        <ResourcePickerDialog
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          kind={kind}
          onSelect={handlePickFromLibrary}
        />
      </div>
    </FormField>
  )
}

export function ListItemShell({
  title,
  index,
  total,
  onMoveUp,
  onMoveDown,
  onDelete,
  children,
}: {
  title: string
  index: number
  total: number
  onMoveUp: () => void
  onMoveDown: () => void
  onDelete: () => void
  children: ReactNode
}) {
  return (
    <div className="rounded-md border border-border bg-muted/20 p-2.5 space-y-2">
      <div className="flex-between gap-1.5">
        <span className="text-xs font-medium text-foreground truncate">{title}</span>
        <div className="flex items-center gap-0.5 shrink-0">
          <SimpleTooltip content="上移">
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={index === 0}
              onClick={onMoveUp}
              aria-label="上移"
            >
              <ArrowUp className="size-3" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="下移">
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={index >= total - 1}
              onClick={onMoveDown}
              aria-label="下移"
            >
              <ArrowDown className="size-3" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="删除条目">
            <Button
              variant="ghost"
              size="icon-xs"
              className="text-destructive hover:text-destructive"
              onClick={onDelete}
              aria-label="删除条目"
            >
              <Trash2 className="size-3" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>
      {children}
    </div>
  )
}

export function moveArrayItem<T>(items: T[], index: number, delta: -1 | 1): T[] {
  const nextIdx = index + delta
  if (nextIdx < 0 || nextIdx >= items.length) return items
  const copy = [...items]
  const [moved] = copy.splice(index, 1)
  if (moved !== undefined) copy.splice(nextIdx, 0, moved)
  return copy
}

export function TextAppearanceFields({
  propsObj,
  setProp,
}: {
  propsObj: Record<string, unknown>
  setProp: (key: string, value: unknown) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <FormField label="对齐方式">
        <Select
          value={asStr(propsObj.align, 'left')}
          onValueChange={(v) => {
            if (v) setProp('align', v)
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="left">左对齐</SelectItem>
            <SelectItem value="center">居中</SelectItem>
            <SelectItem value="right">右对齐</SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      <FormField label="文字特效">
        <Select
          value={asStr(propsObj.textEffect, 'none')}
          onValueChange={(v) => {
            if (v) setProp('textEffect', v)
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">无特效</SelectItem>
            <SelectItem value="gradient">渐变流光</SelectItem>
            <SelectItem value="glow">霓虹辉光</SelectItem>
            <SelectItem value="shine">扫光</SelectItem>
            <SelectItem value="breathe">呼吸</SelectItem>
            <SelectItem value="rainbow">彩虹</SelectItem>
            <SelectItem value="typewriter">打字机</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
    </div>
  )
}

export function ButtonAppearanceFields({
  propsObj,
  setProp,
  isGroup = false,
}: {
  propsObj: Record<string, unknown>
  setProp: (key: string, value: unknown) => void
  isGroup?: boolean
}) {
  const fullWidth = asBool(propsObj.fullWidth, false)
  const radius = asStr(propsObj.radius, 'default')
  const effect = asStr(propsObj.effect, 'none')

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        <FormField label="风格变体">
          <Select
            value={asStr(propsObj.variant, 'default')}
            onValueChange={(v) => {
              if (v) setProp('variant', v)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">主色填充</SelectItem>
              <SelectItem value="secondary">次级柔色</SelectItem>
              <SelectItem value="outline">描边轮廓</SelectItem>
              <SelectItem value="ghost">幽灵透明</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="按钮尺寸">
          <Select
            value={asStr(propsObj.size, 'md')}
            onValueChange={(v) => {
              if (v) setProp('size', v)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sm">紧凑 (sm)</SelectItem>
              <SelectItem value="md">标准 (md)</SelectItem>
              <SelectItem value="lg">大号 (lg)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        {!fullWidth || isGroup ? (
          <FormField label="对齐方式">
            <Select
              value={asStr(propsObj.align, 'left')}
              onValueChange={(v) => {
                if (v) setProp('align', v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="left">靠左</SelectItem>
                <SelectItem value="center">居中</SelectItem>
                <SelectItem value="right">靠右</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        ) : null}

        <FormField label="按钮形态">
          <Select
            value={radius}
            onValueChange={(v) => {
              if (v) setProp('radius', v)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">跟随页面圆角</SelectItem>
              <SelectItem value="pill">胶囊全圆</SelectItem>
              <SelectItem value="sharp">硬朗直角</SelectItem>
              <SelectItem value="custom">自定义数值</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>

      {radius === 'custom' ? (
        <FormField label="圆角半径 (px)">
          <NumberField
            min={0}
            max={48}
            value={asNum(propsObj.radiusPx, 12)}
            onValueChange={(v) => {
              if (typeof v === 'number') setProp('radiusPx', v)
            }}
          />
        </FormField>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <FormField label="自定义底色">
          <ColorPicker
            value={asStr(propsObj.color)}
            onChange={(c) => setProp('color', c || undefined)}
          />
        </FormField>
        <FormField label="自定义文字色">
          <ColorPicker
            value={asStr(propsObj.textColor)}
            onChange={(c) => setProp('textColor', c || undefined)}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <FormField label="特效动画">
          <Select
            value={effect}
            onValueChange={(v) => {
              if (v) setProp('effect', v)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">无特效</SelectItem>
              <SelectItem value="pulse">脉冲缩放</SelectItem>
              <SelectItem value="breathe">呼吸光晕</SelectItem>
              <SelectItem value="bounce">轻跳</SelectItem>
              <SelectItem value="glow">常亮光晕</SelectItem>
              <SelectItem value="rainbow">RGB 炫彩</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        {effect !== 'none' ? (
          <FormField label="特效强度">
            <Select
              value={asStr(propsObj.effectIntensity, 'mid')}
              onValueChange={(v) => {
                if (v) setProp('effectIntensity', v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">弱</SelectItem>
                <SelectItem value="mid">中</SelectItem>
                <SelectItem value="high">强</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        ) : null}
      </div>

      <SettingRow
        variant="compact"
        title="铺满容器宽度"
      >
        <Switch
          size="sm"
          checked={fullWidth}
          onCheckedChange={(checked) => setProp('fullWidth', checked)}
        />
      </SettingRow>
    </div>
  )
}

function getNavigationTargetMode(
  target: Record<string, unknown>,
): 'page' | 'external' | 'copy' | 'back' {
  if (target.back === true) return 'back'
  if (typeof target.copyText === 'string' && target.copyText.length > 0) return 'copy'
  if (typeof target.page === 'string' && target.page.length > 0) return 'page'
  const url = asStr(target.url)
  if (url && !/^https?:\/\//i.test(url)) return 'page'
  return 'external'
}

export function NavigationTargetFields({
  item,
  internalPages,
  onPatch,
}: {
  item: Record<string, unknown>
  internalPages: Array<{ value: string; label: string }>
  onPatch: (patch: Record<string, unknown>) => void
}) {
  const mode = getNavigationTargetMode(item)

  const switchMode = (nextMode: 'page' | 'external' | 'copy' | 'back') => {
    if (nextMode === 'back') {
      onPatch({ back: true, page: undefined, url: undefined, copyText: undefined })
    } else if (nextMode === 'copy') {
      onPatch({
        back: undefined,
        page: undefined,
        url: undefined,
        copyText: asStr(item.copyText, '') || '要复制的内容',
      })
    } else if (nextMode === 'page') {
      onPatch({
        back: undefined,
        copyText: undefined,
        page: asStr(item.page, 'song-list'),
        url: asStr(item.page, 'song-list'),
      })
    } else {
      onPatch({
        back: undefined,
        copyText: undefined,
        page: undefined,
        url: asStr(item.url).startsWith('http') ? item.url : 'https://',
      })
    }
  }

  return (
    <div className="space-y-2">
      <FormField label="动作类型">
        <Select
          value={mode}
          onValueChange={(v) => {
            if (v === 'page' || v === 'external' || v === 'copy' || v === 'back') {
              switchMode(v)
            }
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="external">外部链接 (HTTPS)</SelectItem>
            <SelectItem value="page">站内功能 / 子页面</SelectItem>
            <SelectItem value="copy">点击复制文本</SelectItem>
            <SelectItem value="back">返回上一页</SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      {mode === 'page' ? (
        <FormField label="目标页面">
          <Select
            value={asStr(item.page || item.url, 'home')}
            onValueChange={(v) => {
              if (v) onPatch({ page: v, url: v === 'home' ? '' : v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {internalPages.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                >
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      ) : mode === 'copy' ? (
        <div className="space-y-1.5">
          <FormField label="复制内容">
            <Input
              value={asStr(item.copyText)}
              placeholder="群号、口令或商务邮箱..."
              onChange={(e) => onPatch({ copyText: e.target.value })}
            />
          </FormField>
          <FormField label="提示文案（可选）">
            <Input
              value={asStr(item.copiedMessage)}
              placeholder="默认：已复制到剪贴板"
              onChange={(e) => onPatch({ copiedMessage: e.target.value })}
            />
          </FormField>
        </div>
      ) : mode === 'external' ? (
        <FormField label="跳转链接">
          <Input
            value={asStr(item.url)}
            placeholder="https://..."
            onChange={(e) => onPatch({ url: e.target.value })}
          />
        </FormField>
      ) : (
        <div className="text-[11px] text-muted-foreground">点击后将返回浏览历史上一页。</div>
      )}
    </div>
  )
}
