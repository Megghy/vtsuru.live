import { Button, Empty, Input, SimpleTooltip, toast } from '@vtsuru/ui'
import { Pencil, Pin, Sparkles } from 'lucide-react'
import { useState } from 'react'

import { vtsHotkeyIcon, type VtsHotkeyCustomization } from '../stores/vtsHotkeyCustomizations'
import { useVtsStore, type VtsHotkeyItem } from '../stores/vtsStore'
import { SectionCard } from './SectionCard'
import { VtsHotkeyEditor } from './VtsHotkeyEditor'

type BoardItem = { hotkey: VtsHotkeyItem; custom: VtsHotkeyCustomization; label: string }

function HotkeyButton({ item, onEdit }: { item: BoardItem; onEdit: () => void }) {
  const trigger = useVtsStore((state) => state.triggerHotkey)
  const connected = useVtsStore((state) => state.connected)
  const { hotkey, custom, label } = item
  const icon = vtsHotkeyIcon(custom.iconDataUrl)

  async function run() {
    try {
      const result = await trigger(hotkey.hotkeyID)
      if (!result.ok) throw new Error(result.message)
    } catch (error) {
      toast.error('执行热键失败', { description: String(error) })
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-1">
      <Button
        variant="outline"
        disabled={!connected}
        className="min-w-0 flex-1 justify-start"
        aria-label={label}
        onClick={() => void run()}
      >
        {custom.color && (
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: custom.color }}
          />
        )}
        {icon ? (
          <img
            src={icon}
            alt=""
            className="size-4 rounded-sm object-cover"
          />
        ) : (
          <Sparkles />
        )}
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
        {custom.pinned && (
          <Pin
            aria-hidden="true"
            className="text-muted-foreground"
          />
        )}
      </Button>
      <SimpleTooltip content="自定义热键">
        <Button
          size="icon"
          variant="ghost"
          aria-label={`自定义 ${label}`}
          onClick={onEdit}
        >
          <Pencil />
        </Button>
      </SimpleTooltip>
    </div>
  )
}

export function VtsHotkeyBoard() {
  const hotkeys = useVtsStore((state) => state.hotkeys)
  const customizations = useVtsStore((state) => state.hotkeyCustomizations)
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<VtsHotkeyCustomization | null>(null)
  const needle = query.trim().toLocaleLowerCase()
  const byId = new Map(customizations.map((item) => [item.hotkeyID, item]))
  const items = hotkeys
    .map((hotkey) => {
      const custom = byId.get(hotkey.hotkeyID) ?? { hotkeyID: hotkey.hotkeyID }
      return { hotkey, custom, label: custom.displayName || hotkey.name || hotkey.hotkeyID }
    })
    .filter(
      ({ hotkey, custom, label }) =>
        !needle ||
        [label, custom.group, hotkey.name, hotkey.type, hotkey.hotkeyID].some((text) =>
          text?.toLocaleLowerCase().includes(needle),
        ),
    )
    .toSorted(
      (a, b) =>
        Number(Boolean(b.custom.pinned)) - Number(Boolean(a.custom.pinned)) ||
        a.label.localeCompare(b.label, 'zh-CN'),
    )
  const groups = Map.groupBy(items, ({ custom }) => (custom.pinned ? '' : (custom.group ?? '')))

  return (
    <SectionCard title="模型热键">
      {hotkeys.length > 0 && (
        <Input
          aria-label="搜索模型热键"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索热键"
          className="mb-3 max-w-xs"
        />
      )}
      {items.length === 0 ? (
        <Empty description={hotkeys.length ? '没有匹配的热键' : '连接 VTS 后显示模型热键'} />
      ) : (
        <div className="space-y-3">
          {[...groups].map(([group, entries]) => (
            <section
              key={group}
              aria-label={group || '常用热键'}
              className="space-y-2"
            >
              {group && <h4 className="text-sm font-medium">{group}</h4>}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {entries.map((item) => (
                  <HotkeyButton
                    key={item.hotkey.hotkeyID}
                    item={item}
                    onEdit={() => setDraft(item.custom)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {draft && (
        <VtsHotkeyEditor
          initial={draft}
          onClose={() => setDraft(null)}
        />
      )}
    </SectionCard>
  )
}
