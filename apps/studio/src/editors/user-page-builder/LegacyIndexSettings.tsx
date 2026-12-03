import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  Popconfirm,
  Separator,
  SettingRow,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'

import { reorderIndexItems, useLegacyIndexSettings } from './use-legacy-index-settings'

type EditEntry = { kind: 'video' } | { kind: 'link'; name: string; url: string }

type LegacyIndexControls = ReturnType<typeof useLegacyIndexSettings>

function EntryActions({
  name,
  index,
  total,
  busy,
  move,
  remove,
  edit,
}: {
  name: string
  index: number
  total: number
  busy: boolean
  move: (offset: -1 | 1) => void
  remove: () => Promise<boolean>
  edit?: () => void
}) {
  return (
    <div className="flex items-center gap-0.5">
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`上移 ${name}`}
        disabled={busy || index === 0}
        onClick={() => move(-1)}
      >
        <ArrowUp />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`下移 ${name}`}
        disabled={busy || index === total - 1}
        onClick={() => move(1)}
      >
        <ArrowDown />
      </Button>
      {edit && (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`编辑 ${name}`}
          disabled={busy}
          onClick={edit}
        >
          <Pencil />
        </Button>
      )}
      <Popconfirm
        title={`移除「${name}」？`}
        destructive
        onConfirm={async () => {
          await remove()
        }}
      >
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`移除 ${name}`}
          disabled={busy}
        >
          <Trash2 />
        </Button>
      </Popconfirm>
    </div>
  )
}

function EntryEditor({
  entry,
  controls,
  close,
}: {
  entry: EditEntry
  controls: LegacyIndexControls
  close: () => void
}) {
  const nameId = useId()
  const urlId = useId()
  const [name, setName] = useState(entry.kind === 'link' ? entry.name : '')
  const [url, setUrl] = useState(entry.kind === 'link' ? entry.url : '')
  const title =
    entry.kind === 'video' ? '添加推荐视频' : entry.name ? '编辑主页链接' : '添加主页链接'
  const submit = async () => {
    if (entry.kind === 'link') {
      if (await controls.saveLink(name, url, entry.name || undefined)) close()
      return
    }
    const value = url.trim()
    const id = /^BV[\da-z]+$/i.test(value)
      ? value
      : /\/video\/(BV[\da-z]+)(?:[/?#]|$)/i.exec(value)?.[1]
    if (!id || !id.startsWith('BV')) {
      toast.error('请输入 B 站视频链接或 BV 号')
      return
    }
    if (await controls.changeVideo(id, 'add')) close()
  }
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {entry.kind === 'video' ? '支持 B 站视频地址或 BV 号。' : '链接会显示在公开主页。'}
        </DialogDescription>
      </DialogHeader>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {entry.kind === 'link' && (
          <FormField
            label="链接名称"
            htmlFor={nameId}
          >
            <Input
              id={nameId}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </FormField>
        )}
        <FormField
          label={entry.kind === 'video' ? '视频链接或 BV 号' : '链接地址'}
          htmlFor={urlId}
        >
          <Input
            id={urlId}
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        </FormField>
        <DialogFooter showCloseButton>
          <Button
            type="submit"
            variant="brand"
            disabled={controls.busy || !url.trim() || (entry.kind === 'link' && !name.trim())}
          >
            保存
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

function IndexEntries({
  controls,
  openEditor,
}: {
  controls: LegacyIndexControls
  openEditor: (entry: EditEntry) => void
}) {
  const { settings, videos, busy, save, removeLink, changeVideo } = controls
  return (
    <>
      <section className="space-y-2">
        <div className="flex-between gap-2">
          <h3 className="text-sm font-medium">主页链接</h3>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => openEditor({ kind: 'link', name: '', url: '' })}
          >
            <Plus />
            添加链接
          </Button>
        </div>
        {settings.linkOrder.length === 0 && <Empty title="暂无链接" />}
        <ul className="divide-y divide-border">
          {settings.linkOrder.map((name, index) => (
            <li
              key={name}
              className="flex-between gap-1 py-1.5"
            >
              <span className="min-w-0 truncate text-sm">{name}</span>
              <EntryActions
                name={name}
                index={index}
                total={settings.linkOrder.length}
                busy={busy}
                move={(offset) =>
                  void save({ linkOrder: reorderIndexItems(settings.linkOrder, name, offset) })
                }
                edit={() => openEditor({ kind: 'link', name, url: settings.links[name]! })}
                remove={() => removeLink(name)}
              />
            </li>
          ))}
        </ul>
      </section>
      <Separator />
      <section className="space-y-2">
        <div className="flex-between gap-2">
          <h3 className="text-sm font-medium">推荐视频</h3>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => openEditor({ kind: 'video' })}
          >
            <Plus />
            添加视频
          </Button>
        </div>
        {videos.length === 0 && <Empty title="暂无推荐视频" />}
        <ul className="divide-y divide-border">
          {videos.map(({ id, title }, index) => (
            <li
              key={id}
              className="flex-between gap-1 py-1.5"
            >
              <span className="min-w-0 truncate text-sm">{title}</span>
              <EntryActions
                name={title}
                index={index}
                total={videos.length}
                busy={busy}
                move={(offset) =>
                  void save({ videos: reorderIndexItems(settings.videos, id, offset) })
                }
                remove={() => changeVideo(id, 'delete')}
              />
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

export function LegacyIndexSettings({
  controls,
  notificationDraft,
  setNotificationDraft,
}: {
  controls: LegacyIndexControls
  notificationDraft: string | null
  setNotificationDraft: (value: string | null) => void
}) {
  const { settings, busy, save } = controls
  const notificationId = useId()
  const [entry, setEntry] = useState<EditEntry | null>(null)
  const notification = notificationDraft ?? settings.notification ?? ''

  return (
    <div className="space-y-3">
      <SettingRow
        title="在主播广场展示"
        variant="line"
      >
        <Switch
          aria-label="在主播广场展示"
          checked={settings.allowDisplayInIndex ?? true}
          disabled={busy}
          onCheckedChange={(allowDisplayInIndex) => void save({ allowDisplayInIndex })}
        />
      </SettingRow>
      <FormField
        label="主页公告"
        htmlFor={notificationId}
      >
        <Textarea
          id={notificationId}
          rows={4}
          value={notification}
          onChange={(event) => setNotificationDraft(event.target.value)}
        />
      </FormField>
      <Button
        variant="brand"
        disabled={busy || notification === settings.notification}
        onClick={async () => {
          if (await save({ notification })) setNotificationDraft(null)
        }}
      >
        保存公告
      </Button>
      <Separator />
      <IndexEntries
        controls={controls}
        openEditor={setEntry}
      />
      <Dialog
        open={entry !== null}
        onOpenChange={(open) => {
          if (!open) setEntry(null)
        }}
      >
        {entry && (
          <EntryEditor
            entry={entry}
            controls={controls}
            close={() => setEntry(null)}
          />
        )}
      </Dialog>
    </div>
  )
}
