import { FileKind } from '@vtsuru/api/generated'
import {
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
  Switch,
  Textarea,
} from '@vtsuru/ui'
import { Button } from '@vtsuru/ui'
import { Plus } from 'lucide-react'

import {
  asArr,
  asBool,
  asNum,
  asStr,
  type BlockEditorProps,
  FileAssetField,
  ListItemShell,
  moveArrayItem,
  withRowKeys,
} from './inspectorShared'

export function renderMediaBlockInspector({ block, setProp }: BlockEditorProps) {
  const p = block.props

  switch (block.type) {
    case 'ocProfile': {
      const images = asArr<Record<string, unknown>>(p.images)
      const palette = asArr<Record<string, unknown>>(p.palette)
      const specs = asArr<Record<string, unknown>>(
        Array.isArray(p.attributes) ? p.attributes : p.specs,
      )
      const credits = asArr<Record<string, unknown>>(p.credits)

      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <FormField label="角色名">
              <Input
                value={asStr(p.name) || asStr(p.characterName)}
                onChange={(e) => {
                  setProp('name', e.target.value)
                  setProp('characterName', e.target.value)
                }}
              />
            </FormField>
            <FormField label="副标题 / 身份">
              <Input
                value={asStr(p.subtitle)}
                onChange={(e) => setProp('subtitle', e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="角色设定简介">
            <Textarea
              rows={3}
              value={asStr(p.description) || asStr(p.bio)}
              onChange={(e) => {
                setProp('description', e.target.value)
                setProp('bio', e.target.value)
              }}
            />
          </FormField>
          <FileAssetField
            label="主立绘展示图"
            kind={FileKind.Image}
            fileValue={p.imageFile as { id?: number; path?: string; name?: string } | null}
            urlValue={asStr(p.image)}
            onFileChange={(f) => setProp('imageFile', f ?? undefined)}
            onUrlChange={(url) => setProp('image', url)}
          />

          <div className="flex-between">
            <span className="text-xs font-medium">附加三视图 / 立绘 ({images.length})</span>
            <Button
              variant="outline"
              size="xs"
              disabled={images.length >= 8}
              onClick={() => setProp('images', [...images, { label: '常规立绘', url: '' }])}
            >
              <Plus className="size-3" />
              添加
            </Button>
          </div>
          {withRowKeys(images, 'oc-img').map(({ item: img, rowKey, pos: idx }) => (
            <ListItemShell
              key={rowKey}
              title={asStr(img.label, `立绘 ${idx + 1}`)}
              index={idx}
              total={images.length}
              onMoveUp={() => setProp('images', moveArrayItem(images, idx, -1))}
              onMoveDown={() => setProp('images', moveArrayItem(images, idx, 1))}
              onDelete={() =>
                setProp(
                  'images',
                  images.filter((_, i) => i !== idx),
                )
              }
            >
              <Input
                value={asStr(img.label)}
                placeholder="标签（如：三视图 / 常服）"
                onChange={(e) => {
                  const next = images.map((x, i) =>
                    i === idx ? { ...x, label: e.target.value } : x,
                  )
                  setProp('images', next)
                }}
              />
              <FileAssetField
                label="图片"
                kind={FileKind.Image}
                fileValue={img.imageFile as { id?: number; path?: string; name?: string } | null}
                urlValue={asStr(img.url)}
                onFileChange={(f) => {
                  const next = images.map((x, i) =>
                    i === idx ? { ...x, imageFile: f ?? undefined } : x,
                  )
                  setProp('images', next)
                }}
                onUrlChange={(url) => {
                  const next = images.map((x, i) => (i === idx ? { ...x, url } : x))
                  setProp('images', next)
                }}
              />
            </ListItemShell>
          ))}

          <div className="flex-between">
            <span className="text-xs font-medium">官方色卡 ({palette.length})</span>
            <Button
              variant="outline"
              size="xs"
              disabled={palette.length >= 12}
              onClick={() => setProp('palette', [...palette, { name: '发色', hex: '#38bdf8' }])}
            >
              <Plus className="size-3" />
              色卡
            </Button>
          </div>
          {withRowKeys(palette, 'oc-pal').map(({ item, rowKey, pos: idx }) => (
            <ListItemShell
              key={rowKey}
              title={asStr(item.name, `色卡 ${idx + 1}`)}
              index={idx}
              total={palette.length}
              onMoveUp={() => setProp('palette', moveArrayItem(palette, idx, -1))}
              onMoveDown={() => setProp('palette', moveArrayItem(palette, idx, 1))}
              onDelete={() =>
                setProp(
                  'palette',
                  palette.filter((_, i) => i !== idx),
                )
              }
            >
              <div className="grid grid-cols-2 gap-1.5">
                <Input
                  value={asStr(item.name)}
                  placeholder="部位名"
                  onChange={(e) => {
                    const next = palette.map((x, i) =>
                      i === idx ? { ...x, name: e.target.value } : x,
                    )
                    setProp('palette', next)
                  }}
                />
                <ColorPicker
                  value={asStr(item.hex, '#38bdf8')}
                  onChange={(c) => {
                    const next = palette.map((x, i) => (i === idx ? { ...x, hex: c } : x))
                    setProp('palette', next)
                  }}
                />
              </div>
            </ListItemShell>
          ))}

          <div className="flex-between">
            <span className="text-xs font-medium">设定参数 ({specs.length})</span>
            <Button
              variant="outline"
              size="xs"
              disabled={specs.length >= 12}
              onClick={() => {
                const next = [...specs, { label: '属性', value: '' }]
                setProp('attributes', next)
                setProp('specs', next)
              }}
            >
              <Plus className="size-3" />
              参数
            </Button>
          </div>
          {withRowKeys(specs, 'oc-spec').map(({ item: spec, rowKey, pos: idx }) => (
            <ListItemShell
              key={rowKey}
              title={`${asStr(spec.label, '属性')}: ${asStr(spec.value)}`}
              index={idx}
              total={specs.length}
              onMoveUp={() => {
                const next = moveArrayItem(specs, idx, -1)
                setProp('attributes', next)
                setProp('specs', next)
              }}
              onMoveDown={() => {
                const next = moveArrayItem(specs, idx, 1)
                setProp('attributes', next)
                setProp('specs', next)
              }}
              onDelete={() => {
                const next = specs.filter((_, i) => i !== idx)
                setProp('attributes', next)
                setProp('specs', next)
              }}
            >
              <div className="grid grid-cols-2 gap-1.5">
                <Input
                  value={asStr(spec.label)}
                  placeholder="属性名（如身高）"
                  onChange={(e) => {
                    const next = specs.map((x, i) =>
                      i === idx ? { ...x, label: e.target.value } : x,
                    )
                    setProp('attributes', next)
                    setProp('specs', next)
                  }}
                />
                <Input
                  value={asStr(spec.value)}
                  placeholder="设定值（如 162cm）"
                  onChange={(e) => {
                    const next = specs.map((x, i) =>
                      i === idx ? { ...x, value: e.target.value } : x,
                    )
                    setProp('attributes', next)
                    setProp('specs', next)
                  }}
                />
              </div>
            </ListItemShell>
          ))}

          <div className="flex-between">
            <span className="text-xs font-medium">制作署名 ({credits.length})</span>
            <Button
              variant="outline"
              size="xs"
              onClick={() =>
                setProp('credits', [...credits, { role: '画师妈妈', name: '', url: '' }])
              }
            >
              <Plus className="size-3" />
              署名
            </Button>
          </div>
          {withRowKeys(credits, 'oc-cr').map(({ item: cr, rowKey, pos: idx }) => (
            <ListItemShell
              key={rowKey}
              title={`${asStr(cr.role)} ${asStr(cr.name)}`.trim() || `署名 ${idx + 1}`}
              index={idx}
              total={credits.length}
              onMoveUp={() => setProp('credits', moveArrayItem(credits, idx, -1))}
              onMoveDown={() => setProp('credits', moveArrayItem(credits, idx, 1))}
              onDelete={() =>
                setProp(
                  'credits',
                  credits.filter((_, i) => i !== idx),
                )
              }
            >
              <div className="grid grid-cols-2 gap-1.5">
                <Input
                  value={asStr(cr.role)}
                  placeholder="身份"
                  onChange={(e) => {
                    const next = credits.map((x, i) =>
                      i === idx ? { ...x, role: e.target.value } : x,
                    )
                    setProp('credits', next)
                  }}
                />
                <Input
                  value={asStr(cr.name)}
                  placeholder="老师昵称"
                  onChange={(e) => {
                    const next = credits.map((x, i) =>
                      i === idx ? { ...x, name: e.target.value } : x,
                    )
                    setProp('credits', next)
                  }}
                />
              </div>
            </ListItemShell>
          ))}
        </div>
      )
    }

    case 'image':
      return (
        <div className="space-y-3">
          <FileAssetField
            label="图片资源"
            kind={FileKind.Image}
            fileValue={p.imageFile as { id?: number; path?: string; name?: string } | null}
            urlValue={asStr(p.url)}
            onFileChange={(f) => setProp('imageFile', f ?? undefined)}
            onUrlChange={(url) => setProp('url', url)}
          />
          <FormField label="图片图注">
            <Input
              value={asStr(p.caption)}
              onChange={(e) => setProp('caption', e.target.value)}
            />
          </FormField>
          <FormField label="替代文本 (Alt)">
            <Input
              value={asStr(p.alt)}
              onChange={(e) => setProp('alt', e.target.value)}
            />
          </FormField>
          <FormField label="点击跳转链接（可选）">
            <Input
              value={asStr(p.link)}
              placeholder="https://..."
              onChange={(e) => setProp('link', e.target.value)}
            />
          </FormField>
        </div>
      )

    case 'imageGallery': {
      const images = asArr<Record<string, unknown>>(Array.isArray(p.images) ? p.images : p.items)
      const layout = asStr(p.layout, 'grid')
      return (
        <div className="space-y-3">
          <FormField label="画廊标题">
            <Input
              value={asStr(p.title)}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="展示样式">
              <Select
                value={layout}
                onValueChange={(v) => {
                  if (v) setProp('layout', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="grid">网格</SelectItem>
                  <SelectItem value="masonry">瀑布流</SelectItem>
                  <SelectItem value="carousel">轮播</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            {layout !== 'carousel' ? (
              <FormField label="每行列数">
                <NumberField
                  min={1}
                  max={6}
                  value={asNum(p.columns, 3)}
                  onValueChange={(v) => {
                    if (typeof v === 'number') setProp('columns', v)
                  }}
                />
              </FormField>
            ) : null}
          </div>

          <div className="flex-between">
            <span className="text-xs font-medium">图片列表 ({images.length})</span>
            <Button
              variant="outline"
              size="xs"
              onClick={() => {
                const next = [...images, { caption: '', alt: '', url: '' }]
                setProp('images', next)
                setProp('items', next)
              }}
            >
              <Plus className="size-3" />
              添加图片
            </Button>
          </div>
          <div className="space-y-2">
            {withRowKeys(images, 'gal').map(({ item, rowKey, pos: idx }) => (
              <ListItemShell
                key={rowKey}
                title={asStr(item.caption || item.alt, `图片 #${idx + 1}`)}
                index={idx}
                total={images.length}
                onMoveUp={() => {
                  const next = moveArrayItem(images, idx, -1)
                  setProp('images', next)
                  setProp('items', next)
                }}
                onMoveDown={() => {
                  const next = moveArrayItem(images, idx, 1)
                  setProp('images', next)
                  setProp('items', next)
                }}
                onDelete={() => {
                  const next = images.filter((_, i) => i !== idx)
                  setProp('images', next)
                  setProp('items', next)
                }}
              >
                <FileAssetField
                  label="图片来源"
                  kind={FileKind.Image}
                  fileValue={item.imageFile as { id?: number; path?: string; name?: string } | null}
                  urlValue={asStr(item.url)}
                  onFileChange={(f) => {
                    const next = images.map((x, i) =>
                      i === idx ? { ...x, imageFile: f ?? undefined } : x,
                    )
                    setProp('images', next)
                    setProp('items', next)
                  }}
                  onUrlChange={(url) => {
                    const next = images.map((x, i) => (i === idx ? { ...x, url } : x))
                    setProp('images', next)
                    setProp('items', next)
                  }}
                />
                <Input
                  value={asStr(item.caption)}
                  placeholder="图片说明（可选）"
                  onChange={(e) => {
                    const next = images.map((x, i) =>
                      i === idx ? { ...x, caption: e.target.value, desc: e.target.value } : x,
                    )
                    setProp('images', next)
                    setProp('items', next)
                  }}
                />
              </ListItemShell>
            ))}
          </div>
        </div>
      )
    }

    case 'qrcode':
      return (
        <div className="space-y-3">
          <FormField label="二维码内容 / 网址">
            <Textarea
              rows={2}
              value={asStr(p.value) || asStr(p.content)}
              placeholder="https://..."
              onChange={(e) => {
                setProp('value', e.target.value)
                setProp('content', e.target.value)
              }}
            />
          </FormField>
          <FormField label="卡片标题">
            <Input
              value={asStr(p.title)}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="引导说明">
            <Input
              value={asStr(p.description)}
              onChange={(e) => setProp('description', e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="二维码尺寸 (px)">
              <NumberField
                min={96}
                max={320}
                step={16}
                value={asNum(p.size, 160)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('size', v)
                }}
              />
            </FormField>
            <FormField label="纠错等级">
              <Select
                value={asStr(p.level, 'M')}
                onValueChange={(v) => {
                  if (v) setProp('level', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="L">低 (L)</SelectItem>
                  <SelectItem value="M">中 (M)</SelectItem>
                  <SelectItem value="Q">较高 (Q)</SelectItem>
                  <SelectItem value="H">高 (H)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
        </div>
      )

    case 'embed':
      return (
        <div className="space-y-3">
          <FormField
            label="嵌入地址 (Bilibili / YouTube / Spotify / 网易云)"
            description="仅允许安全白名单域名进行内嵌"
          >
            <Input
              value={asStr(p.url)}
              placeholder="https://player.bilibili.com/..."
              onChange={(e) => setProp('url', e.target.value)}
            />
          </FormField>
          <FormField label="区块标题">
            <Input
              value={asStr(p.title)}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="嵌入高度 (px)">
            <NumberField
              min={160}
              max={720}
              step={20}
              value={asNum(p.height, 360)}
              onValueChange={(v) => {
                if (typeof v === 'number') setProp('height', v)
              }}
            />
          </FormField>
        </div>
      )

    case 'musicPlayer':
      return (
        <div className="space-y-3">
          <FormField label="曲目标题">
            <Input
              value={asStr(p.title)}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="演唱 / 作者">
            <Input
              value={asStr(p.artist)}
              onChange={(e) => setProp('artist', e.target.value)}
            />
          </FormField>
          <FormField label="音源平台">
            <Select
              value={asStr(p.provider, 'custom')}
              onValueChange={(v) => {
                if (v) setProp('provider', v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="custom">自定义音频文件</SelectItem>
                <SelectItem value="netease">网易云音乐</SelectItem>
                <SelectItem value="spotify">Spotify</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FileAssetField
            label="音频文件或链接"
            kind={FileKind.Audio}
            fileValue={p.audioFile as { id?: number; path?: string; name?: string } | null}
            urlValue={asStr(p.url)}
            onFileChange={(f) => setProp('audioFile', f ?? undefined)}
            onUrlChange={(url) => setProp('url', url)}
          />
          <FileAssetField
            label="封面图（可选）"
            kind={FileKind.Image}
            fileValue={p.coverFile as { id?: number; path?: string; name?: string } | null}
            urlValue={asStr(p.cover)}
            onFileChange={(f) => setProp('coverFile', f ?? undefined)}
            onUrlChange={(url) => setProp('cover', url)}
          />
        </div>
      )

    case 'voiceBoard': {
      const items = asArr<Record<string, unknown>>(Array.isArray(p.items) ? p.items : p.voices)
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <FormField label="区块标题">
              <Input
                value={asStr(p.title, '语音按钮板')}
                onChange={(e) => setProp('title', e.target.value)}
              />
            </FormField>
            <FormField label="每行列数">
              <NumberField
                min={1}
                max={4}
                value={asNum(p.columns, 3)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('columns', v)
                }}
              />
            </FormField>
          </div>
          <FormField label="简介说明">
            <Input
              value={asStr(p.description)}
              onChange={(e) => setProp('description', e.target.value)}
            />
          </FormField>
          <SettingRow
            variant="compact"
            title="允许同时叠加播放"
          >
            <Switch
              size="sm"
              checked={asBool(p.allowOverlap, false)}
              onCheckedChange={(checked) => setProp('allowOverlap', checked)}
            />
          </SettingRow>

          <div className="flex-between">
            <span className="text-xs font-medium">语音按钮 ({items.length}/24)</span>
            <Button
              variant="outline"
              size="xs"
              disabled={items.length >= 24}
              onClick={() => {
                const next = [
                  ...items,
                  { label: '早安呀', subtitle: '', tag: '', url: '', color: '' },
                ]
                setProp('items', next)
                setProp('voices', next)
              }}
            >
              <Plus className="size-3" />
              添加语音
            </Button>
          </div>
          <div className="space-y-2">
            {withRowKeys(items, 'voice').map(({ item, rowKey, pos: idx }) => (
              <ListItemShell
                key={rowKey}
                title={asStr(item.label, `语音 ${idx + 1}`)}
                index={idx}
                total={items.length}
                onMoveUp={() => {
                  const next = moveArrayItem(items, idx, -1)
                  setProp('items', next)
                  setProp('voices', next)
                }}
                onMoveDown={() => {
                  const next = moveArrayItem(items, idx, 1)
                  setProp('items', next)
                  setProp('voices', next)
                }}
                onDelete={() => {
                  const next = items.filter((_, i) => i !== idx)
                  setProp('items', next)
                  setProp('voices', next)
                }}
              >
                <div className="grid grid-cols-2 gap-1.5">
                  <Input
                    value={asStr(item.label)}
                    placeholder="按钮名称"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, label: e.target.value } : x,
                      )
                      setProp('items', next)
                      setProp('voices', next)
                    }}
                  />
                  <Input
                    value={asStr(item.tag)}
                    placeholder="分类标签"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, tag: e.target.value } : x,
                      )
                      setProp('items', next)
                      setProp('voices', next)
                    }}
                  />
                </div>
                <FileAssetField
                  label="音频文件或 HTTPS 链接"
                  kind={FileKind.Audio}
                  fileValue={item.audioFile as { id?: number; path?: string; name?: string } | null}
                  urlValue={asStr(item.audioUrl) || asStr(item.url)}
                  onFileChange={(f) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, audioFile: f ?? undefined } : x,
                    )
                    setProp('items', next)
                    setProp('voices', next)
                  }}
                  onUrlChange={(url) => {
                    const next = items.map((x, i) => (i === idx ? { ...x, audioUrl: url, url } : x))
                    setProp('items', next)
                    setProp('voices', next)
                  }}
                />
              </ListItemShell>
            ))}
          </div>
        </div>
      )
    }

    default:
      return null
  }
}
