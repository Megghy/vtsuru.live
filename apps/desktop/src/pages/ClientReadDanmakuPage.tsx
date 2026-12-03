import { isHostedSpeechProvider } from '@vtsuru/api'
import {
  Button,
  CosyVoiceTtsFields,
  FormField,
  Input,
  NumberField,
  OpenAiTtsFields,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import { useState } from 'react'

import { SectionCard } from '../components/SectionCard'
import { listDesktopCosyVoiceCustomVoices } from '../stores/speechPlayback'
import type { SpeechSettings } from '../stores/speechSettings'
import { speechStore, useSpeechStore } from '../stores/speechStore'
import { SpeechAudioOutputField } from './SpeechAudioOutputField'
import { SpeechBroadcastPanel } from './SpeechBroadcastPanel'
import { SpeechHostedVoiceFields } from './SpeechHostedVoiceFields'
import { SpeechMimoFields } from './SpeechMimoFields'
import { SpeechRulesPanel, SpeechFilterPanel, SpeechQueuePanel } from './speechPanels'

function SpeechEnginePanel({
  settings,
  updateSettings,
}: {
  settings: SpeechSettings
  updateSettings: (patch: Partial<SpeechSettings>) => void
}) {
  const canSpeech = useSpeechStore((s) => s.canSpeech)
  const voices = useSpeechStore((s) => s.voices)
  const speakText = useSpeechStore((s) => s.speakText)
  const [testLine, setTestLine] = useState('欢迎来到 VTsuru 桌面客户端语音测试')
  const provider = settings.provider
  return (
    <SectionCard title="引擎与声线设置">
      <div className="flex flex-col gap-3">
        <FormField label="朗读引擎">
          <Select
            value={settings.provider}
            onValueChange={(v) =>
              v !== null &&
              (v === 'browser' ||
                v === 'custom-api' ||
                v === 'cosyvoice' ||
                v === 'mimo' ||
                v === 'openai' ||
                isHostedSpeechProvider(v)) &&
              updateSettings({ provider: v })
            }
          >
            <SelectTrigger aria-label="朗读引擎">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="browser">
                系统语音库 ({canSpeech ? `${voices.length} 个可用音色` : '不可用'})
              </SelectItem>
              <SelectItem value="custom-api">外部自定义 HTTP 音频接口</SelectItem>
              <SelectItem value="azure">Azure Speech</SelectItem>
              <SelectItem value="grok-tts">Grok TTS</SelectItem>
              <SelectItem value="qwen-tts">通义千问 TTS</SelectItem>
              <SelectItem value="cosyvoice">阿里云 CosyVoice</SelectItem>
              <SelectItem value="mimo">小米 MiMo TTS</SelectItem>
              <SelectItem value="openai">OpenAI 兼容</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        {provider === 'browser' && (
          <FormField label="系统语音音色">
            <Select
              value={settings.voiceName}
              onValueChange={(v) => void updateSettings({ voiceName: v ?? '' })}
            >
              <SelectTrigger>
                <SelectValue placeholder="默认中文语音" />
              </SelectTrigger>
              <SelectContent>
                {voices.map((v) => (
                  <SelectItem
                    key={v.name}
                    value={v.name}
                  >
                    {v.name} ({v.lang})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        )}
        {provider === 'custom-api' && (
          <FormField label="HTTP API URL 模板 (含 {text})">
            <Input
              aria-label="HTTP API URL 模板"
              value={settings.customApiUrl}
              placeholder="http://127.0.0.1:9880/?text={text}"
              onChange={(e) => void updateSettings({ customApiUrl: e.target.value })}
            />
          </FormField>
        )}
        {isHostedSpeechProvider(provider) && (
          <SpeechHostedVoiceFields
            key={provider}
            provider={provider}
            settings={settings}
            updateSettings={updateSettings}
          />
        )}
        {provider === 'cosyvoice' && (
          <CosyVoiceTtsFields
            settings={settings.cosyvoice}
            listCustomVoices={listDesktopCosyVoiceCustomVoices}
            onChange={(patch) =>
              updateSettings({
                cosyvoice: { ...speechStore.getState().settings.cosyvoice, ...patch },
              })
            }
          />
        )}
        {provider === 'mimo' && (
          <SpeechMimoFields
            settings={settings.mimo}
            onChange={(patch) => updateSettings({ mimo: { ...settings.mimo, ...patch } })}
          />
        )}
        {provider === 'openai' && (
          <OpenAiTtsFields
            settings={settings.openai}
            onChange={(patch) => updateSettings({ openai: { ...settings.openai, ...patch } })}
          />
        )}

        <div className="grid grid-cols-3 gap-3">
          {provider !== 'mimo' && (
            <FormField label="语速">
              <NumberField
                min={0.5}
                max={2}
                step={0.1}
                value={settings.rate}
                onValueChange={(v) => void updateSettings({ rate: v ?? 1 })}
              />
            </FormField>
          )}
          {(provider === 'browser' ||
            provider === 'custom-api' ||
            provider === 'azure' ||
            provider === 'cosyvoice') && (
            <FormField label="音调">
              <NumberField
                min={0.5}
                max={2}
                step={0.1}
                value={settings.pitch}
                onValueChange={(v) => void updateSettings({ pitch: v ?? 1 })}
              />
            </FormField>
          )}
          <FormField label="音量">
            <NumberField
              min={0}
              max={1}
              step={0.1}
              value={settings.volume}
              onValueChange={(v) => void updateSettings({ volume: v ?? 0.9 })}
            />
          </FormField>
        </div>

        {provider !== 'browser' && (
          <SpeechAudioOutputField
            value={settings.outputDeviceId}
            onChange={(outputDeviceId) => updateSettings({ outputDeviceId })}
          />
        )}

        <div className="flex gap-2 pt-1">
          <Input
            aria-label="试听文本"
            value={testLine}
            onChange={(e) => setTestLine(e.target.value)}
          />
          <Button
            size="sm"
            onClick={() => speakText(testLine)}
          >
            试听朗读
          </Button>
        </div>
      </div>
    </SectionCard>
  )
}

export function ClientReadDanmakuPage() {
  const settings = useSpeechStore((s) => s.settings)
  const save = useSpeechStore((s) => s.updateSettings)
  function updateSettings(patch: Partial<SpeechSettings>) {
    void save(patch).catch((error: unknown) => toast.error(String(error)))
  }
  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="弹幕语音朗读 (TTS)"
        actions={
          <SettingRow
            title="自动朗读"
            variant="none"
          >
            <Switch
              aria-label="自动朗读"
              checked={settings.enabled}
              onCheckedChange={(enabled) => updateSettings({ enabled })}
            />
          </SettingRow>
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]">
        <Tabs
          defaultValue="engine"
          className="min-w-0"
        >
          <TabsList>
            <TabsTrigger value="engine">语音引擎</TabsTrigger>
            <TabsTrigger value="rules">事件模板</TabsTrigger>
            <TabsTrigger value="filters">过滤与队列规则</TabsTrigger>
            <TabsTrigger value="broadcast">定时播报</TabsTrigger>
          </TabsList>
          <TabsContent value="engine">
            <SpeechEnginePanel
              settings={settings}
              updateSettings={updateSettings}
            />
          </TabsContent>
          <TabsContent value="rules">
            <SpeechRulesPanel
              settings={settings}
              updateSettings={updateSettings}
            />
          </TabsContent>
          <TabsContent value="filters">
            <SpeechFilterPanel
              settings={settings}
              updateSettings={updateSettings}
            />
          </TabsContent>
          <TabsContent value="broadcast">
            <SpeechBroadcastPanel
              settings={settings.timedBroadcast}
              onChange={(timedBroadcast) => updateSettings({ timedBroadcast })}
            />
          </TabsContent>
        </Tabs>
        <SpeechQueuePanel />
      </div>
    </div>
  )
}
