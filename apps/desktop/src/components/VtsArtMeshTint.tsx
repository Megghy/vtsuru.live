import {
  Button,
  ColorPicker,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@vtsuru/ui'
import { Crosshair, Palette } from 'lucide-react'
import { useId, useState } from 'react'

import { useDesktopAuth } from '../stores/desktopAuthStore'
import { useVtsStore } from '../stores/vtsStore'
import { SectionCard } from './SectionCard'

function ArtMeshNames({
  names,
  selected,
  onToggle,
}: {
  names: string[]
  selected: string[]
  onToggle: (name: string) => void
}) {
  const searchId = useId()
  const [search, setSearch] = useState('')
  const filtered = names.filter((name) => name.toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <div className="space-y-2">
      <FormField
        label="搜索模型部位"
        htmlFor={searchId}
      >
        <Input
          id={searchId}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </FormField>
      {filtered.length > 0 ? (
        <div
          className="flex max-h-40 flex-wrap content-start gap-1 overflow-y-auto scrollbar-thin"
          role="group"
          aria-label="模型部位"
        >
          {filtered.map((name) => (
            <Button
              key={name}
              variant={selected.includes(name) ? 'secondary' : 'outline'}
              aria-pressed={selected.includes(name)}
              onClick={() => onToggle(name)}
            >
              {name}
            </Button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {names.length ? '没有匹配的部位' : '当前没有模型部位数据'}
        </p>
      )}
    </div>
  )
}

export function VtsArtMeshTint() {
  const connected = useVtsStore((state) => state.connected)
  const meshes = useVtsStore((state) => state.artMeshes)
  const selectArtMeshes = useVtsStore((state) => state.selectArtMeshes)
  const tintModel = useVtsStore((state) => state.tintModel)
  const isDemoMode = useDesktopAuth((state) => state.isDemoMode)
  const [color, setColor] = useState('#ff88cc')
  const [scope, setScope] = useState('all')
  const keywordId = useId()
  const [keyword, setKeyword] = useState('')
  const [tag, setTag] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const scoped = scope === 'part'
  const term = keyword.trim()
  const canTint =
    connected && !busy && !picking && (!scoped || Boolean(term || tag || selected.length))

  async function pick() {
    setPicking(true)
    try {
      const result = await selectArtMeshes(selected)
      if (result) setSelected(result)
    } catch (error) {
      toast.error('部位点选失败', { description: String(error) })
    } finally {
      setPicking(false)
    }
  }

  async function apply(mode: 'color' | 'rainbow' | 'reset') {
    const matcher =
      scoped && mode !== 'reset'
        ? {
            nameExact: selected.length ? selected : undefined,
            nameContains: term ? [term] : undefined,
            tagExact: tag ? [tag] : undefined,
          }
        : undefined
    setBusy(true)
    try {
      const result = await tintModel({
        colorHex: color,
        rainbow: mode === 'rainbow',
        reset: mode === 'reset',
        matcher,
      })
      if (!result.ok) {
        toast.error(result.message ?? '材质染色失败')
        return
      }
      toast.success(mode === 'reset' ? '已恢复模型原色' : '已应用材质染色')
    } catch (error) {
      toast.error('材质染色失败', { description: String(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionCard
      title="模型材质染色"
      className="lg:col-span-2"
    >
      <div className="space-y-3">
        <FormField label="染色范围">
          <Select
            value={scope}
            onValueChange={(value) => value && setScope(value)}
          >
            <SelectTrigger aria-label="染色范围">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全模型</SelectItem>
              <SelectItem value="part">分部位</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        {scoped && (
          <div className="space-y-3 rounded-md border border-border p-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField
                label="部位名称关键词"
                htmlFor={keywordId}
              >
                <Input
                  id={keywordId}
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                />
              </FormField>
              <FormField label="部位标签">
                <Select
                  value={tag}
                  onValueChange={(value) => setTag(value ?? '')}
                >
                  <SelectTrigger aria-label="部位标签">
                    <SelectValue placeholder="选择标签" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">不限</SelectItem>
                    {meshes?.artMeshTags.map((name) => (
                      <SelectItem
                        key={name}
                        value={name}
                      >
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </div>
            <ArtMeshNames
              names={meshes?.artMeshNames ?? []}
              selected={selected}
              onToggle={(name) =>
                setSelected((current) =>
                  current.includes(name)
                    ? current.filter((item) => item !== name)
                    : [...current, name],
                )
              }
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={!connected || isDemoMode || picking || busy}
                onClick={() => void pick()}
              >
                <Crosshair />
                {picking ? '等待 VTS 确认' : '在 VTS 中点选部位'}
              </Button>
              {selected.length > 0 && (
                <Button
                  variant="ghost"
                  onClick={() => setSelected([])}
                >
                  清空已选（{selected.length}）
                </Button>
              )}
            </div>
          </div>
        )}
        <FormField label="染色颜色">
          <ColorPicker
            value={color}
            onChange={setColor}
          />
        </FormField>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={!canTint}
            onClick={() => void apply('color')}
          >
            <Palette />
            应用染色
          </Button>
          <Button
            variant="secondary"
            disabled={!canTint}
            onClick={() => void apply('rainbow')}
          >
            彩虹循环
          </Button>
          <Button
            variant="outline"
            disabled={!connected || busy || picking}
            onClick={() => void apply('reset')}
          >
            恢复模型原色
          </Button>
        </div>
      </div>
    </SectionCard>
  )
}
