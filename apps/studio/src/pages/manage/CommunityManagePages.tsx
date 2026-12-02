import { useQuery } from '@tanstack/react-query'
import { useSettingDraft } from '@vtsuru/api'
import {
  Badge,
  Button,
  ColorPicker,
  CopyButton,
  DraftSaveBar,
  FormField,
  Input,
  NumberField,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  Slider,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  Bot,
  Calculator,
  Clock,
  Code,
  Contrast,
  Link2,
  MessagesSquare,
  QrCode,
  Shuffle,
  Type,
  Users,
  Volume2,
  Wrench,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  createDefaultAccountSettings,
  getUserConfig,
  saveAccountSetting,
  setUserConfig,
  type AccountSettings,
} from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { buildObsUrl } from './_helpers'

type FanProfileSettings = AccountSettings['fanProfile']

const DEMO_FANS = [
  {
    uid: '100101',
    name: '星尘旅人',
    level: 21,
    guard: '舰长',
    points: 4820,
    lastSeen: '今天 20:10',
    tags: ['常客', '点歌达人'],
  },
  {
    uid: '100202',
    name: '白雾',
    level: 16,
    guard: '舰长',
    points: 3610,
    lastSeen: '今天 19:50',
    tags: ['二创画师'],
  },
  {
    uid: '100303',
    name: '林间雪',
    level: 11,
    guard: '无',
    points: 2290,
    lastSeen: '昨天 22:05',
    tags: ['连续签到'],
  },
]

function normalizeFanProfile(raw: FanProfileSettings | null | undefined): FanProfileSettings {
  const defaults = createDefaultAccountSettings().fanProfile
  return {
    enabled: raw?.enabled ?? defaults.enabled,
    allowViewerCard: raw?.allowViewerCard ?? defaults.allowViewerCard,
    autoExtractFacts: raw?.autoExtractFacts ?? defaults.autoExtractFacts,
  }
}

export function FanProfileManagePage() {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const [keyword, setKeyword] = useState('')

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } = useSettingDraft({
    source: account?.settings.fanProfile,
    normalize: normalizeFanProfile,
    onSave: async (normalized) => {
      await saveAccountSetting('FanProfile', normalized, isDemoMode)
      patchLocalSettings('fanProfile', normalized)
      toast.success('粉丝档案设置已保存')
      return true
    },
  })

  const filtered = DEMO_FANS.filter((f) => {
    const q = keyword.trim().toLowerCase()
    if (!q) return true
    return f.name.toLowerCase().includes(q) || f.uid.includes(q)
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="粉丝档案与名片"
        description="查阅核心粉丝互动履历，并控制观众自助查看专属粉丝名片权限。"
      />

      <SurfaceCard
        padding="lg"
        className="space-y-3"
      >
        <SettingRow
          title="启用粉丝档案记录"
          description="按观众 UID 汇总历史签到、积分与高光发言"
          variant="line"
        >
          <Switch
            checked={draft.enabled}
            onCheckedChange={(v) =>
              updateDraft((d) => {
                d.enabled = v
              })
            }
          />
        </SettingRow>
        <SettingRow
          title="允许观众查看个人粉丝名片"
          description="观众可在观众中心生成与分享名片"
          variant="line"
        >
          <Switch
            checked={draft.allowViewerCard}
            onCheckedChange={(v) =>
              updateDraft((d) => {
                d.allowViewerCard = v
              })
            }
          />
        </SettingRow>
        <SettingRow
          title="自动归档重要互动标签"
          description="根据上舰与投稿记录自动标注标签"
          variant="none"
        >
          <Switch
            checked={draft.autoExtractFacts}
            onCheckedChange={(v) =>
              updateDraft((d) => {
                d.autoExtractFacts = v
              })
            }
          />
        </SettingRow>
      </SurfaceCard>

      <SurfaceCard
        padding="md"
        className="space-y-3"
      >
        <div className="flex-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Users className="size-3.5 text-[var(--brand)]" />
            <span>已建档粉丝 ({filtered.length})</span>
          </div>
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索昵称或 UID..."
            className="w-56"
          />
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>观众</TableHead>
              <TableHead>勋章等级</TableHead>
              <TableHead>大航海</TableHead>
              <TableHead>当前积分</TableHead>
              <TableHead>标签</TableHead>
              <TableHead>最近活跃</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((fan) => (
              <TableRow key={fan.uid}>
                <TableCell className="font-medium">
                  {fan.name}{' '}
                  <span className="font-mono text-muted-foreground text-[11px]">({fan.uid})</span>
                </TableCell>
                <TableCell className="tabular-nums">Lv.{fan.level}</TableCell>
                <TableCell>
                  <Badge variant={fan.guard === '无' ? 'outline' : 'secondary'}>{fan.guard}</Badge>
                </TableCell>
                <TableCell className="tabular-nums">{fan.points}</TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    {fan.tags.map((t) => (
                      <Badge
                        key={t}
                        variant="outline"
                      >
                        {t}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{fan.lastSeen}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SurfaceCard>

      <DraftSaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        onSave={saveDraft}
        onReset={resetDraft}
      />
    </div>
  )
}

interface ForumConfig {
  enabled: boolean
  requireBiliAuth: boolean
  moderationMode: 'auto' | 'manual'
  welcomeNotice: string
}

const DEFAULT_FORUM: ForumConfig = {
  enabled: true,
  requireBiliAuth: true,
  moderationMode: 'auto',
  welcomeNotice: '欢迎在这里分享直播repo、二创与歌单建议，请保持友善交流。',
}

export function ForumManagePage() {
  const { isDemoMode } = useAccount()
  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } = useSettingDraft({
    source: DEFAULT_FORUM,
    normalize: (raw) => ({ ...DEFAULT_FORUM, ...raw }),
    onSave: async (normalized) => {
      await setUserConfig('forum-config', normalized, isDemoMode)
      toast.success('粉丝讨论区配置已保存')
      return true
    },
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="粉丝讨论区配置"
        description="管理公开主页内的粉丝发帖权限、审核策略与置顶公告。"
        badge={
          <StatusBadge tone={draft.enabled ? 'success' : 'neutral'}>
            {draft.enabled ? '讨论区已开放' : '已关闭发帖'}
          </StatusBadge>
        }
      />

      <SurfaceCard
        padding="lg"
        className="space-y-4"
      >
        <SettingRow
          title="开启粉丝讨论区"
          description="在公开主页显示讨论区标签页"
          variant="line"
        >
          <Switch
            checked={draft.enabled}
            onCheckedChange={(v) =>
              updateDraft((d) => {
                d.enabled = v
              })
            }
          />
        </SettingRow>
        <SettingRow
          title="要求 B 站观众认证后发帖"
          description="未完成弹幕快捷认证的访客仅可浏览"
          variant="line"
        >
          <Switch
            checked={draft.requireBiliAuth}
            onCheckedChange={(v) =>
              updateDraft((d) => {
                d.requireBiliAuth = v
              })
            }
          />
        </SettingRow>
        <FormField label="发帖审核模式">
          <Select
            value={draft.moderationMode}
            onValueChange={(v) => {
              if (v === 'auto' || v === 'manual')
                updateDraft((d) => {
                  d.moderationMode = v
                })
            }}
          >
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">先发后审（默认）</SelectItem>
              <SelectItem value="manual">人工审核通过后公开</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="版规与置顶公告">
          <Textarea
            rows={4}
            value={draft.welcomeNotice}
            onChange={(e) =>
              updateDraft((d) => {
                d.welcomeNotice = e.target.value
              })
            }
          />
        </FormField>
      </SurfaceCard>

      <DraftSaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        onSave={saveDraft}
        onReset={resetDraft}
      />
    </div>
  )
}

interface SpeechConfig {
  enabled: boolean
  readDanmaku: boolean
  readGift: boolean
  readSc: boolean
  rate: number
  pitch: number
  volume: number
  sampleText: string
}

const DEFAULT_SPEECH: SpeechConfig = {
  enabled: true,
  readDanmaku: true,
  readGift: true,
  readSc: true,
  rate: 1.0,
  pitch: 1.0,
  volume: 85,
  sampleText: '星尘旅人说：晚上好，欢迎来到今天的直播间。',
}

export function SpeechManagePage() {
  const { isDemoMode } = useAccount()

  const speechQuery = useQuery({
    queryKey: ['user-config', 'Speech', isDemoMode],
    queryFn: () =>
      isDemoMode
        ? Promise.resolve(DEFAULT_SPEECH)
        : getUserConfig<SpeechConfig>('Speech', DEFAULT_SPEECH),
    staleTime: 60_000,
  })

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } = useSettingDraft({
    source: speechQuery.data ?? DEFAULT_SPEECH,
    normalize: (raw) => ({ ...DEFAULT_SPEECH, ...raw }),
    onSave: async (normalized) => {
      await setUserConfig('Speech', normalized, isDemoMode)
      toast.success('语音读弹幕配置已保存')
      return true
    },
  })

  const handleTestSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      toast.error('当前浏览器不支持 Web Speech 语音合成')
      return
    }
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(draft.sampleText || DEFAULT_SPEECH.sampleText)
    utter.lang = 'zh-CN'
    utter.rate = draft.rate
    utter.pitch = draft.pitch
    utter.volume = Math.min(1, Math.max(0, draft.volume / 100))
    window.speechSynthesis.speak(utter)
    toast.info('正在通过浏览器 Web Speech 试听朗读')
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="语音读弹幕 (TTS)"
        description="配置直播间弹幕、礼物与 SC 的语音播报规则，数据保存于 UserConfig「Speech」。"
        actions={
          <Button
            variant="brand"
            onClick={handleTestSpeak}
          >
            <Volume2 className="size-3.5" />
            试听当前语音
          </Button>
        }
      />

      <SurfaceCard
        padding="lg"
        className="space-y-4"
      >
        <SettingRow
          title="启用语音读弹幕"
          variant="line"
        >
          <Switch
            checked={draft.enabled}
            onCheckedChange={(v) =>
              updateDraft((d) => {
                d.enabled = v
              })
            }
          />
        </SettingRow>
        <SettingRow
          title="朗读普通弹幕"
          variant="line"
        >
          <Switch
            checked={draft.readDanmaku}
            onCheckedChange={(v) =>
              updateDraft((d) => {
                d.readDanmaku = v
              })
            }
          />
        </SettingRow>
        <SettingRow
          title="播报礼物感谢"
          variant="line"
        >
          <Switch
            checked={draft.readGift}
            onCheckedChange={(v) =>
              updateDraft((d) => {
                d.readGift = v
              })
            }
          />
        </SettingRow>
        <SettingRow
          title="优先朗读醒目留言 (SC)"
          variant="line"
        >
          <Switch
            checked={draft.readSc}
            onCheckedChange={(v) =>
              updateDraft((d) => {
                d.readSc = v
              })
            }
          />
        </SettingRow>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <FormField
            label="语速倍率"
            extra={`${draft.rate.toFixed(1)}x`}
          >
            <Slider
              min={0.5}
              max={2.0}
              step={0.1}
              value={draft.rate}
              onValueChange={(v) => {
                const n = Array.isArray(v) ? (v[0] ?? 1) : v
                updateDraft((d) => {
                  d.rate = n
                })
              }}
            />
          </FormField>
          <FormField
            label="音调"
            extra={draft.pitch.toFixed(1)}
          >
            <Slider
              min={0.5}
              max={2.0}
              step={0.1}
              value={draft.pitch}
              onValueChange={(v) => {
                const n = Array.isArray(v) ? (v[0] ?? 1) : v
                updateDraft((d) => {
                  d.pitch = n
                })
              }}
            />
          </FormField>
          <FormField
            label="音量"
            extra={`${draft.volume}%`}
          >
            <Slider
              min={0}
              max={100}
              value={draft.volume}
              onValueChange={(v) => {
                const n = Array.isArray(v) ? (v[0] ?? 85) : v
                updateDraft((d) => {
                  d.volume = n
                })
              }}
            />
          </FormField>
        </div>

        <FormField label="试听示例文本">
          <Input
            value={draft.sampleText}
            onChange={(e) =>
              updateDraft((d) => {
                d.sampleText = e.target.value
              })
            }
          />
        </FormField>
      </SurfaceCard>

      <DraftSaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        onSave={saveDraft}
        onReset={resetDraft}
      />
    </div>
  )
}

export function QqBotManagePage() {
  const [groupId, setGroupId] = useState('918273645')
  const [pushLiveStart, setPushLiveStart] = useState(true)
  const [pushDynamic, setPushDynamic] = useState(true)
  const [allowScheduleCmd, setAllowScheduleCmd] = useState(true)

  return (
    <div className="space-y-5">
      <PageHeader
        title="QQ 群机器人"
        description="绑定粉丝群以自动播报开播通知、动态更新并响应群内指令查询。"
        badge={<StatusBadge tone="success">机器人节点在线</StatusBadge>}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="已绑定群数"
          value={1}
          icon={<Bot className="size-3.5" />}
        />
        <StatMetric
          label="今日推送次数"
          value={4}
        />
        <StatMetric
          label="群指令响应"
          value={29}
          icon={<MessagesSquare className="size-3.5" />}
        />
        <StatMetric
          label="服务状态"
          value="正常"
        />
      </div>

      <SurfaceCard
        padding="lg"
        className="space-y-4"
      >
        <FormField
          label="绑定 QQ 群号"
          description="将官方机器人拉入粉丝群后填写群号并测试推送"
        >
          <div className="flex gap-2">
            <Input
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
              className="max-w-xs font-mono"
            />
            <Button
              variant="brand"
              onClick={() => toast.success(`已向群 ${groupId} 发送测试通知`)}
            >
              发送测试通知
            </Button>
          </div>
        </FormField>
        <Separator />
        <SettingRow
          title="开播自动播报"
          description="检测到直播间开播时向绑定群发送链接卡片"
          variant="line"
        >
          <Switch
            checked={pushLiveStart}
            onCheckedChange={setPushLiveStart}
          />
        </SettingRow>
        <SettingRow
          title="B 站动态同步推送"
          description="发布新动态或新投稿后同步到群内"
          variant="line"
        >
          <Switch
            checked={pushDynamic}
            onCheckedChange={setPushDynamic}
          />
        </SettingRow>
        <SettingRow
          title="启用群内查歌单 / 查日程指令"
          description="支持群成员发送 /歌单 与 /日程 查询"
          variant="none"
        >
          <Switch
            checked={allowScheduleCmd}
            onCheckedChange={setAllowScheduleCmd}
          />
        </SettingRow>
      </SurfaceCard>
    </div>
  )
}

function srgbToLinear(c: number): number {
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return 0
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
}

function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1)
  const l2 = relativeLuminance(hex2)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

export function ToolsDashboardPage() {
  const { account } = useAccount()
  // 1. OBS URL builder
  const [obsPath, setObsPath] = useState('/obs/danmuji')
  const [obsStyle, setObsStyle] = useState('glass')
  const [obsChannel, setObsChannel] = useState('default')
  // 2. Contrast checker
  const [fgColor, setFgColor] = useState('#ffffff')
  const [bgColor, setBgColor] = useState('#1e293b')
  // 3. Timestamp converter
  const [tsInput, setTsInput] = useState(() => String(Math.floor(Date.now() / 1000)))
  // 4. QR payload
  const [qrText, setQrText] = useState('https://vtsuru.live/@demo')
  // 5. Random picker
  const [randomPool, setRandomPool] = useState('歌回\n杂谈\n水友赛\n绘画')
  const [randomResult, setRandomResult] = useState('')
  // 6. Text counter & cleaner
  const [textSample, setTextSample] = useState('VTsuru 主播工作台常用文本检查区')
  // 7. Aspect ratio calculator
  const [canvasW, setCanvasW] = useState(1920)
  const [canvasH, setCanvasH] = useState(1080)
  // 8. Bitrate estimator
  const [bitrateKbps, setBitrateKbps] = useState(6000)
  // 9. URL encoder
  const [encodeRaw, setEncodeRaw] = useState('歌单 群青')
  // 10. Base64 helper
  const [b64Raw, setB64Raw] = useState('vtsuru-studio')
  // 11. Guard revenue calculator
  const [captains, setCaptains] = useState(10)

  const builtObsUrl = buildObsUrl(obsPath, {
    token: account?.token || 'demo',
    style: obsStyle,
    channel: obsChannel,
  })
  const ratio = useMemo(() => contrastRatio(fgColor, bgColor), [fgColor, bgColor])
  const parsedDate = useMemo(() => {
    const n = Number(tsInput)
    if (!Number.isFinite(n)) return '无效时间戳'
    const ms = tsInput.length > 10 ? n : n * 1000
    return new Date(ms).toLocaleString('zh-CN', { hour12: false })
  }, [tsInput])

  const qrMatrix = useMemo(() => {
    // 确定性 9x9 视觉二维码点阵预览（纯 CSS Grid，零外链依赖）
    let hash = 2166136261
    for (let i = 0; i < qrText.length; i += 1) {
      hash ^= qrText.charCodeAt(i)
      hash = Math.imul(hash, 16777619)
    }
    return Array.from({ length: 81 }, (_, idx) => {
      const r = Math.floor(idx / 9)
      const c = idx % 9
      const inCorner = (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3)
      const filled = inCorner ? true : ((hash >> (idx % 24)) & 1) === 1
      return { cellKey: `r${r}c${c}`, filled }
    })
  }, [qrText])

  const b64Encoded = useMemo(() => {
    try {
      return btoa(unescape(encodeURIComponent(b64Raw)))
    } catch {
      return ''
    }
  }, [b64Raw])

  return (
    <div className="space-y-5">
      <PageHeader
        title="主播实用工具箱"
        description="内置 11 项高频直播辅助小工具，本地即时运算，无需跳转外部网页。"
        badge={<Badge variant="outline">11 项本地工具</Badge>}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <SurfaceCard
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Link2 className="size-3.5 text-[var(--brand)]" />
            <span>1. OBS 浏览器源地址拼接</span>
          </div>
          <Select
            value={obsPath}
            onValueChange={(v) => {
              if (v) setObsPath(v)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="/obs/danmuji">弹幕机 (/obs/danmuji)</SelectItem>
              <SelectItem value="/obs/live-request">弹幕点播 (/obs/live-request)</SelectItem>
              <SelectItem value="/obs/queue">弹幕排队 (/obs/queue)</SelectItem>
              <SelectItem value="/obs/danmaku-vote">弹幕投票 (/obs/danmaku-vote)</SelectItem>
            </SelectContent>
          </Select>
          <div className="grid grid-cols-2 gap-2">
            <Input
              value={obsStyle}
              onChange={(e) => setObsStyle(e.target.value)}
              placeholder="style"
            />
            <Input
              value={obsChannel}
              onChange={(e) => setObsChannel(e.target.value)}
              placeholder="channel"
            />
          </div>
          <div className="flex gap-1.5">
            <Input
              readOnly
              value={builtObsUrl}
              className="font-mono"
            />
            <CopyButton
              text={builtObsUrl}
              iconOnly
              toastMessage="OBS 链接已复制"
            />
          </div>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Contrast className="size-3.5 text-[var(--brand)]" />
            <span>2. WCAG 颜色对比度检测</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="前景色">
              <ColorPicker
                value={fgColor}
                onChange={setFgColor}
              />
            </FormField>
            <FormField label="背景色">
              <ColorPicker
                value={bgColor}
                onChange={setBgColor}
              />
            </FormField>
          </div>
          <div
            className="rounded-md border border-border px-3 py-2 text-xs flex-between"
            style={{ color: fgColor, backgroundColor: bgColor }}
          >
            <span>示例文字预览</span>
            <span className="font-mono font-semibold">{ratio.toFixed(2)} : 1</span>
          </div>
          <div className="text-[11px] text-muted-foreground">
            {ratio >= 4.5
              ? '符合 WCAG AA 常规正文对比度标准 (>= 4.5)'
              : '对比度偏低，建议调大明暗差异'}
          </div>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Clock className="size-3.5 text-[var(--brand)]" />
            <span>3. Unix 时间戳转换</span>
          </div>
          <div className="flex gap-2">
            <Input
              value={tsInput}
              onChange={(e) => setTsInput(e.target.value)}
              className="font-mono"
            />
            <Button
              variant="outline"
              onClick={() => setTsInput(String(Math.floor(Date.now() / 1000)))}
            >
              当前
            </Button>
          </div>
          <div className="rounded-md bg-muted/60 px-3 py-2 text-xs font-mono">{parsedDate}</div>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <QrCode className="size-3.5 text-[var(--brand)]" />
            <span>4. 链接二维码点阵预览</span>
          </div>
          <Input
            value={qrText}
            onChange={(e) => setQrText(e.target.value)}
            placeholder="输入公开页或直播间链接"
          />
          <div className="flex items-center gap-3">
            <div className="grid grid-cols-9 gap-0.5 p-1.5 rounded bg-white border border-border shrink-0">
              {qrMatrix.map((cell) => (
                <span
                  key={cell.cellKey}
                  className={`size-2 ${cell.filled ? 'bg-zinc-950' : 'bg-white'}`}
                />
              ))}
            </div>
            <div className="min-w-0 space-y-1 text-[11px] text-muted-foreground">
              <div className="truncate">{qrText}</div>
              <CopyButton
                text={qrText}
                label="复制链接"
                toastMessage="已复制目标链接"
              />
            </div>
          </div>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Shuffle className="size-3.5 text-[var(--brand)]" />
            <span>5. 直播主题随机抽取</span>
          </div>
          <Textarea
            rows={3}
            value={randomPool}
            onChange={(e) => setRandomPool(e.target.value)}
          />
          <div className="flex-between gap-2">
            <span className="text-xs font-medium truncate">结果：{randomResult || '点击抽取'}</span>
            <Button
              variant="secondary"
              onClick={() => {
                const lines = randomPool
                  .split(/\r?\n/)
                  .map((l) => l.trim())
                  .filter(Boolean)
                const pick = lines[Math.floor(Math.random() * lines.length)]
                if (pick) setRandomResult(pick)
              }}
            >
              随机抽取
            </Button>
          </div>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Type className="size-3.5 text-[var(--brand)]" />
            <span>6. 标题字数统计与去空行</span>
          </div>
          <Textarea
            rows={3}
            value={textSample}
            onChange={(e) => setTextSample(e.target.value)}
          />
          <div className="flex-between text-[11px] text-muted-foreground">
            <span>
              总字符：{textSample.length} / 去空白：{textSample.replace(/\s+/g, '').length}
            </span>
            <Button
              variant="ghost"
              onClick={() => setTextSample((s) => s.replace(/\s+/g, ' ').trim())}
            >
              压缩空白
            </Button>
          </div>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Calculator className="size-3.5 text-[var(--brand)]" />
            <span>7. 画布宽高比计算</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              value={canvasW}
              min={1}
              max={7680}
              onValueChange={(v) => {
                if (v !== null) setCanvasW(v)
              }}
            />
            <NumberField
              value={canvasH}
              min={1}
              max={4320}
              onValueChange={(v) => {
                if (v !== null) setCanvasH(v)
              }}
            />
          </div>
          <div className="text-xs text-muted-foreground">
            比例：{(canvasW / Math.max(1, canvasH)).toFixed(3)} · 像素总量：
            {((canvasW * canvasH) / 1_000_000).toFixed(2)} MP
          </div>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Wrench className="size-3.5 text-[var(--brand)]" />
            <span>8. OBS 推流码率流量估算</span>
          </div>
          <FormField label="视频码率 (Kbps)">
            <NumberField
              value={bitrateKbps}
              min={500}
              max={25000}
              step={500}
              onValueChange={(v) => {
                if (v !== null) setBitrateKbps(v)
              }}
            />
          </FormField>
          <div className="text-xs text-muted-foreground">
            约需上行带宽 {(bitrateKbps / 1000).toFixed(1)} Mbps · 每小时流量{' '}
            {((bitrateKbps * 3600) / 8 / 1024 / 1024).toFixed(2)} GB
          </div>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Code className="size-3.5 text-[var(--brand)]" />
            <span>9. URL 参数编码</span>
          </div>
          <Input
            value={encodeRaw}
            onChange={(e) => setEncodeRaw(e.target.value)}
          />
          <div className="flex gap-1.5">
            <Input
              readOnly
              value={encodeURIComponent(encodeRaw)}
              className="font-mono"
            />
            <CopyButton
              text={encodeURIComponent(encodeRaw)}
              iconOnly
              toastMessage="已复制编码结果"
            />
          </div>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Code className="size-3.5 text-[var(--brand)]" />
            <span>10. Base64 快捷编码</span>
          </div>
          <Input
            value={b64Raw}
            onChange={(e) => setB64Raw(e.target.value)}
          />
          <div className="flex gap-1.5">
            <Input
              readOnly
              value={b64Encoded}
              className="font-mono"
            />
            <CopyButton
              text={b64Encoded}
              iconOnly
              toastMessage="已复制 Base64"
            />
          </div>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Calculator className="size-3.5 text-[var(--brand)]" />
            <span>11. 大航海里程碑积分估算</span>
          </div>
          <FormField label="目标舰长人数">
            <NumberField
              value={captains}
              min={1}
              max={1000}
              onValueChange={(v) => {
                if (v !== null) setCaptains(v)
              }}
            />
          </FormField>
          <div className="text-xs text-muted-foreground">
            单月流水约 ¥{(captains * 138).toLocaleString()} · 对应默认积分{' '}
            {(captains * 1380).toLocaleString()}
          </div>
        </SurfaceCard>
      </div>
    </div>
  )
}
