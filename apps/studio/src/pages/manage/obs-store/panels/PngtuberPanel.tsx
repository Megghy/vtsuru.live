import { getDefaultApiClient, getDefaultRealtimeBus } from '@vtsuru/api'
import type {
  GetApiObsStorePngtuberCollabRoomInfoParams,
  PostApiObsStorePngtuberCollabCreateRoomParams,
  ResponseResultOfResponsePngtuberCollabCreateRoom,
  ResponseResultOfResponsePngtuberCollabRoomInfo,
} from '@vtsuru/api/generated'
import {
  getGetApiObsStorePngtuberAssetsUserIdAssetIdUrl,
  postApiObsStorePngtuberAssets,
} from '@vtsuru/api/generated/obs-store'
import {
  Badge,
  Button,
  ColorPicker,
  CopyButton,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Slider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Mic,
  MicOff,
  Plus,
  Radio,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Volume2,
} from 'lucide-react'
import { type ChangeEvent, useEffect, useRef, useState } from 'react'

import { buildObsSourceUrl } from '../useObsStoreSync'
import { arrVal, boolVal, numVal, recVal, strVal, type WidgetPanelProps } from './panel-utils'
import { fileToDataUrl, PngtuberAssetLibraryDialog } from './PngtuberAssetLibraryDialog'

interface PngtuberAccessory {
  id: string
  name: string
  image: string
  enabled: boolean
  x: number
  y: number
  scale: number
  zIndex: number
}

interface PngtuberExpression {
  id: string
  name: string
  idleImage: string
  speakingImage: string
  idleBlinkImage: string
  speakingBlinkImage: string
  shoutImage: string
  speakingAnimation: string
  idleAnimation: string
  hotkey: string
  hotkeyMode: string
  durationMs: number
  playback: string
  accessories: PngtuberAccessory[]
}

const IMAGE_SLOT_DEFS: Array<{
  key: keyof Pick<
    PngtuberExpression,
    'idleImage' | 'speakingImage' | 'idleBlinkImage' | 'speakingBlinkImage' | 'shoutImage'
  >
  label: string
  hint: string
}> = [
  { key: 'idleImage', label: '闭嘴待机 (必选)', hint: '未说话时展示的默认立绘' },
  { key: 'speakingImage', label: '张嘴说话', hint: '音量超过开启阈值时切换' },
  { key: 'idleBlinkImage', label: '待机眨眼', hint: '自动眨眼帧（未说话）' },
  { key: 'speakingBlinkImage', label: '说话眨眼', hint: '说话中眨眼帧' },
  { key: 'shoutImage', label: '高音喊叫', hint: '音量超过喊叫阈值时切换' },
]

const SPEAKING_ANIMS = [
  { value: 'none', label: '无动画' },
  { value: 'bounce', label: '弹跳 (Bounce)' },
  { value: 'squash', label: '挤压果冻 (Squash)' },
  { value: 'pulse', label: '脉冲放大 (Pulse)' },
  { value: 'shake', label: '剧烈晃动 (Shake)' },
  { value: 'tremble', label: '细微颤抖 (Tremble)' },
  { value: 'nod', label: '点头晃脑 (Nod)' },
  { value: 'wave', label: '摇摆漂浮 (Wave)' },
]

const IDLE_ANIMS = [
  { value: 'none', label: '静止' },
  { value: 'breathe', label: '呼吸起伏 (Breathe)' },
  { value: 'float', label: '轻柔悬浮 (Float)' },
  { value: 'sway', label: '左右轻摆 (Sway)' },
]

export function PngtuberPanel({
  state,
  userId,
  channel,
  isDemoMode,
  patchState,
  sendAction,
}: WidgetPanelProps) {
  const expressions = arrVal<PngtuberExpression>(state, 'expressions')
  const defaultExprId = strVal(state, 'defaultExpressionId', expressions[0]?.id ?? 'default')
  const awayExprId = strVal(state, 'awayExpressionId', '')
  const collabCfg = recVal(state, 'collab')

  const [tab, setTab] = useState('expressions')
  const [editingExprId, setEditingExprId] = useState<string>(expressions[0]?.id ?? 'default')
  const [libraryTarget, setLibraryTarget] = useState<{
    exprId: string
    slotKey: string
    accessoryId?: string
    currentUrl?: string
  } | null>(null)
  const [zipBusy, setZipBusy] = useState(false)
  const [micActive, setMicActive] = useState(false)
  const [micLevel, setMicLevel] = useState(0)
  const [micPending, setMicPending] = useState(false)
  const [passcode, setPasscode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [roomCode, setRoomCode] = useState('')
  const [roomLocked, setRoomLocked] = useState(false)

  const zipInputRef = useRef<HTMLInputElement | null>(null)
  const slotFileRef = useRef<HTMLInputElement | null>(null)
  const pendingUploadSlotRef = useRef<{ exprId: string; slotKey: string } | null>(null)
  const audioCleanupRef = useRef<(() => void) | null>(null)

  const activeExpr = expressions.find((e) => e.id === editingExprId) ?? expressions[0] ?? null

  useEffect(() => {
    return () => {
      audioCleanupRef.current?.()
      audioCleanupRef.current = null
    }
  }, [])

  const updateExpression = (exprId: string, patch: Partial<PngtuberExpression>) => {
    patchState({
      expressions: expressions.map((e) => (e.id === exprId ? { ...e, ...patch } : e)),
    })
  }

  const handleUploadDirect = async (file: File): Promise<string> => {
    if (isDemoMode) return fileToDataUrl(file)
    const res = await postApiObsStorePngtuberAssets({ file })
    if (res.code === 200 && res.data) {
      return getGetApiObsStorePngtuberAssetsUserIdAssetIdUrl(res.data.userId, res.data.assetId)
    }
    throw new Error(res.message || '上传失败')
  }

  const handleSlotFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    const target = pendingUploadSlotRef.current
    if (!file || !target) return
    try {
      const url = await handleUploadDirect(file)
      updateExpression(target.exprId, { [target.slotKey]: url })
      toast.success('已上传并绑定立绘槽位')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传失败')
    }
  }

  const toggleMicMonitor = async () => {
    if (micActive) {
      audioCleanupRef.current?.()
      audioCleanupRef.current = null
      setMicActive(false)
      setMicLevel(0)
      return
    }
    setMicPending(true)
    let disposed = false
    let stream: MediaStream | undefined
    audioCleanupRef.current = () => {
      disposed = true
      stream?.getTracks().forEach((track) => track.stop())
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          noiseSuppression: boolVal(state, 'noiseSuppression', false),
          echoCancellation: true,
        },
      })
      if (disposed) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      const ctx = new AudioContext()
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      const data = new Uint8Array(analyser.frequencyBinCount)

      let rafId = 0
      let lastBroadcast = 0
      let pendingPublish = Promise.resolve()
      let publishing = false
      let reportedFailure = false
      const publishAudio = (volume: number, isSpeaking: boolean) => {
        if (isDemoMode || !userId) {
          sendAction({ type: 'AUDIO_FRAME', level: volume, speaking: isSpeaking })
          return Promise.resolve()
        }
        return getDefaultRealtimeBus()
          .publish(`pngtuber:channel:${userId}:${channel}`, 'audio', {
            volume,
            isSpeaking,
            source: 'controller',
          })
          .catch((error: unknown) => {
            if (reportedFailure || disposed) return
            reportedFailure = true
            toast.error(
              `立绘音频推送失败：${error instanceof Error ? error.message : String(error)}`,
            )
          })
      }

      const tick = () => {
        if (disposed) return
        analyser.getByteTimeDomainData(data)
        let sum = 0
        for (const byte of data) {
          const norm = (byte - 128) / 128
          sum += norm * norm
        }
        const rms = Math.sqrt(sum / data.length)
        const gain = numVal(state, 'gain', 1)
        const pct = Math.min(100, Math.round(rms * 240 * gain))
        setMicLevel(pct)

        const now = Date.now()
        if (!publishing && now - lastBroadcast >= 60) {
          lastBroadcast = now
          publishing = true
          pendingPublish = publishAudio(pct, pct >= numVal(state, 'threshold', 15)).finally(() => {
            publishing = false
          })
        }
        rafId = window.requestAnimationFrame(tick)
      }
      rafId = window.requestAnimationFrame(tick)

      audioCleanupRef.current = () => {
        disposed = true
        window.cancelAnimationFrame(rafId)
        for (const track of stream?.getTracks() ?? []) track.stop()
        void ctx.close()
        void pendingPublish.then(() => publishAudio(0, false))
      }
      setMicActive(true)
      toast.success('已开启本地麦克风实时音量监听与推送')
    } catch (err) {
      if (disposed) return
      stream?.getTracks().forEach((track) => track.stop())
      audioCleanupRef.current = null
      toast.error(`无法访问麦克风：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      if (!disposed) setMicPending(false)
    }
  }

  const triggerRuntimeExpression = (expressionId: string) => {
    setEditingExprId(expressionId)
    if (isDemoMode || !userId) {
      sendAction({ type: 'SET_EXPRESSION', expressionId })
      return
    }
    void getDefaultRealtimeBus()
      .publish(`pngtuber:channel:${userId}:${channel}`, 'control', { expressionId })
      .catch((error: unknown) => {
        toast.error(`表情切换失败：${error instanceof Error ? error.message : String(error)}`)
      })
  }

  const handleExportZip = async () => {
    setZipBusy(true)
    try {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      const imagesFolder = zip.folder('images')
      const clonedExprs: PngtuberExpression[] = structuredClone(expressions)

      let imgIdx = 0
      const packUrl = async (url: string): Promise<string> => {
        if (!url) return ''
        try {
          const resp = await fetch(url)
          if (!resp.ok) return url
          const blob = await resp.blob()
          const ext = blob.type.includes('gif')
            ? 'gif'
            : blob.type.includes('webp')
              ? 'webp'
              : 'png'
          const filename = `asset_${++imgIdx}.${ext}`
          imagesFolder?.file(filename, blob)
          return `images/${filename}`
        } catch {
          return url
        }
      }

      for (const expr of clonedExprs) {
        for (const slot of IMAGE_SLOT_DEFS) {
          if (expr[slot.key]) expr[slot.key] = await packUrl(expr[slot.key])
        }
        for (const acc of expr.accessories ?? []) {
          if (acc.image) acc.image = await packUrl(acc.image)
        }
      }

      zip.file(
        'avatar-config.json',
        JSON.stringify({ ...state, expressions: clonedExprs }, null, 2),
      )

      const blob = await zip.generateAsync({ type: 'blob' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `pngtuber-${channel}.zip`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('已打包导出 PNGTuber 形象资源 (.zip)')
    } catch (err) {
      toast.error(`导出失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setZipBusy(false)
    }
  }

  const handleImportZip = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setZipBusy(true)
    try {
      const { default: JSZip } = await import('jszip')
      const zip = await JSZip.loadAsync(file)
      const configEntry = zip.file('avatar-config.json')
      if (!configEntry) {
        toast.error('压缩包内缺少 avatar-config.json')
        return
      }
      const config = JSON.parse(await configEntry.async('string')) as Record<string, unknown>
      const urlMap = new Map<string, string>()

      const resolvePackedPath = async (path: string): Promise<string> => {
        if (!path || path.startsWith('http') || path.startsWith('/') || path.startsWith('data:')) {
          return path
        }
        const cached = urlMap.get(path)
        if (cached) return cached
        const entry = zip.file(path)
        if (!entry) return path
        const blob = await entry.async('blob')
        const name = path.split('/').pop() || 'asset.png'
        const uploadedUrl = await handleUploadDirect(
          new File([blob], name, { type: blob.type || 'image/png' }),
        )
        urlMap.set(path, uploadedUrl)
        return uploadedUrl
      }

      const importedExprs = Array.isArray(config.expressions)
        ? (config.expressions as PngtuberExpression[])
        : []
      for (const expr of importedExprs) {
        for (const slot of IMAGE_SLOT_DEFS) {
          if (expr[slot.key]) expr[slot.key] = await resolvePackedPath(expr[slot.key])
        }
        for (const acc of expr.accessories ?? []) {
          if (acc.image) acc.image = await resolvePackedPath(acc.image)
        }
      }

      patchState(config)
      if (importedExprs[0]?.id) setEditingExprId(importedExprs[0].id)
      toast.success('已成功导入 PNGTuber 形象压缩包')
    } catch (err) {
      toast.error(`导入失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setZipBusy(false)
    }
  }

  const handleCreateRoom = async () => {
    if (isDemoMode) {
      const demoCode = `DEMO${Math.random().toString(36).slice(2, 6).toUpperCase()}`
      setRoomCode(demoCode)
      setRoomLocked(Boolean(passcode.trim()))
      toast.success(`演示联动房间已创建：${demoCode}`)
      return
    }
    try {
      const res =
        await getDefaultApiClient().request<ResponseResultOfResponsePngtuberCollabCreateRoom>(
          '/api/obs-store/pngtuber/collab/create-room',
          {
            method: 'POST',
            params: {
              passcode: passcode.trim() || undefined,
            } satisfies PostApiObsStorePngtuberCollabCreateRoomParams,
          },
        )
      const { data } = res
      if (res.code === 200 && data?.roomCode) {
        setRoomCode(data.roomCode)
        setRoomLocked(data.isLocked)
        toast.success(`已创建联动房间：${data.roomCode}`)
      } else {
        toast.error(res.message || '创建联动房间失败')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建联动房间失败')
    }
  }

  const handleJoinRoom = async () => {
    const code = joinCode.trim().toUpperCase()
    if (!code) return
    if (isDemoMode) {
      setRoomCode(code)
      toast.success(`已加入演示房间：${code}`)
      return
    }
    try {
      const res =
        await getDefaultApiClient().request<ResponseResultOfResponsePngtuberCollabRoomInfo>(
          '/api/obs-store/pngtuber/collab/room-info',
          { method: 'GET', params: { code } satisfies GetApiObsStorePngtuberCollabRoomInfoParams },
        )
      if (res.code === 200 && res.data) {
        const info = res.data
        setRoomCode(info.roomCode)
        setRoomLocked(info.isLocked)
        toast.success(`已验证房间 ${info.roomCode}`)
      } else {
        toast.error(res.message || '未找到该联动房间')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '查询房间失败')
    }
  }

  const singleRoomObsUrl = roomCode
    ? buildObsSourceUrl('pngtuber', userId, channel, { room: roomCode })
    : ''
  const collabObsUrl = roomCode
    ? buildObsSourceUrl('pngtuber-collab', userId, channel, { room: roomCode })
    : ''
  const debugObsUrl = buildObsSourceUrl('pngtuber', userId, channel, { debug: 1 })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/60">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={micActive ? 'destructive' : 'default'}
            disabled={micPending}
            onClick={() => void toggleMicMonitor()}
          >
            {micActive ? <MicOff className="w-4 h-4 mr-1" /> : <Mic className="w-4 h-4 mr-1" />}
            {micActive ? `停止麦克风 (${micLevel}%)` : '本地麦克风试音'}
          </Button>
          <Button
            variant="outline"
            onClick={() => sendAction({ type: 'TEST_VOICE', speaking: true, shout: false })}
          >
            <Volume2 className="w-4 h-4 mr-1" />
            测试说话
          </Button>
          <Button
            variant="outline"
            onClick={() => sendAction({ type: 'TEST_VOICE', speaking: true, shout: true })}
          >
            <Sparkles className="w-4 h-4 mr-1" />
            测试喊叫
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            onClick={() => setLibraryTarget({ exprId: '', slotKey: '' })}
          >
            <FolderOpen className="w-4 h-4 mr-1" />
            素材库
          </Button>
          <Button
            variant="outline"
            disabled={zipBusy}
            onClick={() => void handleExportZip()}
          >
            <Download className="w-4 h-4 mr-1" />
            导出 ZIP
          </Button>
          <Button
            variant="outline"
            disabled={zipBusy}
            onClick={() => zipInputRef.current?.click()}
          >
            <Upload className="w-4 h-4 mr-1" />
            导入 ZIP
          </Button>
          <input
            ref={zipInputRef}
            type="file"
            accept=".zip,application/zip"
            className="sr-only"
            onChange={(e) => void handleImportZip(e)}
          />
          <input
            ref={slotFileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => void handleSlotFileChange(e)}
          />
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={setTab}
      >
        <TabsList>
          <TabsTrigger value="expressions">表情与差分 ({expressions.length})</TabsTrigger>
          <TabsTrigger value="vad">语音门限 (VAD)</TabsTrigger>
          <TabsTrigger value="motion">动作与画布</TabsTrigger>
          <TabsTrigger value="collab">多人联动房间</TabsTrigger>
        </TabsList>

        <TabsContent
          value="expressions"
          className="space-y-4 pt-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {expressions.map((expr) => (
                <Button
                  key={expr.id}
                  variant={activeExpr?.id === expr.id ? 'default' : 'outline'}
                  onClick={() => triggerRuntimeExpression(expr.id)}
                >
                  {expr.name}
                  {defaultExprId === expr.id ? ' (默认)' : ''}
                </Button>
              ))}
            </div>
            <Button
              variant="outline"
              onClick={() => {
                const nextId = `expr-${Date.now()}`
                patchState({
                  expressions: [
                    ...expressions,
                    {
                      id: nextId,
                      name: `表情 ${expressions.length + 1}`,
                      idleImage: '',
                      speakingImage: '',
                      idleBlinkImage: '',
                      speakingBlinkImage: '',
                      shoutImage: '',
                      speakingAnimation: '',
                      idleAnimation: '',
                      hotkey: '',
                      hotkeyMode: 'toggle',
                      durationMs: 5000,
                      playback: 'continue',
                      accessories: [],
                    },
                  ],
                })
                setEditingExprId(nextId)
              }}
            >
              <Plus className="w-4 h-4 mr-1" />
              新建表情
            </Button>
          </div>

          {activeExpr ? (
            <div className="rounded-lg border border-border/70 p-3 space-y-4 bg-muted/20">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                  <FormField label="表情名称">
                    <Input
                      value={activeExpr.name}
                      onChange={(e) => updateExpression(activeExpr.id, { name: e.target.value })}
                    />
                  </FormField>
                  <FormField label="快捷按键">
                    <Input
                      value={activeExpr.hotkey}
                      placeholder="如 F1 / Alt+1"
                      onChange={(e) => updateExpression(activeExpr.id, { hotkey: e.target.value })}
                    />
                  </FormField>
                  <FormField label="触发模式">
                    <Select
                      value={activeExpr.hotkeyMode || 'toggle'}
                      onValueChange={(v) => {
                        if (v) updateExpression(activeExpr.id, { hotkeyMode: v })
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="toggle">点按切换 (Toggle)</SelectItem>
                        <SelectItem value="hold">按住临时生效 (Hold)</SelectItem>
                        <SelectItem value="timed">限时恢复 (Timed)</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant={defaultExprId === activeExpr.id ? 'default' : 'outline'}
                    onClick={() => patchState({ defaultExpressionId: activeExpr.id })}
                  >
                    设为默认
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={expressions.length <= 1}
                    onClick={() => {
                      const nextList = expressions.filter((e) => e.id !== activeExpr.id)
                      patchState({
                        expressions: nextList,
                        defaultExpressionId:
                          defaultExprId === activeExpr.id ? (nextList[0]?.id ?? '') : defaultExprId,
                      })
                      if (nextList[0]) setEditingExprId(nextList[0].id)
                    }}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {IMAGE_SLOT_DEFS.map((slot) => {
                  const val = activeExpr[slot.key] || ''
                  return (
                    <div
                      key={slot.key}
                      className="rounded-lg border border-border/70 p-2.5 bg-background/60 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium">{slot.label}</span>
                        {val ? <Badge variant="secondary">已设置</Badge> : null}
                      </div>
                      <div className="h-24 rounded-md border border-border/50 bg-muted/30 flex items-center justify-center overflow-hidden">
                        {val ? (
                          <img
                            src={val}
                            alt={slot.label}
                            className="max-w-full max-h-full object-contain"
                          />
                        ) : (
                          <span className="text-[11px] text-muted-foreground">{slot.hint}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          className="flex-1"
                          variant="outline"
                          onClick={() => {
                            pendingUploadSlotRef.current = {
                              exprId: activeExpr.id,
                              slotKey: slot.key,
                            }
                            slotFileRef.current?.click()
                          }}
                        >
                          <ImagePlus className="w-3.5 h-3.5 mr-1" />
                          上传
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() =>
                            setLibraryTarget({
                              exprId: activeExpr.id,
                              slotKey: slot.key,
                              currentUrl: val,
                            })
                          }
                        >
                          图库
                        </Button>
                        {val ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => updateExpression(activeExpr.id, { [slot.key]: '' })}
                          >
                            <Trash2 className="w-3.5 h-3.5 text-destructive" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border/60">
                <FormField
                  label="动图播放"
                  description="重播和单次播放仅支持已上传的站内素材。"
                >
                  <Select
                    value={activeExpr.playback || 'continue'}
                    onValueChange={(value) => {
                      if (value) updateExpression(activeExpr.id, { playback: value })
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="continue">继续播放</SelectItem>
                      <SelectItem value="restart">激活时重播</SelectItem>
                      <SelectItem value="once">播放一次</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="该表情专属说话动画">
                  <Select
                    value={activeExpr.speakingAnimation || '__inherit__'}
                    onValueChange={(v) =>
                      updateExpression(activeExpr.id, {
                        speakingAnimation: v === '__inherit__' || !v ? '' : v,
                      })
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__inherit__">跟随全局设置</SelectItem>
                      {SPEAKING_ANIMS.map((a) => (
                        <SelectItem
                          key={a.value}
                          value={a.value}
                        >
                          {a.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="暂离/闭麦自动切换表情">
                  <Select
                    value={awayExprId || '__none__'}
                    onValueChange={(v) =>
                      patchState({ awayExpressionId: v === '__none__' || !v ? '' : v })
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">不自动切换</SelectItem>
                      {expressions.map((e) => (
                        <SelectItem
                          key={e.id}
                          value={e.id}
                        >
                          {e.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <div className="pt-2 border-t border-border/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    叠层挂件/配饰 ({activeExpr.accessories?.length ?? 0})
                  </span>
                  <Button
                    variant="outline"
                    onClick={() =>
                      updateExpression(activeExpr.id, {
                        accessories: [
                          ...(activeExpr.accessories ?? []),
                          {
                            id: `acc-${Date.now()}`,
                            name: `配饰 ${(activeExpr.accessories?.length ?? 0) + 1}`,
                            image: '',
                            enabled: true,
                            x: 0,
                            y: 0,
                            scale: 1,
                            zIndex: 10,
                          },
                        ],
                      })
                    }
                  >
                    <Plus className="w-4 h-4 mr-1" />
                    添加配饰图层
                  </Button>
                </div>
                {(activeExpr.accessories ?? []).map((acc, idx) => (
                  <div
                    key={acc.id}
                    className="flex flex-wrap items-center gap-2 rounded-md border border-border/70 p-2 bg-background/50"
                  >
                    <Switch
                      checked={acc.enabled}
                      onCheckedChange={(v) =>
                        updateExpression(activeExpr.id, {
                          accessories: activeExpr.accessories.map((a, i) =>
                            i === idx ? { ...a, enabled: v } : a,
                          ),
                        })
                      }
                    />
                    <Input
                      className="w-28"
                      value={acc.name}
                      onChange={(e) =>
                        updateExpression(activeExpr.id, {
                          accessories: activeExpr.accessories.map((a, i) =>
                            i === idx ? { ...a, name: e.target.value } : a,
                          ),
                        })
                      }
                    />
                    <Input
                      className="flex-1 min-w-[140px]"
                      value={acc.image}
                      placeholder="配饰图片 URL"
                      onChange={(e) =>
                        updateExpression(activeExpr.id, {
                          accessories: activeExpr.accessories.map((a, i) =>
                            i === idx ? { ...a, image: e.target.value } : a,
                          ),
                        })
                      }
                    />
                    <Button
                      variant="outline"
                      onClick={() =>
                        setLibraryTarget({
                          exprId: activeExpr.id,
                          slotKey: 'accessories',
                          accessoryId: acc.id,
                          currentUrl: acc.image,
                        })
                      }
                    >
                      选图
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        updateExpression(activeExpr.id, {
                          accessories: activeExpr.accessories.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </TabsContent>

        <TabsContent
          value="vad"
          className="space-y-4 pt-3"
        >
          <FormField label="语音输入来源">
            <Select
              value={strVal(state, 'inputMode', 'microphone')}
              onValueChange={(value) => {
                if (value) patchState({ inputMode: value })
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="microphone">浏览器源麦克风</SelectItem>
                <SelectItem value="controller">网页控制台</SelectItem>
                <SelectItem value="client">桌面客户端</SelectItem>
                <SelectItem value="obs">OBS 推送</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={`张嘴开启阈值 (${numVal(state, 'threshold', 15)}%)`}>
              <div className="pt-2">
                <Slider
                  min={1}
                  max={90}
                  step={1}
                  value={[numVal(state, 'threshold', 15)]}
                  onValueChange={(vals) => {
                    const v = Array.isArray(vals) ? vals[0] : vals
                    if (typeof v === 'number') patchState({ threshold: v })
                  }}
                />
              </div>
            </FormField>
            <FormField label={`闭嘴迟滞阈值 (${numVal(state, 'closeThreshold', 10)}%)`}>
              <div className="pt-2">
                <Slider
                  min={0}
                  max={85}
                  step={1}
                  value={[numVal(state, 'closeThreshold', 10)]}
                  onValueChange={(vals) => {
                    const v = Array.isArray(vals) ? vals[0] : vals
                    if (typeof v === 'number') patchState({ closeThreshold: v })
                  }}
                />
              </div>
            </FormField>
            <FormField label={`高音喊叫阈值 (${numVal(state, 'shoutThreshold', 75)}%)`}>
              <div className="pt-2">
                <Slider
                  min={20}
                  max={100}
                  step={1}
                  value={[numVal(state, 'shoutThreshold', 75)]}
                  onValueChange={(vals) => {
                    const v = Array.isArray(vals) ? vals[0] : vals
                    if (typeof v === 'number') patchState({ shoutThreshold: v })
                  }}
                />
              </div>
            </FormField>
            <FormField label={`麦克风增益 (${numVal(state, 'gain', 1).toFixed(1)}x)`}>
              <div className="pt-2">
                <Slider
                  min={0.2}
                  max={4}
                  step={0.1}
                  value={[numVal(state, 'gain', 1)]}
                  onValueChange={(vals) => {
                    const v = Array.isArray(vals) ? vals[0] : vals
                    if (typeof v === 'number') patchState({ gain: v })
                  }}
                />
              </div>
            </FormField>
            <FormField label="响应防抖延时 (Attack ms)">
              <NumberField
                value={numVal(state, 'attackDelay', 40)}
                min={0}
                max={300}
                step={10}
                onValueChange={(v) => patchState({ attackDelay: v ?? 40 })}
              />
            </FormField>
            <FormField label="闭嘴保持延时 (Release ms)">
              <NumberField
                value={numVal(state, 'releaseDelay', 220)}
                min={0}
                max={1500}
                step={20}
                onValueChange={(v) => patchState({ releaseDelay: v ?? 220 })}
              />
            </FormField>
          </div>

          <SettingRow
            title="开启浏览器底层降噪 (Noise Suppression)"
            variant="compact"
          >
            <Switch
              checked={boolVal(state, 'noiseSuppression', false)}
              onCheckedChange={(v) => patchState({ noiseSuppression: v })}
            />
          </SettingRow>

          <div className="rounded-lg border border-border/70 p-3 flex flex-wrap items-center justify-between gap-2 bg-muted/20">
            <div className="text-xs text-muted-foreground">
              调试模式浏览器源链接（画面内显示音量槽与迟滞触发状态）
            </div>
            <div className="flex items-center gap-2">
              <CopyButton
                text={debugObsUrl}
                label="复制 Debug URL"
              />
              <Button
                variant="outline"
                onClick={() => window.open(debugObsUrl, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="w-4 h-4 mr-1" />
                打开调试视图
              </Button>
            </div>
          </div>
        </TabsContent>

        <TabsContent
          value="motion"
          className="space-y-4 pt-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="说话主动画">
              <Select
                value={strVal(state, 'speakingAnimation', 'bounce')}
                onValueChange={(v) => {
                  if (v) patchState({ speakingAnimation: v })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SPEAKING_ANIMS.map((a) => (
                    <SelectItem
                      key={a.value}
                      value={a.value}
                    >
                      {a.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="待机循环动画">
              <Select
                value={strVal(state, 'idleAnimation', 'breathe')}
                onValueChange={(v) => {
                  if (v) patchState({ idleAnimation: v })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {IDLE_ANIMS.map((a) => (
                    <SelectItem
                      key={a.value}
                      value={a.value}
                    >
                      {a.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="动作幅度">
              <Select
                value={strVal(state, 'intensity', 'normal')}
                onValueChange={(v) => {
                  if (v) patchState({ intensity: v })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="subtle">轻柔 (Subtle)</SelectItem>
                  <SelectItem value="normal">标准 (Normal)</SelectItem>
                  <SelectItem value="lively">元气强烈 (Lively)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="说话动作循环方式">
              <Select
                value={strVal(state, 'motionMode', 'loop')}
                onValueChange={(v) => {
                  if (v) patchState({ motionMode: v })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="loop">说话期间持续循环</SelectItem>
                  <SelectItem value="once">每次开口弹跳一次</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label={`整体缩放 (${numVal(state, 'scale', 1).toFixed(2)}x)`}>
              <div className="pt-2">
                <Slider
                  min={0.4}
                  max={2}
                  step={0.05}
                  value={[numVal(state, 'scale', 1)]}
                  onValueChange={(vals) => {
                    const v = Array.isArray(vals) ? vals[0] : vals
                    if (typeof v === 'number') patchState({ scale: v })
                  }}
                />
              </div>
            </FormField>
            <FormField label="说话高光外发光颜色">
              <ColorPicker
                value={strVal(state, 'glowColor', '#38bdf8')}
                onChange={(v) => patchState({ glowColor: v })}
              />
            </FormField>
            <FormField label="切图过渡 (ms)">
              <NumberField
                value={numVal(state, 'transitionMs', 0)}
                min={0}
                max={1000}
                step={10}
                onValueChange={(value) => patchState({ transitionMs: value ?? 0 })}
              />
            </FormField>
            <FormField label="画布参考宽度 (px)">
              <NumberField
                value={numVal(state, 'canvasWidth', 400)}
                min={160}
                max={1920}
                step={20}
                onValueChange={(v) => patchState({ canvasWidth: v ?? 400 })}
              />
            </FormField>
            <FormField label="画布参考高度 (px)">
              <NumberField
                value={numVal(state, 'canvasHeight', 500)}
                min={160}
                max={1920}
                step={20}
                onValueChange={(v) => patchState({ canvasHeight: v ?? 500 })}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-border/60">
            <FormField label="眨眼最短间隔 (ms)">
              <NumberField
                value={numVal(state, 'blinkMin', 3000)}
                min={500}
                max={15000}
                step={200}
                onValueChange={(v) => patchState({ blinkMin: v ?? 3000 })}
              />
            </FormField>
            <FormField label="眨眼最长间隔 (ms)">
              <NumberField
                value={numVal(state, 'blinkMax', 6000)}
                min={800}
                max={20000}
                step={200}
                onValueChange={(v) => patchState({ blinkMax: v ?? 6000 })}
              />
            </FormField>
            <FormField label="闭眼持续时间 (ms)">
              <NumberField
                value={numVal(state, 'blinkDuration', 130)}
                min={60}
                max={500}
                step={10}
                onValueChange={(v) => patchState({ blinkDuration: v ?? 130 })}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 pt-2 border-t border-border/60">
            <SettingRow
              title="启用自动眨眼"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'blinkEnabled', true)}
                onCheckedChange={(v) => patchState({ blinkEnabled: v })}
              />
            </SettingRow>
            <SettingRow
              title="水平镜像翻转立绘"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'flipH', false)}
                onCheckedChange={(v) => patchState({ flipH: v })}
              />
            </SettingRow>
            <SettingRow
              title="说话时开启边缘发光"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'showGlow', true)}
                onCheckedChange={(v) => patchState({ showGlow: v })}
              />
            </SettingRow>
            <SettingRow
              title="未说话时微弱压暗立绘"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'idleDim', false)}
                onCheckedChange={(v) => patchState({ idleDim: v })}
              />
            </SettingRow>
            <SettingRow
              title="启用立绘底部投影"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'shadow', true)}
                onCheckedChange={(v) => patchState({ shadow: v })}
              />
            </SettingRow>
            <SettingRow
              title="像素风最近邻抗锯齿关闭"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'pixelated', false)}
                onCheckedChange={(v) => patchState({ pixelated: v })}
              />
            </SettingRow>
          </div>
        </TabsContent>

        <TabsContent
          value="collab"
          className="space-y-4 pt-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg border border-border/70 p-3 space-y-3 bg-muted/20">
              <div className="flex items-center gap-2 text-xs font-medium">
                <Users className="w-4 h-4 text-primary" />
                <span>房主创建多人同台房间</span>
              </div>
              <FormField label="入房口令（可选）">
                <Input
                  value={passcode}
                  placeholder="留空则免密加入"
                  onChange={(e) => setPasscode(e.target.value)}
                />
              </FormField>
              <Button
                variant="default"
                onClick={() => void handleCreateRoom()}
              >
                <Radio className="w-4 h-4 mr-1" />
                创建联动房间
              </Button>
            </div>

            <div className="rounded-lg border border-border/70 p-3 space-y-3 bg-muted/20">
              <div className="flex items-center gap-2 text-xs font-medium">
                <Copy className="w-4 h-4 text-primary" />
                <span>嘉宾验证 / 加入联动房间</span>
              </div>
              <FormField label="输入 6 位房间号">
                <Input
                  value={joinCode}
                  placeholder="例如 ABC123"
                  onChange={(e) => setJoinCode(e.target.value)}
                />
              </FormField>
              <Button
                variant="outline"
                onClick={() => void handleJoinRoom()}
              >
                验证并绑定房间
              </Button>
            </div>
          </div>

          {roomCode ? (
            <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="default">当前房间：{roomCode}</Badge>
                  {roomLocked ? <Badge variant="secondary">已设口令</Badge> : null}
                </div>
                <span className="text-xs text-muted-foreground">
                  SignalR 频道 pngtuber:room:{roomCode}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="truncate text-muted-foreground">
                  单人推送链接：{singleRoomObsUrl}
                </span>
                <CopyButton
                  text={singleRoomObsUrl}
                  label="复制单人入房链接"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="truncate text-muted-foreground">
                  合台画布 OBS 源：{collabObsUrl}
                </span>
                <CopyButton
                  text={collabObsUrl}
                  label="复制合台画布链接"
                />
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-border/60">
            <FormField label="合台排列方向">
              <Select
                value={typeof collabCfg.layout === 'string' ? collabCfg.layout : 'row'}
                onValueChange={(v) => {
                  if (v) patchState({ collab: { ...collabCfg, layout: v } })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="row">横向并排 (Row)</SelectItem>
                  <SelectItem value="grid">多人网格 (Grid)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="人物间距 (px)">
              <NumberField
                value={typeof collabCfg.gap === 'number' ? collabCfg.gap : 32}
                min={0}
                max={160}
                onValueChange={(v) => patchState({ collab: { ...collabCfg, gap: v ?? 32 } })}
              />
            </FormField>
            <FormField label="非发言者透明度">
              <NumberField
                value={
                  typeof collabCfg.inactiveOpacity === 'number' ? collabCfg.inactiveOpacity : 0.75
                }
                min={0.2}
                max={1}
                step={0.05}
                onValueChange={(v) =>
                  patchState({ collab: { ...collabCfg, inactiveOpacity: v ?? 0.75 } })
                }
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4">
            <SettingRow
              title="说话人高亮聚焦放大"
              variant="compact"
            >
              <Switch
                checked={collabCfg.spotlight !== false}
                onCheckedChange={(v) => patchState({ collab: { ...collabCfg, spotlight: v } })}
              />
            </SettingRow>
            <SettingRow
              title="显示成员昵称铭牌"
              variant="compact"
            >
              <Switch
                checked={collabCfg.showNames !== false}
                onCheckedChange={(v) => patchState({ collab: { ...collabCfg, showNames: v } })}
              />
            </SettingRow>
            <SettingRow
              title="显示音量电平条"
              variant="compact"
            >
              <Switch
                checked={collabCfg.showVolumeBar !== false}
                onCheckedChange={(v) => patchState({ collab: { ...collabCfg, showVolumeBar: v } })}
              />
            </SettingRow>
          </div>
        </TabsContent>
      </Tabs>

      <PngtuberAssetLibraryDialog
        open={libraryTarget !== null}
        onOpenChange={(open) => {
          if (!open) setLibraryTarget(null)
        }}
        isDemoMode={isDemoMode}
        currentUrl={libraryTarget?.currentUrl}
        onSelectUrl={
          libraryTarget && libraryTarget.exprId && libraryTarget.slotKey
            ? (url) => {
                if (libraryTarget.slotKey === 'accessories' && libraryTarget.accessoryId) {
                  const targetExpr = expressions.find((e) => e.id === libraryTarget.exprId)
                  if (targetExpr) {
                    updateExpression(libraryTarget.exprId, {
                      accessories: targetExpr.accessories.map((a) =>
                        a.id === libraryTarget.accessoryId ? { ...a, image: url } : a,
                      ),
                    })
                  }
                } else {
                  updateExpression(libraryTarget.exprId, { [libraryTarget.slotKey]: url })
                }
              }
            : undefined
        }
      />
    </div>
  )
}
