import {
  Button,
  Empty,
  FormField,
  Input,
  SettingRow,
  Spin,
  Switch,
  Textarea,
  toast,
  ZoomableImage,
} from '@vtsuru/ui'
import { Pin, Trash2 } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { fetchMyRecentDynamics, publishBiliDynamic, toggleTopBiliDynamic } from '../api/biliLiveApi'
import {
  cleanupLiveDynamic,
  readLiveDynamicSettings,
  removeRecentDynamic,
  updateLiveDynamicSettings,
} from '../auto-action/liveDynamicActions'
import type { BiliAccountItem } from '../stores/biliAccountStore'
import { LiveDynamicComposer } from './LiveDynamicComposer'
import { SectionCard } from './SectionCard'

type DynamicSettings = Awaited<ReturnType<typeof readLiveDynamicSettings>>

export function LiveDynamicPanel({ account }: { account: BiliAccountItem }) {
  const formId = useId()
  const [settings, setSettings] = useState<DynamicSettings | null>(null)
  const [draft, setDraft] = useState<Partial<DynamicSettings>>({})
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dynamics, setDynamics] = useState<Awaited<ReturnType<typeof fetchMyRecentDynamics>>>([])
  const { cookie, mid } = account

  useEffect(() => {
    let current = true
    const loadSettings = async () => {
      try {
        const value = await readLiveDynamicSettings(account)
        if (current) setSettings(value)
      } catch (error) {
        if (current) setLoadError((error as Error).message)
      }
    }
    const loadDynamics = async () => {
      try {
        const items = await fetchMyRecentDynamics(cookie, mid)
        if (current) setDynamics(items)
      } catch (error) {
        if (current) toast.error(`读取 B 站动态失败：${(error as Error).message}`)
      }
    }
    void loadSettings()
    void loadDynamics()
    return () => {
      current = false
    }
  }, [account, cookie, mid])

  const refreshDynamics = async () => setDynamics(await fetchMyRecentDynamics(cookie, mid))

  const perform = async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const form = settings && { ...settings, ...draft }
  const toggles = [
    ['autoPublishOnLiveStart', '开播时自动发布动态'],
    ['pinLiveStartDynamic', '开播动态自动置顶'],
    ['autoDeleteOnLiveEnd', '下播后自动清理开播动态'],
  ] as const
  const cleanUp = async () => {
    try {
      const result = await cleanupLiveDynamic(account)
      if (result?.restoredId) toast.success('已恢复置顶动态')
      else if (result?.deletedId) toast.success('已清理开播动态')
      await refreshDynamics()
    } finally {
      setSettings(await readLiveDynamicSettings(account))
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <SectionCard
        title="开播与下播动态联动"
        className="lg:col-span-2"
      >
        {form ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              {toggles.map(([key, label]) => (
                <SettingRow
                  key={key}
                  title={label}
                  variant="line"
                >
                  <Switch
                    aria-label={label}
                    checked={form[key]}
                    disabled={busy}
                    onCheckedChange={(value) =>
                      setDraft((previous) => ({ ...previous, [key]: value }))
                    }
                  />
                </SettingRow>
              ))}
              {form.lastLiveDynamicId && (
                <p className="my-2 text-sm text-muted-foreground">
                  待清理开播动态 {form.lastLiveDynamicId}
                </p>
              )}
              {form.pendingTopDynamicId && (
                <p className="my-2 text-sm text-muted-foreground">
                  待恢复置顶动态 {form.pendingTopDynamicId}
                </p>
              )}
              {(form.lastLiveDynamicId || form.pendingTopDynamicId) && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => void perform(cleanUp)}
                >
                  {form.lastLiveDynamicId ? '立即清理开播动态' : '重试恢复置顶'}
                </Button>
              )}
            </div>
            <div className="flex flex-col items-start gap-3">
              <FormField
                className="w-full"
                label="开播动态模板"
                htmlFor={`${formId}-template`}
                description="可使用 {title}、{roomId}、{uname}。"
              >
                <Textarea
                  id={`${formId}-template`}
                  rows={3}
                  value={form.liveStartTemplate}
                  disabled={busy}
                  onChange={(event) =>
                    setDraft((previous) => ({ ...previous, liveStartTemplate: event.target.value }))
                  }
                />
              </FormField>
              <FormField
                className="w-full"
                label="下播后恢复置顶的动态 ID"
                htmlFor={`${formId}-restore`}
              >
                <Input
                  id={`${formId}-restore`}
                  inputMode="numeric"
                  value={form.restoreTopDynamicId}
                  disabled={busy}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      restoreTopDynamicId: event.target.value,
                    }))
                  }
                />
              </FormField>
              <Button
                disabled={busy || Object.keys(draft).length === 0}
                onClick={() =>
                  void perform(async () => {
                    setSettings(await updateLiveDynamicSettings(account, draft))
                    setDraft({})
                    toast.success('动态联动设置已保存')
                  })
                }
              >
                保存联动设置
              </Button>
            </div>
          </div>
        ) : loadError ? (
          <Empty description={loadError} />
        ) : (
          <Spin />
        )}
      </SectionCard>
      <LiveDynamicComposer
        disabled={busy}
        onPublish={async ({ text, files, pin }, onProgress) => {
          setBusy(true)
          try {
            const id = await publishBiliDynamic(cookie, text, files, onProgress)
            toast.success('动态发布成功')
            if (pin) {
              await toggleTopBiliDynamic(cookie, id, true).catch((error: Error) => {
                toast.error(`动态已发布，置顶失败：${error.message}`)
              })
            }
            await refreshDynamics().catch((error: Error) => toast.error(error.message))
          } finally {
            setBusy(false)
          }
        }}
      />
      <SectionCard title="最近已发布动态">
        {dynamics.length === 0 ? (
          <Empty description="暂无动态记录" />
        ) : (
          <ul className="flex flex-col gap-2">
            {dynamics.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
              >
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    {item.text ? <p className="break-words text-sm">{item.text}</p> : null}
                    {item.pubTime ? (
                      <time className="text-muted-foreground">{item.pubTime}</time>
                    ) : null}
                  </div>
                  {item.images.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {[...new Set(item.images)].map((src, index) => (
                        <ZoomableImage
                          key={src}
                          src={src}
                          alt={`动态图片 ${index + 1}`}
                          className="aspect-square w-12"
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    variant="ghost"
                    disabled={busy || !form}
                    onClick={() =>
                      setDraft((previous) => ({ ...previous, restoreTopDynamicId: item.id }))
                    }
                  >
                    设为下播恢复目标
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      void perform(async () => {
                        await toggleTopBiliDynamic(cookie, item.id, !item.isTop)
                        await refreshDynamics()
                      })
                    }
                  >
                    <Pin />
                    {item.isTop ? '取消置顶' : '置顶'}
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="删除动态"
                    disabled={busy}
                    onClick={() =>
                      void perform(async () => {
                        await removeRecentDynamic(account, item.id)
                        setSettings(await readLiveDynamicSettings(account))
                        await refreshDynamics()
                      })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}
