import { useQuery } from '@tanstack/react-query'
import type { ResponseMimoCustomVoice } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Badge,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  SimpleTooltip,
  Slider,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  Activity,
  CheckCircle2,
  Mic,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react'
import { useState } from 'react'

import { useAccount } from '../../../../auth/useAccount'
import { SectionCard } from '../SectionCard'
import {
  AZURE_LANGUAGES,
  checkTtsHealth,
  COSYVOICE_LANGUAGE_HINTS,
  COSYVOICE_MODELS,
  COSYVOICE_SYSTEM_VOICES,
  createMimoCustomVoice,
  fetchProviderVoices,
  listCosyVoiceCustomVoices,
  OPENAI_PRESET_VOICES,
  removeMimoCustomVoice,
  updateMimoCustomVoice,
} from './providers'
import { DEFAULT_MIMO_VOICE, PROVIDER_CARDS, type SpeechSettings, type VoiceOption } from './types'

interface VoiceSettingsPanelProps {
  settings: SpeechSettings
  mimoCustomVoices: ResponseMimoCustomVoice[]
  onRefreshMimoCustomVoices: () => Promise<void>
  onUpdateSettings: (updater: (prev: SpeechSettings) => SpeechSettings) => void
  onTestSpeak: (text: string) => void
}

function MimoCustomVoiceDialog(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing: ResponseMimoCustomVoice | null
  onSaved: () => Promise<void>
}) {
  const { open, onOpenChange, editing, onSaved } = props
  const [name, setName] = useState(editing?.name ?? '')
  const [voiceType, setVoiceType] = useState<'clone' | 'design'>('clone')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [directorNote, setDirectorNote] = useState(editing?.directorNote ?? '')
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handlePickAudio = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'audio/*'
    input.onchange = () => {
      setAudioFile(input.files?.[0] ?? null)
    }
    input.click()
  }

  const handleSubmit = async () => {
    const trimmedName = name.trim()
    if (!trimmedName) {
      toast.warning('请填写音色名称')
      return
    }
    if (!editing) {
      if (voiceType === 'clone' && !audioFile) {
        toast.warning('声音复刻模式请上传参考音频')
        return
      }
      if (voiceType === 'design' && !description.trim()) {
        toast.warning('声音设计模式请填写音色描述')
        return
      }
    }
    setSubmitting(true)
    try {
      if (editing) {
        await updateMimoCustomVoice(editing.id, {
          description: editing.type === 'design' ? description.trim() : undefined,
          directorNote: directorNote.trim(),
        })
        toast.success('已更新自定义音色')
      } else {
        await createMimoCustomVoice({
          name: trimmedName,
          type: voiceType,
          description: description.trim() || undefined,
          directorNote: directorNote.trim() || undefined,
          audioFile: audioFile ?? undefined,
        })
        toast.success('已创建自定义音色')
      }
      await onSaved()
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存自定义音色失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? '编辑自定义音色' : '新增 MiMo 自定义音色'}</DialogTitle>
          <DialogDescription className="text-xs">
            支持声音复刻（上传 3~15 秒参考干声）或声音设计（使用自然语言描述目标音色）
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <FormField
            label="音色名称"
            required
          >
            <Input
              value={name}
              readOnly={Boolean(editing)}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：温柔电台声线"
            />
          </FormField>

          {!editing && (
            <FormField label="创建方式">
              <Select
                value={voiceType}
                onValueChange={(v) => setVoiceType((v as 'clone' | 'design') ?? 'clone')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="clone">声音复刻（上传参考音频）</SelectItem>
                  <SelectItem value="design">声音设计（自然语言描述）</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          )}

          {(editing?.type === 'design' || (!editing && voiceType === 'design')) && (
            <FormField
              label="音色描述"
              required
              description="描述年龄、性别、音色质感与语速风格"
            >
              <Textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="例如：20 岁左右的清甜少女音，说话略带微笑感，咬字清晰轻快"
              />
            </FormField>
          )}

          {!editing && voiceType === 'clone' && (
            <FormField
              label="参考音频"
              required
              description="建议 3~15 秒清晰无背景音 WAV/MP3"
            >
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={handlePickAudio}
                >
                  <Upload className="size-3.5" />
                  {audioFile ? '更换音频' : '选择音频文件'}
                </Button>
                {audioFile && (
                  <span className="text-xs text-muted-foreground truncate max-w-48">
                    {audioFile.name}
                  </span>
                )}
              </div>
            </FormField>
          )}

          <FormField
            label="导演提示词 (可选)"
            description="用于微调语气或停顿风格"
          >
            <Input
              value={directorNote}
              onChange={(e) => setDirectorNote(e.target.value)}
              placeholder="例如：语气热情欢快，句尾略微上扬"
            />
          </FormField>
        </div>

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="brand"
            disabled={submitting}
            onClick={() => void handleSubmit()}
          >
            {submitting ? '保存中...' : '保存'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function VoiceSettingsPanel({
  settings,
  mimoCustomVoices,
  onRefreshMimoCustomVoices,
  onUpdateSettings,
  onTestSpeak,
}: VoiceSettingsPanelProps) {
  const { account, isDemoMode } = useAccount()
  const [previewText, setPreviewText] = useState('这是一条读弹幕语音测试消息，欢迎来到直播间！')
  const [healthText, setHealthText] = useState<string | null>(null)
  const [checkingHealth, setCheckingHealth] = useState(false)
  const [fetchingCosyCustom, setFetchingCosyCustom] = useState(false)
  const [mimoDialogOpen, setMimoDialogOpen] = useState(false)
  const [editingMimoVoice, setEditingMimoVoice] = useState<ResponseMimoCustomVoice | null>(null)

  const voicesQuery = useQuery({
    queryKey: ['speech', 'voices', settings.provider, isDemoMode],
    queryFn: async () => {
      if (isDemoMode && settings.provider !== 'local' && settings.provider !== 'openai') {
        if (settings.provider === 'azure') {
          return [
            { label: '[中文(中国)] 晓晓 (女)', value: 'zh-CN-XiaoxiaoNeural' },
            { label: '[中文(中国)] 云希 (男)', value: 'zh-CN-YunxiNeural' },
            { label: '[中文(中国)] 晓伊 (女)', value: 'zh-CN-XiaoyiNeural' },
          ] satisfies VoiceOption[]
        }
        if (settings.provider === 'mimo') {
          return [
            { label: '冰糖  中·女', value: '冰糖' },
            { label: '沉稳解说  中·男', value: '沉稳解说' },
          ] satisfies VoiceOption[]
        }
        if (settings.provider === 'grok-tts') {
          return [{ label: 'Eve (默认)', value: 'eve' }] satisfies VoiceOption[]
        }
        if (settings.provider === 'qwen-tts') {
          return [{ label: '龙安灵心 (默认)', value: 'longanlingxin' }] satisfies VoiceOption[]
        }
      }
      return fetchProviderVoices(settings.provider, settings, account?.token, false)
    },
    staleTime: 120_000,
  })

  const voices = voicesQuery.data ?? []

  const handleRefreshVoices = async () => {
    try {
      await fetchProviderVoices(settings.provider, settings, account?.token, true)
      await voicesQuery.refetch()
      toast.success('已刷新音色列表')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '刷新音色列表失败')
    }
  }

  const handleHealthCheck = async () => {
    setCheckingHealth(true)
    try {
      const res = await checkTtsHealth()
      setHealthText(res.statusText)
      if (res.ok) toast.success(res.statusText)
      else toast.error(res.statusText)
    } finally {
      setCheckingHealth(false)
    }
  }

  const handleSyncCosyCustomVoices = async () => {
    const apiKey = settings.providers.cosyvoice.apiKey?.trim()
    if (!apiKey) {
      toast.warning('请先填写阿里云 DashScope API Key')
      return
    }
    setFetchingCosyCustom(true)
    try {
      const list = await listCosyVoiceCustomVoices(apiKey)
      onUpdateSettings((prev) => ({
        ...prev,
        providers: {
          ...prev.providers,
          cosyvoice: {
            ...prev.providers.cosyvoice,
            customVoices: list,
          },
        },
      }))
      toast.success(`已拉取 ${list.length} 个自定义音色`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '拉取自定义音色失败')
    } finally {
      setFetchingCosyCustom(false)
    }
  }

  const handleDeleteMimoCustom = async (id: number) => {
    try {
      await removeMimoCustomVoice(id)
      if (settings.providers.mimo.mimoVoice === `custom:${id}`) {
        onUpdateSettings((prev) => ({
          ...prev,
          providers: {
            ...prev.providers,
            mimo: { ...prev.providers.mimo, mimoVoice: DEFAULT_MIMO_VOICE },
          },
        }))
      }
      await onRefreshMimoCustomVoices()
      toast.success('已删除自定义音色')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title="语音合成引擎"
        description="选择用于读弹幕的语音提供方；本地引擎零延迟免费，云端引擎音质更自然"
        action={
          <Button
            variant="outline"
            disabled={checkingHealth}
            onClick={() => void handleHealthCheck()}
          >
            <Activity className="size-3.5" />
            {checkingHealth ? '检测中...' : '服务连通性检查'}
          </Button>
        }
      >
        {healthText && (
          <Alert className="mb-3">
            <CheckCircle2 className="size-4" />
            <AlertDescription>{healthText}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {PROVIDER_CARDS.map((card) => {
            const active = settings.provider === card.id
            return (
              <Button
                key={card.id}
                variant={active ? 'default' : 'outline'}
                className="h-auto py-2.5 px-3 flex flex-col items-start text-left gap-1 whitespace-normal"
                onClick={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    provider: card.id,
                  }))
                }
              >
                <div className="flex items-center justify-between w-full gap-1">
                  <span className="text-xs font-semibold">{card.name}</span>
                  {card.badge && (
                    <Badge variant={active ? 'secondary' : 'outline'}>{card.badge}</Badge>
                  )}
                </div>
                <span className="text-[11px] opacity-80 line-clamp-2 font-normal">
                  {card.description}
                </span>
              </Button>
            )
          })}
        </div>
      </SectionCard>

      {/* 渠道专属配置 */}
      <SectionCard
        title="音色与渠道参数"
        action={
          settings.provider !== 'api' &&
          settings.provider !== 'openai' && (
            <Button
              variant="outline"
              disabled={voicesQuery.isFetching}
              onClick={() => void handleRefreshVoices()}
            >
              <RefreshCw className="size-3.5" />
              刷新音色
            </Button>
          )
        }
      >
        <div className="space-y-4">
          {settings.provider === 'local' && (
            <FormField label="本地音色">
              <Select
                value={settings.speechInfo.voice || '__default__'}
                onValueChange={(v) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    speechInfo: {
                      ...prev.speechInfo,
                      voice: v === '__default__' || !v ? '' : v,
                    },
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="跟随系统默认" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default__">跟随系统默认</SelectItem>
                  {voices.map((v) => (
                    <SelectItem
                      key={v.value}
                      value={v.value}
                    >
                      {v.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}

          {settings.provider === 'azure' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <FormField label="目标语言">
                <Select
                  value={settings.providers.azure.azureLanguage}
                  onValueChange={(v) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      providers: {
                        ...prev.providers,
                        azure: { ...prev.providers.azure, azureLanguage: v ?? 'zh-CN' },
                      },
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AZURE_LANGUAGES.map((lang) => (
                      <SelectItem
                        key={lang.value}
                        value={lang.value}
                      >
                        {lang.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="Azure 神经音色">
                <Select
                  value={settings.providers.azure.azureVoice}
                  onValueChange={(v) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      providers: {
                        ...prev.providers,
                        azure: {
                          ...prev.providers.azure,
                          azureVoice: v ?? 'zh-CN-XiaoxiaoNeural',
                        },
                      },
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {voices.length === 0 ? (
                      <SelectItem value={settings.providers.azure.azureVoice}>
                        {settings.providers.azure.azureVoice}
                      </SelectItem>
                    ) : (
                      voices.map((v) => (
                        <SelectItem
                          key={v.value}
                          value={v.value}
                        >
                          {v.label}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </FormField>
            </div>
          )}

          {settings.provider === 'cosyvoice' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <FormField label="CosyVoice 模型">
                  <Select
                    value={settings.providers.cosyvoice.model}
                    onValueChange={(v) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        providers: {
                          ...prev.providers,
                          cosyvoice: {
                            ...prev.providers.cosyvoice,
                            model: v ?? 'cosyvoice-v3-flash',
                          },
                        },
                      }))
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COSYVOICE_MODELS.map((m) => (
                        <SelectItem
                          key={m.value}
                          value={m.value}
                        >
                          {m.label} ({m.price})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="语言提示">
                  <Select
                    value={settings.providers.cosyvoice.languageHint || '__auto__'}
                    onValueChange={(v) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        providers: {
                          ...prev.providers,
                          cosyvoice: {
                            ...prev.providers.cosyvoice,
                            languageHint: v === '__auto__' || !v ? '' : v,
                          },
                        },
                      }))
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COSYVOICE_LANGUAGE_HINTS.map((h) => (
                        <SelectItem
                          key={h.value || '__auto__'}
                          value={h.value || '__auto__'}
                        >
                          {h.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <FormField
                label="音色选择"
                description="3.5 模型仅支持在 DashScope 训练的自定义复刻音色"
              >
                <Select
                  value={settings.providers.cosyvoice.voice}
                  onValueChange={(v) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      providers: {
                        ...prev.providers,
                        cosyvoice: {
                          ...prev.providers.cosyvoice,
                          voice: v ?? 'longanyang',
                        },
                      },
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COSYVOICE_SYSTEM_VOICES.map((v) => (
                      <SelectItem
                        key={v.value}
                        value={v.value}
                      >
                        {v.label}
                      </SelectItem>
                    ))}
                    {settings.providers.cosyvoice.customVoices.map((v) => (
                      <SelectItem
                        key={`custom-${v.value}`}
                        value={v.value}
                      >
                        [自定义] {v.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField
                label="阿里云 DashScope API Key (可选)"
                description="留空时走 VTsuru 托管节点；填写后将由浏览器直连阿里云并发起复刻音色拉取"
              >
                <div className="flex items-center gap-2">
                  <Input
                    type="password"
                    value={settings.providers.cosyvoice.apiKey}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        providers: {
                          ...prev.providers,
                          cosyvoice: {
                            ...prev.providers.cosyvoice,
                            apiKey: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder="sk-..."
                  />
                  <Button
                    variant="outline"
                    disabled={fetchingCosyCustom}
                    onClick={() => void handleSyncCosyCustomVoices()}
                  >
                    {fetchingCosyCustom ? '同步中...' : '拉取复刻音色'}
                  </Button>
                </div>
              </FormField>
            </div>
          )}

          {settings.provider === 'mimo' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <FormField label="MiMo 预设/自定义音色">
                  <Select
                    value={settings.providers.mimo.mimoVoice}
                    onValueChange={(v) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        providers: {
                          ...prev.providers,
                          mimo: {
                            ...prev.providers.mimo,
                            mimoVoice: v ?? DEFAULT_MIMO_VOICE,
                          },
                        },
                      }))
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(voices.length > 0 ? voices : [{ label: '冰糖', value: '冰糖' }]).map(
                        (v) => (
                          <SelectItem
                            key={v.value}
                            value={v.value}
                          >
                            {v.label}
                          </SelectItem>
                        ),
                      )}
                      {mimoCustomVoices.map((cv) => (
                        <SelectItem
                          key={`custom:${cv.id}`}
                          value={`custom:${cv.id}`}
                        >
                          [自定义] {cv.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField
                  label="风格标签 (可选)"
                  description="例如：<开心> 或 <耳语>（仅预设音色生效）"
                >
                  <Input
                    value={settings.providers.mimo.mimoStyleTag}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        providers: {
                          ...prev.providers,
                          mimo: { ...prev.providers.mimo, mimoStyleTag: e.target.value },
                        },
                      }))
                    }
                    placeholder="例如：<开心>"
                  />
                </FormField>
              </div>

              <FormField
                label="MiMo API Key (可选)"
                description="留空时由 VTsuru 服务器代发；填写后直连 api.xiaomimimo.com"
              >
                <Input
                  type="password"
                  value={settings.providers.mimo.mimoApiKey}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      providers: {
                        ...prev.providers,
                        mimo: { ...prev.providers.mimo, mimoApiKey: e.target.value },
                      },
                    }))
                  }
                  placeholder="填写自定义小米 MiMo Key"
                />
              </FormField>

              <div className="rounded-lg border border-border p-3 space-y-2.5 bg-muted/20">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <Mic className="size-3.5" />
                    我的 MiMo 自定义音色 ({mimoCustomVoices.length})
                  </div>
                  <Button
                    variant="outline"
                    disabled={isDemoMode || !account}
                    onClick={() => {
                      setEditingMimoVoice(null)
                      setMimoDialogOpen(true)
                    }}
                  >
                    <Plus className="size-3.5" />
                    创建自定义音色
                  </Button>
                </div>

                {mimoCustomVoices.length === 0 ? (
                  <Empty description="暂无自定义音色，点击右上角可上传音频复刻或描述设计" />
                ) : (
                  <div className="space-y-1.5">
                    {mimoCustomVoices.map((cv) => {
                      const active = settings.providers.mimo.mimoVoice === `custom:${cv.id}`
                      return (
                        <div
                          key={cv.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-background px-2.5 py-1.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium truncate">{cv.name}</span>
                              <Badge variant="outline">
                                {cv.type === 'clone' ? '复刻' : '设计'}
                              </Badge>
                              {active && <Badge variant="default">使用中</Badge>}
                            </div>
                            {cv.directorNote && (
                              <p className="text-[11px] text-muted-foreground truncate">
                                {cv.directorNote}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              variant={active ? 'secondary' : 'outline'}
                              onClick={() =>
                                onUpdateSettings((prev) => ({
                                  ...prev,
                                  providers: {
                                    ...prev.providers,
                                    mimo: {
                                      ...prev.providers.mimo,
                                      mimoVoice: `custom:${cv.id}`,
                                    },
                                  },
                                }))
                              }
                            >
                              {active ? '已选' : '使用'}
                            </Button>
                            <SimpleTooltip content="编辑">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  setEditingMimoVoice(cv)
                                  setMimoDialogOpen(true)
                                }}
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                            </SimpleTooltip>
                            <Popconfirm
                              title="删除自定义音色"
                              description={`确定删除「${cv.name}」吗？`}
                              destructive
                              onConfirm={() => void handleDeleteMimoCustom(cv.id)}
                            >
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </Popconfirm>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {(settings.provider === 'grok-tts' || settings.provider === 'qwen-tts') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <FormField label="音色">
                <Select
                  value={
                    settings.provider === 'grok-tts'
                      ? settings.providers['grok-tts'].voice
                      : settings.providers['qwen-tts'].voice
                  }
                  onValueChange={(v) => {
                    const key = settings.provider === 'grok-tts' ? 'grok-tts' : 'qwen-tts'
                    onUpdateSettings((prev) => ({
                      ...prev,
                      providers: {
                        ...prev.providers,
                        [key]: {
                          ...prev.providers[key],
                          voice: v ?? '',
                        },
                      },
                    }))
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="请选择音色" />
                  </SelectTrigger>
                  <SelectContent>
                    {voices.map((v) => (
                      <SelectItem
                        key={v.value}
                        value={v.value}
                      >
                        {v.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              {settings.provider === 'grok-tts' && (
                <FormField label="语言代码">
                  <Input
                    value={settings.providers['grok-tts'].language ?? 'zh'}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        providers: {
                          ...prev.providers,
                          'grok-tts': {
                            ...prev.providers['grok-tts'],
                            language: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder="zh / en / ja"
                  />
                </FormField>
              )}
            </div>
          )}

          {settings.provider === 'openai' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <FormField label="Base URL">
                <Input
                  value={settings.providers.openai.baseUrl}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      providers: {
                        ...prev.providers,
                        openai: { ...prev.providers.openai, baseUrl: e.target.value },
                      },
                    }))
                  }
                  placeholder="https://api.openai.com"
                />
              </FormField>
              <FormField
                label="API Key"
                required
              >
                <Input
                  type="password"
                  value={settings.providers.openai.apiKey}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      providers: {
                        ...prev.providers,
                        openai: { ...prev.providers.openai, apiKey: e.target.value },
                      },
                    }))
                  }
                  placeholder="sk-..."
                />
              </FormField>
              <FormField label="模型">
                <Input
                  value={settings.providers.openai.model}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      providers: {
                        ...prev.providers,
                        openai: { ...prev.providers.openai, model: e.target.value },
                      },
                    }))
                  }
                  placeholder="tts-1 / tts-1-hd / gpt-4o-mini-tts"
                />
              </FormField>
              <FormField label="音色">
                <Select
                  value={settings.providers.openai.voice}
                  onValueChange={(v) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      providers: {
                        ...prev.providers,
                        openai: { ...prev.providers.openai, voice: v ?? 'alloy' },
                      },
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OPENAI_PRESET_VOICES.map((v) => (
                      <SelectItem
                        key={v.value}
                        value={v.value}
                      >
                        {v.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </div>
          )}

          {settings.provider === 'api' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <FormField label="协议类型">
                  <Select
                    value={settings.providers.api.voiceAPISchemeType}
                    onValueChange={(v) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        providers: {
                          ...prev.providers,
                          api: {
                            ...prev.providers.api,
                            voiceAPISchemeType: (v as 'http' | 'https') ?? 'https',
                          },
                        },
                      }))
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="https">https://</SelectItem>
                      <SelectItem value="http">http://</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <div className="md:col-span-3">
                  <FormField
                    label="API 模板地址"
                    description="使用 {{text}} 作为朗读文本占位符"
                  >
                    <Input
                      value={settings.providers.api.voiceAPI}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            api: { ...prev.providers.api, voiceAPI: e.target.value },
                          },
                        }))
                      }
                      placeholder="example.com/tts?text={{text}}"
                    />
                  </FormField>
                </div>
              </div>

              <SettingRow
                title="直连 HTTP 接口（不经过 HTTPS 代理）"
                description="仅在本地调试或允许混合内容时开启"
              >
                <Switch
                  checked={settings.providers.api.useAPIDirectly}
                  onCheckedChange={(val) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      providers: {
                        ...prev.providers,
                        api: { ...prev.providers.api, useAPIDirectly: val },
                      },
                    }))
                  }
                />
              </SettingRow>

              <SettingRow
                title="对用户名加引号分段"
                description="适配部分需要将用户名与正文切分的 Bert-VITS2 接口"
              >
                <Switch
                  checked={settings.providers.api.splitText}
                  onCheckedChange={(val) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      providers: {
                        ...prev.providers,
                        api: { ...prev.providers.api, splitText: val },
                      },
                    }))
                  }
                />
              </SettingRow>
            </div>
          )}

          {/* 音量 / 语速 / 音调 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-border">
            <FormField label={`音量 (${Math.round(settings.speechInfo.volume * 100)}%)`}>
              <Slider
                value={[settings.speechInfo.volume]}
                min={0}
                max={1}
                step={0.05}
                onValueChange={(v) => {
                  const val = Array.isArray(v) ? (v[0] ?? 1) : v
                  onUpdateSettings((prev) => ({
                    ...prev,
                    speechInfo: { ...prev.speechInfo, volume: val },
                  }))
                }}
              />
            </FormField>

            <FormField label={`语速 (${settings.speechInfo.rate.toFixed(2)}x)`}>
              <Slider
                value={[settings.speechInfo.rate]}
                min={0.5}
                max={2}
                step={0.05}
                onValueChange={(v) => {
                  const val = Array.isArray(v) ? (v[0] ?? 1) : v
                  onUpdateSettings((prev) => ({
                    ...prev,
                    speechInfo: { ...prev.speechInfo, rate: val },
                  }))
                }}
              />
            </FormField>

            <FormField label={`音调 (${settings.speechInfo.pitch.toFixed(2)})`}>
              <Slider
                value={[settings.speechInfo.pitch]}
                min={0.5}
                max={2}
                step={0.05}
                onValueChange={(v) => {
                  const val = Array.isArray(v) ? (v[0] ?? 1) : v
                  onUpdateSettings((prev) => ({
                    ...prev,
                    speechInfo: { ...prev.speechInfo, pitch: val },
                  }))
                }}
              />
            </FormField>
          </div>

          {/* 试听测试 */}
          <div className="flex items-center gap-2 pt-2 border-t border-border">
            <Volume2 className="size-4 text-muted-foreground shrink-0" />
            <Input
              value={previewText}
              onChange={(e) => setPreviewText(e.target.value)}
              placeholder="输入试听句子..."
            />
            <Button
              variant="brand"
              className="shrink-0"
              onClick={() => onTestSpeak(previewText)}
            >
              <Play className="size-3.5" />
              试听效果
            </Button>
          </div>
        </div>
      </SectionCard>

      {mimoDialogOpen && (
        <MimoCustomVoiceDialog
          key={editingMimoVoice?.id ?? 'new'}
          open={mimoDialogOpen}
          onOpenChange={setMimoDialogOpen}
          editing={editingMimoVoice}
          onSaved={onRefreshMimoCustomVoices}
        />
      )}
    </div>
  )
}
