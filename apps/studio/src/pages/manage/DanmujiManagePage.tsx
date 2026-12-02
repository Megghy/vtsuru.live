import { useQuery } from '@tanstack/react-query'
import { useSettingDraft } from '@vtsuru/api'
import {
  Badge,
  Button,
  CopyButton,
  DraftSaveBar,
  FormField,
  GoogleFontPicker,
  Input,
  OverlaySurface,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Slider,
  SurfaceCard,
  Switch,
  toast,
  type OverlaySurfaceStyle,
} from '@vtsuru/ui'
import { ExternalLink, MessageSquareMore } from 'lucide-react'

import { getUserConfig, setUserConfig } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { buildObsUrl } from './_helpers'

interface DanmujiConfig {
  style: OverlaySurfaceStyle
  fontSize: number
  fontFamily: string
  showGuard: boolean
  showMedal: boolean
  showEmoji: boolean
  showTime: boolean
  maxMessages: number
}

const DEFAULT_CONFIG: DanmujiConfig = {
  style: 'glass',
  fontSize: 16,
  fontFamily: '',
  showGuard: true,
  showMedal: true,
  showEmoji: true,
  showTime: false,
  maxMessages: 30,
}

const STYLE_OPTIONS: Array<{ value: OverlaySurfaceStyle; label: string }> = [
  { value: 'classic', label: '经典深色 (classic)' },
  { value: 'fresh', label: '清新浅色 (fresh)' },
  { value: 'minimal', label: '极简线条 (minimal)' },
  { value: 'glass', label: '毛玻璃 (glass)' },
  { value: 'transparent', label: '纯透明描边 (transparent)' },
]

const SAMPLE_DANMAKU = [
  {
    id: 1,
    user: '星野观众',
    guard: '舰长',
    medal: '璃音 18',
    text: '晚上好！今天的歌单好好听',
    time: '20:10',
  },
  { id: 2, user: '白雾旅人', guard: '', medal: '璃音 9', text: '点歌 群青 [微笑]', time: '20:11' },
  {
    id: 3,
    user: '提督大佬',
    guard: '提督',
    medal: '璃音 24',
    text: '这首高音稳住了，辛苦主播',
    time: '20:12',
  },
]

function normalizeConfig(raw: DanmujiConfig | null | undefined): DanmujiConfig {
  return {
    style: raw?.style ?? DEFAULT_CONFIG.style,
    fontSize: Math.min(36, Math.max(12, raw?.fontSize ?? DEFAULT_CONFIG.fontSize)),
    fontFamily: raw?.fontFamily ?? DEFAULT_CONFIG.fontFamily,
    showGuard: raw?.showGuard ?? DEFAULT_CONFIG.showGuard,
    showMedal: raw?.showMedal ?? DEFAULT_CONFIG.showMedal,
    showEmoji: raw?.showEmoji ?? DEFAULT_CONFIG.showEmoji,
    showTime: raw?.showTime ?? DEFAULT_CONFIG.showTime,
    maxMessages: Math.min(100, Math.max(5, raw?.maxMessages ?? DEFAULT_CONFIG.maxMessages)),
  }
}

export default function DanmujiManagePage() {
  const { account, isDemoMode } = useAccount()

  const configQuery = useQuery({
    queryKey: ['user-config', 'danmuji-config', isDemoMode],
    queryFn: () =>
      isDemoMode
        ? Promise.resolve(DEFAULT_CONFIG)
        : getUserConfig<DanmujiConfig>('danmuji-config', DEFAULT_CONFIG),
    staleTime: 60_000,
  })

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } = useSettingDraft({
    source: configQuery.data ?? DEFAULT_CONFIG,
    normalize: normalizeConfig,
    onSave: async (normalized) => {
      await setUserConfig('danmuji-config', normalized, isDemoMode)
      toast.success('弹幕机样式配置已保存并同步至 OBS')
      return true
    },
  })

  const obsUrl = buildObsUrl('/obs/danmuji', {
    token: account?.token || 'demo',
    style: draft.style,
    fontSize: draft.fontSize,
    font: draft.fontFamily || undefined,
    guard: draft.showGuard ? 1 : 0,
    medal: draft.showMedal ? 1 : 0,
    emoji: draft.showEmoji ? 1 : 0,
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="弹幕机配置"
        description="定制 OBS 浏览器源弹幕流的视觉风格、字体字号与徽章显隐，配置保存于 danmuji-config。"
        actions={
          <>
            <CopyButton
              text={obsUrl}
              label="复制 OBS 地址"
              toastMessage="OBS 弹幕机地址已复制"
            />
            <Button
              variant="brand"
              onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              新窗口预览
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-5">
        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          <FormField label="叠加风格">
            <Select
              value={draft.style}
              onValueChange={(v) => {
                if (v)
                  updateDraft((d) => {
                    d.style = v as OverlaySurfaceStyle
                  })
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STYLE_OPTIONS.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={opt.value}
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            label="弹幕字体"
            description="基于 Google Fonts 动态加载，留空则跟随系统默认字体"
          >
            <GoogleFontPicker
              value={draft.fontFamily}
              onChange={(family) =>
                updateDraft((d) => {
                  d.fontFamily = family
                })
              }
            />
          </FormField>

          <FormField
            label="基础字号"
            extra={`${draft.fontSize}px`}
          >
            <Slider
              min={12}
              max={32}
              value={draft.fontSize}
              onValueChange={(val) => {
                const n = Array.isArray(val) ? (val[0] ?? 16) : val
                updateDraft((d) => {
                  d.fontSize = n
                })
              }}
            />
          </FormField>

          <div className="space-y-2 pt-1">
            <SettingRow
              title="显示大航海身份徽章"
              description="区分舰长、提督与总督标识"
              variant="compact"
            >
              <Switch
                checked={draft.showGuard}
                onCheckedChange={(v) =>
                  updateDraft((d) => {
                    d.showGuard = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="显示粉丝勋章牌子"
              description="在用户名左侧展示粉丝牌名称与等级"
              variant="compact"
            >
              <Switch
                checked={draft.showMedal}
                onCheckedChange={(v) =>
                  updateDraft((d) => {
                    d.showMedal = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="显示官方与房间表情"
              description="将表情代码替换为图片渲染"
              variant="compact"
            >
              <Switch
                checked={draft.showEmoji}
                onCheckedChange={(v) =>
                  updateDraft((d) => {
                    d.showEmoji = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="显示发送时间戳"
              description="在弹幕末尾附带 HH:mm 发送时间"
              variant="compact"
            >
              <Switch
                checked={draft.showTime}
                onCheckedChange={(v) =>
                  updateDraft((d) => {
                    d.showTime = v
                  })
                }
              />
            </SettingRow>
          </div>

          <FormField
            label="OBS 浏览器源地址"
            description="直接复制到 OBS 浏览器来源 URL"
          >
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={obsUrl}
                className="font-mono"
              />
              <CopyButton
                text={obsUrl}
                toastMessage="已复制 OBS 地址"
              />
            </div>
          </FormField>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-3"
        >
          <div className="flex-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <MessageSquareMore className="size-3.5 text-[var(--brand)]" />
              <span>叠加效果实时预览</span>
            </div>
            <Badge variant="outline">{draft.style}</Badge>
          </div>

          <div className="rounded-lg border border-border bg-zinc-900 p-4 min-h-72 flex flex-col justify-end">
            <OverlaySurface
              overlayStyle={draft.style}
              padding="md"
              className="space-y-2.5"
            >
              {SAMPLE_DANMAKU.map((msg) => (
                <div
                  key={msg.id}
                  className="leading-snug break-words"
                  style={{
                    fontSize: `${draft.fontSize}px`,
                    fontFamily: draft.fontFamily || undefined,
                  }}
                >
                  {draft.showGuard && msg.guard ? (
                    <Badge
                      variant="secondary"
                      className="mr-1.5 align-middle"
                    >
                      {msg.guard}
                    </Badge>
                  ) : null}
                  {draft.showMedal && msg.medal ? (
                    <Badge
                      variant="outline"
                      className="mr-1.5 align-middle"
                    >
                      {msg.medal}
                    </Badge>
                  ) : null}
                  <span className="font-semibold mr-1.5">{msg.user}:</span>
                  <span>{draft.showEmoji ? msg.text : msg.text.replace(/\[.*?\]/g, '')}</span>
                  {draft.showTime ? (
                    <span className="ml-2 opacity-60 text-[11px]">{msg.time}</span>
                  ) : null}
                </div>
              ))}
            </OverlaySurface>
          </div>
        </SurfaceCard>
      </div>

      <DraftSaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        onSave={saveDraft}
        onReset={resetDraft}
      />
    </div>
  )
}
