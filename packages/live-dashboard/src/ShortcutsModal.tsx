import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@vtsuru/ui'

import { ALL_PANEL_IDS, PANEL_DEFINITIONS } from './types'

export function ShortcutsModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '')
  const mod = isMac ? 'Cmd' : 'Ctrl'

  const groups: ReadonlyArray<{ title: string; items: ReadonlyArray<[string, string]> }> = [
    {
      title: '面板切换',
      items: ALL_PANEL_IDS.slice(0, 9).map((id, idx) => [
        `Alt + ${idx + 1}`,
        `显示 / 隐藏${PANEL_DEFINITIONS[id].label}面板`,
      ]),
    },
    {
      title: '视图操作',
      items: [
        ['Alt + C', '切换列表 / 卡片模式'],
        ['Alt + R', '隐藏 / 显示已读项'],
        ['Alt + M', '记录直播高光打点'],
      ],
    },
    {
      title: '交互快捷键',
      items: [
        [`${mod} + F`, '聚焦搜索框'],
        ['?', '显示 / 关闭快捷键说明'],
        ['双击事件', '标记已读 / 未读'],
        ['点击用户名', '打开粉丝档案、备注与历史记录'],
        ['右键 / 更多', '快捷操作：已读、翻译、朗读、截图、拉黑'],
      ],
    },
  ]

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>快捷键与操作指南</DialogTitle>
        </DialogHeader>
        <div className="grid gap-1.5 text-xs">
          {groups.map((group) => (
            <div
              key={group.title}
              className="space-y-1.5 pt-1"
            >
              <div className="font-semibold text-foreground">{group.title}</div>
              {group.items.map(([shortcut, desc]) => (
                <div
                  key={shortcut}
                  className="flex-between gap-2"
                >
                  <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                    {shortcut}
                  </kbd>
                  <span className="text-muted-foreground">{desc}</span>
                </div>
              ))}
            </div>
          ))}
          <div className="pt-2 text-[11px] text-muted-foreground">
            输入框聚焦时单键与 Alt 快捷键不会误触发。
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
