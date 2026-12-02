import { useSettingDraft } from '@vtsuru/api'
import {
  Badge,
  Button,
  confirm,
  CopyButton,
  DraftSaveBar,
  Empty,
  FormField,
  Input,
  NumberField,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  SimpleTooltip,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  Check,
  ExternalLink,
  Eye,
  MessageSquareHeart,
  MonitorUp,
  Pin,
  Send,
  Star,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  createDefaultAccountSettings,
  saveAccountSetting,
  type AccountSettings,
} from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { buildObsUrl, getStudioOrigin } from './_helpers'

interface QuestionItem {
  id: number
  sender: string
  content: string
  reply: string
  status: 'unread' | 'read'
  starred: boolean
  isPublic: boolean
  pinned: boolean
  createdAt: string
}

interface CombinedQaSettings {
  box: AccountSettings['questionBox']
  display: AccountSettings['questionDisplay']
}

const INITIAL_QUESTIONS: QuestionItem[] = [
  {
    id: 1,
    sender: '匿名观众',
    content: '请问本周六的歌回会开放日语动漫曲目点歌吗？很想听群青！',
    reply: '会的，周末歌回不限制语种，欢迎准时来点歌。',
    status: 'read',
    starred: true,
    isPublic: true,
    pinned: true,
    createdAt: '今天 18:20',
  },
  {
    id: 2,
    sender: '星尘旅人',
    content: '最近练习的新曲大概什么时候会在直播间首唱呢？',
    reply: '',
    status: 'unread',
    starred: false,
    isPublic: false,
    pinned: false,
    createdAt: '今天 19:05',
  },
  {
    id: 3,
    sender: '匿名观众',
    content: '麦克风最近换了新的吗，感觉人声更清亮了。',
    reply: '',
    status: 'unread',
    starred: true,
    isPublic: false,
    pinned: false,
    createdAt: '昨天 22:41',
  },
]

function normalizeQaSettings(raw: CombinedQaSettings | null | undefined): CombinedQaSettings {
  const defaults = createDefaultAccountSettings()
  return {
    box: {
      enabled: raw?.box?.enabled ?? defaults.questionBox.enabled,
      requireLogin: raw?.box?.requireLogin ?? defaults.questionBox.requireLogin,
      allowAnonymous: raw?.box?.allowAnonymous ?? defaults.questionBox.allowAnonymous,
      allowImage: raw?.box?.allowImage ?? defaults.questionBox.allowImage,
      maxLength: Math.max(50, raw?.box?.maxLength ?? defaults.questionBox.maxLength),
      welcomeText: raw?.box?.welcomeText ?? defaults.questionBox.welcomeText,
      autoApprove: raw?.box?.autoApprove ?? defaults.questionBox.autoApprove,
    },
    display: {
      style: raw?.display?.style ?? defaults.questionDisplay.style,
      fontSize: Math.min(
        36,
        Math.max(12, raw?.display?.fontSize ?? defaults.questionDisplay.fontSize),
      ),
      showTime: raw?.display?.showTime ?? defaults.questionDisplay.showTime,
      maxWidth: Math.min(
        1200,
        Math.max(320, raw?.display?.maxWidth ?? defaults.questionDisplay.maxWidth),
      ),
    },
  }
}

export default function QuestionBoxManagePage() {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const [mainTab, setMainTab] = useState('inbox')
  const [filter, setFilter] = useState<'all' | 'unread' | 'read' | 'starred' | 'public'>('all')
  const [questions, setQuestions] = useState<QuestionItem[]>(INITIAL_QUESTIONS)
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({})
  const [onScreenId, setOnScreenId] = useState<number | null>(1)

  const obsDisplayUrl = buildObsUrl('/obs/question-display', {
    token: account?.token || 'demo',
    style: account?.settings.questionDisplay.style || 'glass',
  })
  const publicQaUrl = `${getStudioOrigin()}/@${encodeURIComponent(account?.name || 'demo')}/qa`

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } = useSettingDraft({
    source: account
      ? { box: account.settings.questionBox, display: account.settings.questionDisplay }
      : undefined,
    normalize: normalizeQaSettings,
    onSave: async (normalized) => {
      await saveAccountSetting('QuestionBox', normalized.box, isDemoMode)
      await saveAccountSetting('QuestionDisplay', normalized.display, isDemoMode)
      patchLocalSettings('questionBox', normalized.box)
      patchLocalSettings('questionDisplay', normalized.display)
      toast.success('提问箱与投屏配置已保存')
      return true
    },
  })

  const filteredQuestions = useMemo(() => {
    return [...questions]
      .filter((q) => {
        if (filter === 'unread') return q.status === 'unread'
        if (filter === 'read') return q.status === 'read'
        if (filter === 'starred') return q.starred
        if (filter === 'public') return q.isPublic
        return true
      })
      .toSorted((a, b) => Number(b.pinned) - Number(a.pinned) || b.id - a.id)
  }, [questions, filter])

  const handleSaveReply = (id: number) => {
    const text = (replyDrafts[id] ?? '').trim()
    if (!text) {
      toast.warning('请先输入回复内容')
      return
    }
    setQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, reply: text, status: 'read' } : q)),
    )
    toast.success('回复已保存')
  }

  const handleCastToObs = (item: QuestionItem) => {
    setOnScreenId(item.id)
    setQuestions((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'read' } : q)))
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('vtsuru:obs:question-display')
      bc.postMessage({ id: item.id, sender: item.sender, content: item.content, reply: item.reply })
      bc.close()
    }
    toast.success('已推送该提问到 OBS 投屏画面')
  }

  const handleDelete = async (item: QuestionItem) => {
    const ok = await confirm({
      title: '删除该条提问？',
      description: item.content.slice(0, 60),
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return
    setQuestions((prev) => prev.filter((q) => q.id !== item.id))
    if (onScreenId === item.id) setOnScreenId(null)
    toast.success('提问已删除')
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="提问箱管理"
        description="审阅观众棉花糖投递、撰写公开回复、一键投屏至 OBS 并配置投递规则。"
        badge={
          <StatusBadge tone={draft.box.enabled ? 'success' : 'neutral'}>
            {draft.box.enabled ? '接收投递中' : '已暂停接收'}
          </StatusBadge>
        }
        actions={
          <>
            <CopyButton
              text={publicQaUrl}
              label="复制提问箱链接"
              toastMessage="提问箱地址已复制"
            />
            <CopyButton
              text={obsDisplayUrl}
              label="复制投屏 OBS 地址"
              toastMessage="投屏 OBS 地址已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(obsDisplayUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              预览投屏
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="全部提问"
          value={questions.length}
          icon={<MessageSquareHeart className="size-3.5" />}
        />
        <StatMetric
          label="待读提问"
          value={questions.filter((q) => q.status === 'unread').length}
        />
        <StatMetric
          label="已精选"
          value={questions.filter((q) => q.starred).length}
        />
        <StatMetric
          label="已公开展示"
          value={questions.filter((q) => q.isPublic).length}
        />
      </div>

      <Tabs
        value={mainTab}
        onValueChange={(v) => setMainTab(String(v))}
      >
        <TabsList>
          <TabsTrigger value="inbox">提问列表 ({questions.length})</TabsTrigger>
          <TabsTrigger value="settings">提问箱与投屏设置</TabsTrigger>
        </TabsList>

        <TabsContent
          value="inbox"
          className="space-y-4 pt-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', '全部'],
                ['unread', '未读'],
                ['read', '已读'],
                ['starred', '精选'],
                ['public', '已公开'],
              ] as const
            ).map(([val, label]) => (
              <Button
                key={val}
                variant={filter === val ? 'secondary' : 'outline'}
                onClick={() => setFilter(val)}
              >
                {label}
              </Button>
            ))}
          </div>

          {filteredQuestions.length === 0 ? (
            <SurfaceCard>
              <Empty
                icon={<MessageSquareHeart className="size-7" />}
                title="该分类下暂无提问"
                description="分享你的提问箱链接给观众，收到的投递会出现在这里。"
              />
            </SurfaceCard>
          ) : (
            <div className="space-y-3">
              {filteredQuestions.map((item) => {
                const isCasting = onScreenId === item.id
                const replyValue = replyDrafts[item.id] ?? item.reply
                return (
                  <SurfaceCard
                    key={item.id}
                    padding="md"
                    className="space-y-3"
                  >
                    <div className="flex-between flex-wrap gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold text-foreground">{item.sender}</span>
                        <span className="text-[11px] text-muted-foreground">{item.createdAt}</span>
                        {item.status === 'unread' ? (
                          <StatusBadge tone="info">未读</StatusBadge>
                        ) : null}
                        {item.pinned ? <Badge variant="secondary">置顶</Badge> : null}
                        {item.isPublic ? <Badge variant="outline">已公开</Badge> : null}
                        {isCasting ? (
                          <StatusBadge
                            tone="success"
                            pulse
                          >
                            正在投屏
                          </StatusBadge>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1">
                        <SimpleTooltip content="推送到 OBS 投屏">
                          <Button
                            variant={isCasting ? 'brand' : 'outline'}
                            onClick={() => handleCastToObs(item)}
                          >
                            <MonitorUp className="size-3.5" />
                            {isCasting ? '投屏中' : '投屏'}
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content={item.starred ? '取消精选' : '加入精选'}>
                          <Button
                            variant={item.starred ? 'secondary' : 'ghost'}
                            size="icon-sm"
                            aria-label="切换精选"
                            onClick={() =>
                              setQuestions((prev) =>
                                prev.map((q) =>
                                  q.id === item.id ? { ...q, starred: !q.starred } : q,
                                ),
                              )
                            }
                          >
                            <Star
                              className={`size-3.5 ${item.starred ? 'fill-amber-500 text-amber-500' : ''}`}
                            />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content={item.isPublic ? '设为私密' : '公开到主页'}>
                          <Button
                            variant={item.isPublic ? 'secondary' : 'ghost'}
                            size="icon-sm"
                            aria-label="切换公开"
                            onClick={() =>
                              setQuestions((prev) =>
                                prev.map((q) =>
                                  q.id === item.id ? { ...q, isPublic: !q.isPublic } : q,
                                ),
                              )
                            }
                          >
                            <Eye className="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content={item.pinned ? '取消置顶' : '置顶提问'}>
                          <Button
                            variant={item.pinned ? 'secondary' : 'ghost'}
                            size="icon-sm"
                            aria-label="切换置顶"
                            onClick={() =>
                              setQuestions((prev) =>
                                prev.map((q) =>
                                  q.id === item.id ? { ...q, pinned: !q.pinned } : q,
                                ),
                              )
                            }
                          >
                            <Pin className="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="删除提问">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="删除提问"
                            onClick={() => void handleDelete(item)}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </SimpleTooltip>
                      </div>
                    </div>

                    <p className="text-xs text-foreground leading-relaxed bg-muted/40 rounded-md p-3">
                      {item.content}
                    </p>

                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex-1 min-w-52">
                        <Input
                          value={replyValue}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="输入主播回复内容..."
                        />
                      </div>
                      <Button
                        variant="outline"
                        onClick={() => handleSaveReply(item.id)}
                      >
                        <Send className="size-3.5" />
                        保存回复
                      </Button>
                      {item.status === 'unread' ? (
                        <Button
                          variant="ghost"
                          onClick={() =>
                            setQuestions((prev) =>
                              prev.map((q) => (q.id === item.id ? { ...q, status: 'read' } : q)),
                            )
                          }
                        >
                          <Check className="size-3.5" />
                          标为已读
                        </Button>
                      ) : null}
                    </div>
                  </SurfaceCard>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent
          value="settings"
          className="space-y-4 pt-2"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SurfaceCard
              padding="lg"
              className="space-y-3"
            >
              <h2 className="text-sm font-semibold">提问箱接收规则</h2>
              <SettingRow
                title="启用提问箱"
                description="关闭后公开页将停止接收新提问"
                variant="line"
              >
                <Switch
                  checked={draft.box.enabled}
                  onCheckedChange={(v) =>
                    updateDraft((d) => {
                      d.box.enabled = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="允许匿名提问"
                description="观众无需展示个人昵称即可投递"
                variant="line"
              >
                <Switch
                  checked={draft.box.allowAnonymous}
                  onCheckedChange={(v) =>
                    updateDraft((d) => {
                      d.box.allowAnonymous = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="仅限认证观众投递"
                description="要求完成 B 站弹幕快捷认证"
                variant="line"
              >
                <Switch
                  checked={draft.box.requireLogin}
                  onCheckedChange={(v) =>
                    updateDraft((d) => {
                      d.box.requireLogin = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="允许附带图片"
                description="支持观众上传单张参考图"
                variant="line"
              >
                <Switch
                  checked={draft.box.allowImage}
                  onCheckedChange={(v) =>
                    updateDraft((d) => {
                      d.box.allowImage = v
                    })
                  }
                />
              </SettingRow>
              <FormField label="最大字数限制">
                <NumberField
                  min={50}
                  max={2000}
                  step={50}
                  value={draft.box.maxLength}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.box.maxLength = v
                      })
                  }}
                />
              </FormField>
              <FormField label="提问箱引导语">
                <Textarea
                  rows={3}
                  value={draft.box.welcomeText}
                  onChange={(e) =>
                    updateDraft((d) => {
                      d.box.welcomeText = e.target.value
                    })
                  }
                />
              </FormField>
            </SurfaceCard>

            <SurfaceCard
              padding="lg"
              className="space-y-3"
            >
              <h2 className="text-sm font-semibold">OBS 投屏样式 (/obs/question-display)</h2>
              <FormField label="投屏卡片风格">
                <Select
                  value={draft.display.style}
                  onValueChange={(v) => {
                    if (v)
                      updateDraft((d) => {
                        d.display.style = v
                      })
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="classic">经典深色 (classic)</SelectItem>
                    <SelectItem value="fresh">清新浅色 (fresh)</SelectItem>
                    <SelectItem value="glass">毛玻璃 (glass)</SelectItem>
                    <SelectItem value="minimal">极简 (minimal)</SelectItem>
                    <SelectItem value="transparent">纯透明描边 (transparent)</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="正文字号 (px)">
                  <NumberField
                    min={12}
                    max={36}
                    value={draft.display.fontSize}
                    onValueChange={(v) => {
                      if (v !== null)
                        updateDraft((d) => {
                          d.display.fontSize = v
                        })
                    }}
                  />
                </FormField>
                <FormField label="卡片最大宽度 (px)">
                  <NumberField
                    min={320}
                    max={1200}
                    step={20}
                    value={draft.display.maxWidth}
                    onValueChange={(v) => {
                      if (v !== null)
                        updateDraft((d) => {
                          d.display.maxWidth = v
                        })
                    }}
                  />
                </FormField>
              </div>
              <SettingRow
                title="投屏显示投递时间"
                description="在卡片底栏附带投稿时间"
                variant="compact"
              >
                <Switch
                  checked={draft.display.showTime}
                  onCheckedChange={(v) =>
                    updateDraft((d) => {
                      d.display.showTime = v
                    })
                  }
                />
              </SettingRow>
            </SurfaceCard>
          </div>

          <DraftSaveBar
            isDirty={isDirty}
            isSaving={isSaving}
            onSave={saveDraft}
            onReset={resetDraft}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
