import { useQuery } from '@tanstack/react-query'
import {
  listCosyVoiceCustomVoices,
  previewMimoCustomVoice,
  removeMimoCustomVoice,
  saveMimoCustomVoice,
} from '@vtsuru/api'
import type { ResponseMimoCustomVoice } from '@vtsuru/api/generated'
import { DEFAULT_MIMO_TTS } from '@vtsuru/shared'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  CosyVoiceTtsFields,
  FormField,
  Input,
  MimoVoiceManager,
  OpenAiTtsFields,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Slider,
  Switch,
  toast,
} from '@vtsuru/ui'
import { Activity, CheckCircle2, Play, RefreshCw, Volume2 } from 'lucide-react'
import { useState } from 'react'

import { useAccount } from '../../../../auth/useAccount'
import { SectionCard } from '../SectionCard'
import { AZURE_LANGUAGES, checkTtsHealth, fetchProviderVoices } from './providers'
import { PROVIDER_CARDS, type SpeechSettings, type VoiceOption } from './types'

interface VoiceSettingsPanelProps {
  settings: SpeechSettings
  mimoCustomVoices: ResponseMimoCustomVoice[]
  onRefreshMimoCustomVoices: () => Promise<void>
  onUpdateSettings: (updater: (prev: SpeechSettings) => SpeechSettings) => void
  onTestSpeak: (text: string) => void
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
            <CosyVoiceTtsFields
              settings={settings.providers.cosyvoice}
              listCustomVoices={listCosyVoiceCustomVoices}
              onChange={(patch) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  providers: {
                    ...prev.providers,
                    cosyvoice: { ...prev.providers.cosyvoice, ...patch },
                  },
                }))
              }
            />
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
                            mimoVoice: v ?? DEFAULT_MIMO_TTS.mimoVoice,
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

              <MimoVoiceManager
                voices={mimoCustomVoices}
                value={settings.providers.mimo.mimoVoice}
                disabled={isDemoMode || !account}
                onSelect={(mimoVoice) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    providers: { ...prev.providers, mimo: { ...prev.providers.mimo, mimoVoice } },
                  }))
                }
                save={async (draft, id) => {
                  await saveMimoCustomVoice(draft, id)
                  await onRefreshMimoCustomVoices()
                }}
                remove={async (id) => {
                  await removeMimoCustomVoice(id)
                  onUpdateSettings((prev) => {
                    if (prev.providers.mimo.mimoVoice !== `custom:${id}`) return prev
                    return {
                      ...prev,
                      providers: {
                        ...prev.providers,
                        mimo: { ...prev.providers.mimo, mimoVoice: DEFAULT_MIMO_TTS.mimoVoice },
                      },
                    }
                  })
                  await onRefreshMimoCustomVoices()
                }}
                preview={(text, draft, signal) =>
                  previewMimoCustomVoice(text, draft, {
                    apiKey: settings.providers.mimo.mimoApiKey,
                    signal,
                  })
                }
              />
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
            <OpenAiTtsFields
              settings={settings.providers.openai}
              onChange={(patch) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  providers: { ...prev.providers, openai: { ...prev.providers.openai, ...patch } },
                }))
              }
            />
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
    </div>
  )
}
