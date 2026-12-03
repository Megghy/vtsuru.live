import type { ViolationTypes } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  confirm,
  DraftSaveBar,
  Empty,
  FormField,
  Input,
  NumberField,
  Separator,
  SettingRow,
  SimpleTooltip,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Eye, EyeOff, Plus, ShieldBan, Trash2, X } from 'lucide-react'
import { useState } from 'react'

import {
  VIOLATION_TAG_OPTIONS,
  type FullQuestionBoxSettings,
  type QABlockedSenders,
  type QATagInfo,
} from './types'

const SAFETY_LEVELS = [
  { level: 0, label: '无', desc: '完全关闭 AI 内容审查' },
  { level: 1, label: '宽松', desc: '仅拦截极端内容 (得分 <= 30)' },
  { level: 2, label: '一般', desc: '拦截潜在冒犯性内容 (得分 <= 60)' },
  { level: 3, label: '严格', desc: '拦截所有可能不适内容 (得分 <= 90)' },
] as const

export function QuestionBoxSettingsTab({
  draft,
  isDirty,
  isSaving,
  tags,
  blockedSenders,
  updatingBlocked,
  receiveQuestionEmail,
  receiveQuestionReplyEmail,
  savingEmailKey,
  onUpdateDraft,
  onSaveDraft,
  onResetDraft,
  onAddTag,
  onToggleTagVisible,
  onDeleteTag,
  onOpenBlockedDialog,
  onUnblockUid,
  onClearAnonymousBlocked,
  onToggleEmailNotify,
}: {
  draft: FullQuestionBoxSettings
  isDirty: boolean
  isSaving: boolean
  tags: QATagInfo[]
  blockedSenders: QABlockedSenders
  updatingBlocked: boolean
  receiveQuestionEmail: boolean
  receiveQuestionReplyEmail: boolean
  savingEmailKey: 'recieveQA' | 'recieveQAReply' | null
  onUpdateDraft: (updater: (d: FullQuestionBoxSettings) => void) => void
  onSaveDraft: () => Promise<boolean>
  onResetDraft: () => void
  onAddTag: (name: string) => Promise<void>
  onToggleTagVisible: (name: string, visible: boolean) => Promise<void>
  onDeleteTag: (name: string) => Promise<void>
  onOpenBlockedDialog: () => void
  onUnblockUid: (uid: number) => Promise<void>
  onClearAnonymousBlocked: () => Promise<void>
  onToggleEmailNotify: (key: 'recieveQA' | 'recieveQAReply', checked: boolean) => Promise<void>
}) {
  const [newTagName, setNewTagName] = useState('')
  const [blockedKeywordsText, setBlockedKeywordsText] = useState(() =>
    (draft.blockedKeywords ?? []).join('\n'),
  )

  const sortedTags = [...tags].toSorted((a, b) => b.createAt - a.createAt)
  const currentSafetyDesc = SAFETY_LEVELS.find((l) => l.level === draft.saftyLevel)?.desc ?? ''

  const isViolationChecked = (type: ViolationTypes): boolean => {
    const list = draft.blockedTags
    if (!list || list.length === 0) {
      return VIOLATION_TAG_OPTIONS.find((t) => t.type === type)?.defaultChecked ?? false
    }
    return list.includes(type)
  }

  const toggleViolation = (type: ViolationTypes) => {
    onUpdateDraft((d) => {
      const current = d.blockedTags
        ? [...d.blockedTags]
        : VIOLATION_TAG_OPTIONS.filter((t) => t.defaultChecked).map((t) => t.type)
      d.blockedTags = current.includes(type)
        ? current.filter((x) => x !== type)
        : [...current, type]
    })
  }

  const handleAddTag = async () => {
    const trimmed = newTagName.trim()
    if (!trimmed) {
      toast.warning('请输入标签名称')
      return
    }
    await onAddTag(trimmed)
    setNewTagName('')
  }

  const handleDeleteTagConfirm = async (name: string) => {
    const ok = await confirm({
      title: `删除话题「#${name}」？`,
      description: '已有提问的标签文本不会丢失，但公开投稿页不再显示该选项。',
      confirmText: '确认删除',
      destructive: true,
    })
    if (ok) await onDeleteTag(name)
  }

  const handleClearAnonConfirm = async () => {
    const ok = await confirm({
      title: '清空匿名来源黑名单？',
      description: '清空后之前被拉黑的匿名来源将恢复投稿权限。',
      confirmText: '确认清空',
      destructive: true,
    })
    if (ok) await onClearAnonymousBlocked()
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* 左栏：收件状态、基础权限、AI 审查与邮件 */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="p-3.5 pb-2">
              <CardTitle className="text-xs font-semibold">收件状态与投稿公告</CardTitle>
            </CardHeader>
            <CardContent className="p-3.5 pt-1 space-y-3">
              <SettingRow
                title="暂停接收新提问"
                description="开启后仍保留公开已回复列表，但不接受新的提问投稿"
                variant="compact"
              >
                <Switch
                  checked={draft.pauseAccepting}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.pauseAccepting = v
                    })
                  }
                />
              </SettingRow>

              {draft.pauseAccepting ? (
                <FormField
                  label="暂停收件提示语"
                  description="展示给访问提问页的观众（留空使用默认文案）"
                >
                  <Input
                    maxLength={200}
                    value={draft.pauseMessage ?? ''}
                    onChange={(e) =>
                      onUpdateDraft((d) => {
                        d.pauseMessage = e.target.value || null
                      })
                    }
                    placeholder="例如：近期准备新歌回，下周重新开放提问箱~"
                  />
                </FormField>
              ) : null}

              <FormField
                label="提问箱顶部公告 / 投稿须知"
                description="固定展示在提问输入框上方，最多 500 字"
              >
                <Textarea
                  rows={3}
                  maxLength={500}
                  value={draft.notice ?? ''}
                  onChange={(e) =>
                    onUpdateDraft((d) => {
                      d.notice = e.target.value || null
                    })
                  }
                  placeholder="例如：欢迎投递杂谈话题、歌曲推荐，不接受节奏与引战内容"
                />
              </FormField>

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  label="发件冷却 (秒)"
                  description="5–3600 秒"
                >
                  <NumberField
                    min={5}
                    max={3600}
                    value={draft.cooldownSeconds}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.cooldownSeconds = v
                        })
                    }}
                  />
                </FormField>
                <FormField
                  label="单条字数上限"
                  description="50–10000 字"
                >
                  <NumberField
                    min={50}
                    max={10000}
                    step={50}
                    value={draft.maxMessageLength}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.maxMessageLength = v
                        })
                    }}
                  />
                </FormField>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-3.5 pb-2">
              <CardTitle className="text-xs font-semibold">基础权限与展示</CardTitle>
            </CardHeader>
            <CardContent className="p-3.5 pt-1 space-y-2">
              <SettingRow
                title="允许未注册 / 未登录用户提问"
                variant="line"
              >
                <Switch
                  checked={draft.allowUnregistedUser}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.allowUnregistedUser = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="允许已登录用户隐藏身份 (匿名)"
                variant="line"
              >
                <Switch
                  checked={draft.allowAnonymous}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.allowAnonymous = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="允许提问附带图片"
                variant="line"
              >
                <Switch
                  checked={draft.allowImageUpload}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.allowImageUpload = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="在提问页显示公开回复"
                variant="line"
              >
                <Switch
                  checked={draft.showPublicReplies}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.showPublicReplies = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="新提问默认公开展示"
                variant="line"
              >
                <Switch
                  checked={draft.defaultPublic}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.defaultPublic = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="允许有身份的提问者在回复后追问"
                variant="line"
              >
                <Switch
                  checked={draft.allowFollowUp}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.allowFollowUp = v
                    })
                  }
                />
              </SettingRow>
              {draft.allowFollowUp ? (
                <FormField label="每条提问最多追问次数">
                  <NumberField
                    min={1}
                    max={10}
                    value={draft.maxFollowUps}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.maxFollowUps = v
                        })
                    }}
                  />
                </FormField>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-3.5 pb-2">
              <CardTitle className="text-xs font-semibold">内容审查与屏蔽词</CardTitle>
            </CardHeader>
            <CardContent className="p-3.5 pt-1 space-y-3">
              <FormField
                label="AI 过滤强度"
                extra={currentSafetyDesc}
              >
                <div className="grid grid-cols-4 gap-1.5">
                  {SAFETY_LEVELS.map((lv) => (
                    <Button
                      key={lv.level}
                      size="xs"
                      variant={draft.saftyLevel === lv.level ? 'brand' : 'outline'}
                      onClick={() =>
                        onUpdateDraft((d) => {
                          d.saftyLevel = lv.level
                        })
                      }
                    >
                      {lv.label}
                    </Button>
                  ))}
                </div>
              </FormField>

              {draft.saftyLevel > 0 ? (
                <div className="space-y-2.5 pt-2 border-t border-border/60">
                  <FormField
                    label="自选拦截分类"
                    description="勾选希望自动移入垃圾站的违规分类"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {VIOLATION_TAG_OPTIONS.map((opt) => {
                        const checked = isViolationChecked(opt.type)
                        return (
                          <label
                            key={opt.type}
                            className="flex items-start gap-2 rounded-md border border-border/70 p-2 cursor-pointer hover:bg-muted/30"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => toggleViolation(opt.type)}
                              className="mt-0.5"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-foreground">{opt.label}</div>
                              <div className="text-[11px] text-muted-foreground line-clamp-1">
                                {opt.desc}
                              </div>
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  </FormField>

                  <SettingRow
                    title="审查提问附带的图片"
                    description="多模态识别配图中的违规内容"
                    variant="compact"
                  >
                    <Switch
                      checked={draft.reviewImages}
                      onCheckedChange={(v) =>
                        onUpdateDraft((d) => {
                          d.reviewImages = v
                        })
                      }
                    />
                  </SettingRow>
                </div>
              ) : null}

              <FormField
                label="自定义屏蔽词（本地优先拦截）"
                description="每行一个关键词，支持 /正则/ 语法，命中后直接移入垃圾站"
              >
                <Textarea
                  rows={3}
                  value={blockedKeywordsText}
                  onChange={(e) => {
                    const val = e.target.value
                    setBlockedKeywordsText(val)
                    const items = val
                      .split(/\r?\n/)
                      .map((l) => l.trim())
                      .filter(Boolean)
                      .slice(0, 100)
                    onUpdateDraft((d) => {
                      d.blockedKeywords = items.length > 0 ? items : null
                    })
                  }}
                  placeholder="每行输入一个屏蔽词"
                />
              </FormField>

              <Separator />

              <SettingRow
                title="收到新提问时发送邮件通知"
                description="立即生效，无需点击底部保存"
                variant="compact"
              >
                <Switch
                  checked={receiveQuestionEmail}
                  disabled={savingEmailKey !== null}
                  onCheckedChange={(checked) => void onToggleEmailNotify('recieveQA', checked)}
                />
              </SettingRow>
              <SettingRow
                title="我发送的提问收到回复时发送邮件通知"
                description="立即生效，无需点击底部保存"
                variant="compact"
              >
                <Switch
                  checked={receiveQuestionReplyEmail}
                  disabled={savingEmailKey !== null}
                  onCheckedChange={(checked) => void onToggleEmailNotify('recieveQAReply', checked)}
                />
              </SettingRow>
            </CardContent>
          </Card>
        </div>

        {/* 右栏：话题标签管理 + 已屏蔽发问者 */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="p-3.5 pb-2">
              <CardTitle className="text-xs font-semibold">自定义标签 / 话题管理</CardTitle>
            </CardHeader>
            <CardContent className="p-3.5 pt-1 space-y-3">
              <div className="flex items-center gap-2">
                <Input
                  maxLength={20}
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddTag()
                  }}
                  placeholder="输入新话题名称..."
                  className="flex-1"
                />
                <Button
                  variant="brand"
                  disabled={!newTagName.trim()}
                  onClick={() => void handleAddTag()}
                >
                  <Plus className="size-3.5" />
                  添加
                </Button>
              </div>

              {sortedTags.length === 0 ? (
                <Empty
                  title="暂无话题标签"
                  description="添加后可在公开提问页供观众分类投递。"
                  className="py-6"
                />
              ) : (
                <div className="space-y-1.5 max-h-96 overflow-y-auto scrollbar-thin pr-1">
                  {sortedTags.map((tag) => (
                    <div
                      key={tag.name}
                      className="flex-between rounded-md border border-border bg-card px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant={tag.visiable ? 'brand' : 'outline'}>#{tag.name}</Badge>
                        {!tag.visiable ? (
                          <span className="text-[11px] text-muted-foreground">已隐藏</span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <SimpleTooltip content={tag.visiable ? '在提问页隐藏' : '在提问页显示'}>
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label="切换话题显隐"
                            onClick={() => void onToggleTagVisible(tag.name, !tag.visiable)}
                          >
                            {tag.visiable ? (
                              <Eye className="size-3.5" />
                            ) : (
                              <EyeOff className="size-3.5 text-muted-foreground" />
                            )}
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="删除话题">
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label="删除话题"
                            onClick={() => void handleDeleteTagConfirm(tag.name)}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </SimpleTooltip>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-3.5 pb-2 flex-row items-center justify-between space-y-0">
              <div className="flex items-center gap-1.5">
                <ShieldBan className="size-4 text-muted-foreground" />
                <CardTitle className="text-xs font-semibold">已拉黑的提问来源</CardTitle>
              </div>
              <Button
                size="xs"
                variant="outline"
                onClick={onOpenBlockedDialog}
              >
                管理弹窗
              </Button>
            </CardHeader>
            <CardContent className="p-3.5 pt-1 space-y-3 text-xs">
              <div className="flex-between">
                <span className="text-muted-foreground">匿名来源黑名单</span>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{blockedSenders.anonymousHashCount} 条</Badge>
                  {blockedSenders.anonymousHashCount > 0 ? (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={updatingBlocked}
                      onClick={() => void handleClearAnonConfirm()}
                    >
                      清空
                    </Button>
                  ) : null}
                </div>
              </div>

              {blockedSenders.blockedBiliUids.length > 0 ? (
                <div className="space-y-1.5 pt-2 border-t border-border/60">
                  <div className="text-[11px] text-muted-foreground">已拉黑的 B 站 UID</div>
                  <div className="flex flex-wrap gap-1.5">
                    {blockedSenders.blockedBiliUids.map((uid) => (
                      <Badge
                        key={uid}
                        variant="outline"
                        className="gap-1 pr-1 tabular-nums"
                      >
                        <span>UID {uid}</span>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          disabled={updatingBlocked}
                          aria-label={`解除拉黑 UID ${uid}`}
                          onClick={() => void onUnblockUid(uid)}
                        >
                          <X className="size-2.5" />
                        </Button>
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  暂无拉黑的 B 站 UID；在提问卡片更多操作中可一键拉黑发问者。
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <DraftSaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        onSave={() => void onSaveDraft()}
        onReset={onResetDraft}
      />
    </div>
  )
}
