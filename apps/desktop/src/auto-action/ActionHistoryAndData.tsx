import {
  Button,
  CopyButton,
  Empty,
  FormField,
  Input,
  ScrollArea,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import { Database, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { SectionCard } from '../components/SectionCard'
import { desktopKvGet, desktopKvKeys, desktopKvRemove, desktopKvSet } from '../tauri/storage'
import { useAutoActionStore } from './autoActionStore'
import { AUTO_ACTION_USER_DATA_PREFIX } from './expressionEvaluator'
import type { ActionHistoryRecord } from './types'

const RUNTIME_PREFIX = 'autoaction_runtime_'

interface KvRow {
  key: string
  value: string
}

export function ActionHistoryPanel() {
  const history = useAutoActionStore((s) => s.history)
  const clearHistory = useAutoActionStore((s) => s.clearHistory)
  const [cat, setCat] = useState<'danmaku' | 'privateMsg' | 'command'>('danmaku')

  const list: ActionHistoryRecord[] = history[cat]

  return (
    <SectionCard
      title="执行历史记录"
      description="按弹幕发送、私信触达与动作命令分类记录（单类最多保留 1,000 条）"
      actions={
        <Button
          size="xs"
          variant="outline"
          onClick={() => void clearHistory(cat)}
        >
          <Trash2 className="size-3.5 mr-1" />
          清空当前分类
        </Button>
      }
    >
      <Tabs
        value={cat}
        onValueChange={(v) => setCat(v as 'danmaku' | 'privateMsg' | 'command')}
      >
        <TabsList>
          <TabsTrigger value="danmaku">弹幕 ({history.danmaku.length})</TabsTrigger>
          <TabsTrigger value="privateMsg">私信 ({history.privateMsg.length})</TabsTrigger>
          <TabsTrigger value="command">动作/指令 ({history.command.length})</TabsTrigger>
        </TabsList>

        <TabsContent
          value={cat}
          className="mt-3"
        >
          {list.length === 0 ? (
            <Empty description="暂无执行记录" />
          ) : (
            <ScrollArea className="h-[380px] pr-2">
              <div className="flex flex-col gap-2">
                {list.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-md border border-border bg-card/60 px-3 py-2 text-xs flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <StatusBadge tone={item.success ? 'success' : 'danger'}>
                          {item.success ? '成功' : '失败'}
                        </StatusBadge>
                        <span className="font-medium truncate">{item.workflowName}</span>
                        {item.targetUser && (
                          <span className="text-muted-foreground">→ {item.targetUser}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-muted-foreground">
                        <span className="tabular-nums">
                          {dayjs(item.timestamp).format('MM-DD HH:mm:ss')}
                        </span>
                        <CopyButton text={item.renderedContent} />
                      </div>
                    </div>
                    <div className="text-muted-foreground break-all">{item.renderedContent}</div>
                    {item.error && <div className="text-destructive">{item.error}</div>}
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </TabsContent>
      </Tabs>
    </SectionCard>
  )
}

export function AutoActionDataManager() {
  const [runtimeRows, setRuntimeRows] = useState<KvRow[]>([])
  const [persistRows, setPersistRows] = useState<KvRow[]>([])
  const [newKey, setNewKey] = useState('')
  const [newVal, setNewVal] = useState('')

  const refresh = useCallback(async () => {
    const keys = await desktopKvKeys(AUTO_ACTION_USER_DATA_PREFIX)
    const pRows: KvRow[] = []
    for (const fullKey of keys) {
      const val = await desktopKvGet(fullKey)
      pRows.push({
        key: fullKey.slice(AUTO_ACTION_USER_DATA_PREFIX.length),
        value: JSON.stringify(val),
      })
    }

    const rt: KvRow[] = []
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i)
      if (k && k.startsWith(RUNTIME_PREFIX)) {
        rt.push({
          key: k.slice(RUNTIME_PREFIX.length),
          value: sessionStorage.getItem(k) ?? '',
        })
      }
    }
    setRuntimeRows(rt)
    setPersistRows(pRows)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0)
    return () => window.clearTimeout(timer)
  }, [refresh])

  const handleSavePersist = async () => {
    const k = newKey.trim()
    if (!k) {
      toast.warning('请输入键名')
      return
    }
    let parsed: unknown = newVal
    try {
      parsed = JSON.parse(newVal)
    } catch {
      parsed = newVal
    }
    await desktopKvSet(`${AUTO_ACTION_USER_DATA_PREFIX}${k}`, parsed)
    setNewKey('')
    setNewVal('')
    await refresh()
    toast.success('已写入持久化存储键值')
  }

  return (
    <SectionCard
      title="脚本变量存储管理器"
      description="管理 {{js+}} 脚本通过 setData()（会话）与 setStorageData()（持久化）写入的数据"
      actions={
        <Button
          size="xs"
          variant="outline"
          onClick={() => void refresh()}
        >
          <RefreshCw className="size-3.5 mr-1" />
          刷新
        </Button>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium">
            <Database className="size-3.5 text-brand" />
            会话临时变量 (getData / setData)
          </div>
          {runtimeRows.length === 0 ? (
            <Empty description="暂无会话变量" />
          ) : (
            <div className="flex flex-col gap-1.5">
              {runtimeRows.map((r) => (
                <div
                  key={r.key}
                  className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-medium truncate">{r.key}</div>
                    <div className="text-muted-foreground truncate">{r.value}</div>
                  </div>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    onClick={() => {
                      sessionStorage.removeItem(`${RUNTIME_PREFIX}${r.key}`)
                      void refresh()
                    }}
                  >
                    <Trash2 className="size-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-1.5 text-xs font-medium">
            <Database className="size-3.5 text-emerald-500" />
            持久化变量 (getStorageData / setStorageData)
          </div>

          <div className="flex items-end gap-2">
            <FormField
              label="Key"
              className="flex-1"
            >
              <Input
                value={newKey}
                placeholder="counter"
                onChange={(e) => setNewKey(e.target.value)}
              />
            </FormField>
            <FormField
              label="JSON / 字符串值"
              className="flex-1"
            >
              <Input
                value={newVal}
                placeholder="10"
                onChange={(e) => setNewVal(e.target.value)}
              />
            </FormField>
            <Button
              size="sm"
              onClick={() => void handleSavePersist()}
            >
              写入
            </Button>
          </div>

          {persistRows.length === 0 ? (
            <Empty description="暂无持久化变量" />
          ) : (
            <div className="flex flex-col gap-1.5">
              {persistRows.map((r) => (
                <div
                  key={r.key}
                  className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-medium truncate">{r.key}</div>
                    <div className="text-muted-foreground truncate">{r.value}</div>
                  </div>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    onClick={() => {
                      void desktopKvRemove(`${AUTO_ACTION_USER_DATA_PREFIX}${r.key}`).then(refresh)
                    }}
                  >
                    <Trash2 className="size-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  )
}
