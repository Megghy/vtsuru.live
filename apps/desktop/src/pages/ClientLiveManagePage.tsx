import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  NumberField,
  PageHeader,
  QrCodeCanvas,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  StatMetric,
  StatusBadge,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  Camera,
  Eye,
  EyeOff,
  Film,
  Gift,
  MessageSquareOff,
  Pin,
  Play,
  Radio,
  RefreshCw,
  Shield,
  Square,
  Trash2,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import {
  addRoomAdmin,
  addShieldKeyword,
  banLiveRoomUser,
  checkTianxuanStatus,
  createTianxuanLottery,
  deleteBiliDynamic,
  deleteShieldKeyword,
  fetchBiliLiveAreas,
  fetchMyRecentDynamics,
  fetchRoomAdmins,
  fetchShieldKeywords,
  fetchSilentUsers,
  publishBiliTextDynamic,
  removeRoomAdmin,
  setRoomSilentMode,
  startBiliLive,
  stopBiliLive,
  toggleTopBiliDynamic,
  unbanLiveRoomUser,
  updateBiliRoomInfo,
  updateBiliRoomNews,
  type BiliAreaOption,
  type BiliSilentUserItem,
} from '../api/biliLiveApi'
import { SectionCard } from '../components/SectionCard'
import { useBiliAccountStore } from '../stores/biliAccountStore'
import { useDesktopAuth } from '../stores/desktopAuthStore'
import { useDesktopInfo } from '../stores/infoStore'
import { useObsStore } from '../stores/obsStore'
import { useOpsStore } from '../stores/opsStore'

export function ClientLiveManagePage() {
  const isDemoMode = useDesktopAuth((s) => s.isDemoMode)
  const mainAccountId = useBiliAccountStore((s) => s.routing.mainAccountId)
  const mainAccount = useBiliAccountStore(
    (s) => s.accounts.find((a) => a.id === mainAccountId) ?? s.accounts[0] ?? null,
  )
  const roomInfo = useDesktopInfo((s) => s.roomInfo)
  const isLive = useDesktopInfo((s) => s.isLiveStreaming)

  const obs = useObsStore((s) => s)
  const ops = useOpsStore((s) => s)

  const [areas, setAreas] = useState<BiliAreaOption[]>([])
  const [selectedAreaDraft, setSelectedAreaId] = useState<string | null>(null)
  const [titleDraft, setTitleInput] = useState<string | null>(null)
  const selectedAreaId = selectedAreaDraft ?? String(roomInfo?.areaId ?? 371)
  const titleInput = titleDraft ?? roomInfo?.title ?? ''
  const [newsInput, setNewsInput] = useState('')
  const [rtmpResult, setRtmpResult] = useState<{ addr: string; code: string } | null>(null)
  const [faceAuthUrl, setFaceAuthUrl] = useState<string | null>(null)

  const [obsScreenshot, setObsScreenshot] = useState<string | null>(null)
  const [shotSource, setShotSource] = useState('')

  const [silentUsers, setSilentUsers] = useState<BiliSilentUserItem[]>([])
  const [admins, setAdmins] = useState<Array<{ uid: number; uname: string; ctime: string }>>([])
  const [keywords, setKeywords] = useState<string[]>([])
  const [banUid, setBanUid] = useState('')
  const [banHour, setBanHour] = useState(1)
  const [newAdminUid, setNewAdminUid] = useState('')
  const [newKeyword, setNewKeyword] = useState('')
  const [silentMinutes, setSilentMinutes] = useState(0)

  const [dynText, setDynText] = useState('')
  const [dynamics, setDynamics] = useState<
    Array<{ id: string; text: string; isTop: boolean; pubTime: string }>
  >([])

  const [txAwardName, setTxAwardName] = useState('舰长小周边')
  const [txDanmaku, setTxDanmaku] = useState('参加抽奖！')
  const [txAwardNum, setTxAwardNum] = useState(1)
  const [txTimeSec, setTxTimeSec] = useState(180)
  const [txStatusText, setTxStatusText] = useState('')

  const [clipLabel, setClipLabel] = useState('精彩操作')

  const cookie = mainAccount?.cookie ?? ''
  const accountMid = mainAccount?.mid ?? 0
  const roomId = roomInfo?.roomId ?? 0

  const loadAreas = useCallback(async () => {
    if (isDemoMode) {
      setAreas([
        { id: 371, name: '虚拟主播', parentId: 9, parentName: '虚拟主播' },
        { id: 235, name: '单机游戏', parentId: 6, parentName: '单机游戏' },
        { id: 21, name: '视频唱见', parentId: 1, parentName: '娱乐' },
      ])
      return
    }
    const list = await fetchBiliLiveAreas(cookie).catch(() => [])
    setAreas(list)
  }, [cookie, isDemoMode])

  const loadModeration = useCallback(async () => {
    if (isDemoMode || !cookie || !roomId) return
    const [su, ad, kw] = await Promise.all([
      fetchSilentUsers(cookie, roomId).catch(() => []),
      fetchRoomAdmins(cookie, roomId).catch(() => []),
      fetchShieldKeywords(cookie, roomId).catch(() => []),
    ])
    setSilentUsers(su)
    setAdmins(ad)
    setKeywords(kw)
  }, [cookie, isDemoMode, roomId])

  const loadDynamics = useCallback(async () => {
    if (isDemoMode || !cookie || !accountMid) return
    const list = await fetchMyRecentDynamics(cookie, accountMid).catch(() => [])
    setDynamics(list)
  }, [accountMid, cookie, isDemoMode])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadAreas(), 0)
    return () => window.clearTimeout(timer)
  }, [loadAreas])

  const handleStartLive = async () => {
    if (isDemoMode) {
      setRtmpResult({
        addr: 'rtmp://demo.live.bilibili.com/live-bvc/',
        code: '?streamname=demo&key=demo',
      })
      toast.success('演示模式：已获取模拟推流码')
      return
    }
    if (!cookie || !roomId) {
      toast.warning('请先登录有效 B 站主账号')
      return
    }
    try {
      const res = await startBiliLive(cookie, roomId, Number(selectedAreaId) || 371)
      if (res.needFaceAuth) {
        setFaceAuthUrl(res.faceAuthQrUrl || null)
        toast.warning('需要通过 B 站 App 扫码完成开播人脸认证')
        return
      }
      if (res.rtmpAddr && res.rtmpCode) {
        setRtmpResult({ addr: res.rtmpAddr, code: res.rtmpCode })
        if (obs.connected) {
          await obs.setStreamServiceSettings(res.rtmpAddr, res.rtmpCode)
          toast.success('已开播并自动将推流码写入本地 OBS')
        } else {
          toast.success('B 站开播成功，已生成 RTMP 推流地址')
        }
      }
    } catch (err) {
      toast.error(`开播失败: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="开播与 OBS 现场控制台"
        description="直连 B 站开播推流、OBS 场景/混音/截图、直播间场控、动态及天选时刻"
        actions={
          <StatusBadge tone={isLive ? 'success' : 'neutral'}>
            <Radio className="size-3 mr-1" />
            {roomId ? `房间 ${roomId} · ${isLive ? '直播中' : '未开播'}` : '未绑定房间'}
          </StatusBadge>
        }
      />

      <Tabs defaultValue="obs">
        <TabsList>
          <TabsTrigger value="live">B 站开播推流</TabsTrigger>
          <TabsTrigger value="obs">OBS 场景与混音 ({obs.connected ? '已连' : '离线'})</TabsTrigger>
          <TabsTrigger
            value="moderation"
            onClick={() => void loadModeration()}
          >
            场控与屏蔽词
          </TabsTrigger>
          <TabsTrigger
            value="dynamic"
            onClick={() => void loadDynamics()}
          >
            动态联动
          </TabsTrigger>
          <TabsTrigger value="tianxuan">天选时刻</TabsTrigger>
          <TabsTrigger value="clip">高能录制切片</TabsTrigger>
        </TabsList>

        <TabsContent
          value="live"
          className="mt-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="直播间信息与开关播">
              <div className="flex flex-col gap-3">
                <FormField label="直播间标题">
                  <div className="flex gap-2">
                    <Input
                      value={titleInput}
                      onChange={(e) => setTitleInput(e.target.value)}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (isDemoMode || !cookie || !roomId) return
                        void updateBiliRoomInfo(cookie, roomId, { title: titleInput }).then(() =>
                          toast.success('房间标题已更新'),
                        )
                      }}
                    >
                      保存标题
                    </Button>
                  </div>
                </FormField>

                <FormField label="直播分区">
                  <div className="flex gap-2">
                    <Select
                      value={selectedAreaId}
                      onValueChange={(v) => setSelectedAreaId(v ?? '371')}
                    >
                      <SelectTrigger className="flex-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {areas.map((a) => (
                          <SelectItem
                            key={a.id}
                            value={String(a.id)}
                          >
                            {a.parentName} / {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (isDemoMode || !cookie || !roomId) return
                        void updateBiliRoomInfo(cookie, roomId, {
                          areaId: Number(selectedAreaId),
                        }).then(() => toast.success('分区已修改'))
                      }}
                    >
                      应用分区
                    </Button>
                  </div>
                </FormField>

                <FormField label="主播公告">
                  <div className="flex gap-2">
                    <Input
                      value={newsInput}
                      placeholder="输入新的直播间公告"
                      onChange={(e) => setNewsInput(e.target.value)}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (!cookie || !roomId || !mainAccount?.mid) return
                        void updateBiliRoomNews(cookie, roomId, mainAccount.mid, newsInput).then(
                          () => toast.success('公告已保存'),
                        )
                      }}
                    >
                      更新公告
                    </Button>
                  </div>
                </FormField>

                <div className="flex items-center gap-2 pt-2">
                  <Button
                    size="sm"
                    onClick={() => void handleStartLive()}
                  >
                    <Play className="size-3.5 mr-1.5" />
                    B 站开播并获取推流码
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      if (isDemoMode) {
                        toast.info('演示模式：已下播')
                        return
                      }
                      if (!cookie || !roomId) return
                      void stopBiliLive(cookie, roomId).then(() => toast.success('已停止直播'))
                    }}
                  >
                    <Square className="size-3.5 mr-1.5" />
                    停止 B 站直播
                  </Button>
                </div>
              </div>
            </SectionCard>

            <SectionCard title="RTMP 推流凭据与 OBS 自动填入">
              {rtmpResult ? (
                <div className="flex flex-col gap-3 text-xs">
                  <FormField label="服务器 (Server)">
                    <Input
                      readOnly
                      value={rtmpResult.addr}
                    />
                  </FormField>
                  <FormField label="串流密钥 (Stream Key)">
                    <Input
                      readOnly
                      type="password"
                      value={rtmpResult.code}
                    />
                  </FormField>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!obs.connected}
                    onClick={() =>
                      void obs
                        .setStreamServiceSettings(rtmpResult.addr, rtmpResult.code)
                        .then(() => toast.success('推流密钥已推送到 OBS'))
                    }
                  >
                    同步到 OBS 推流设置
                  </Button>
                </div>
              ) : (
                <Empty description="点击左侧「B 站开播并获取推流码」后在此查看或一键同步至 OBS" />
              )}
            </SectionCard>
          </div>
        </TabsContent>

        <TabsContent
          value="obs"
          className="mt-4 flex flex-col gap-4"
        >
          <SectionCard
            title="OBS WebSocket v5 连接与推流控制"
            actions={
              <div className="flex items-center gap-2">
                <StatusBadge tone={obs.connected ? 'success' : 'neutral'}>
                  {obs.connected ? `已连接 (${obs.currentScene})` : '未连接'}
                </StatusBadge>
                {obs.connected ? (
                  <>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => void obs.refreshAll()}
                    >
                      <RefreshCw className="size-3.5 mr-1" />
                      刷新
                    </Button>
                    <Button
                      size="xs"
                      variant="destructive"
                      onClick={() => void obs.disconnect()}
                    >
                      断开
                    </Button>
                  </>
                ) : (
                  <Button
                    size="xs"
                    disabled={obs.connecting}
                    onClick={() => void obs.connect()}
                  >
                    连接 OBS
                  </Button>
                )}
              </div>
            }
          >
            <div className="flex flex-wrap items-end gap-2 mb-4">
              <FormField
                label="WebSocket 地址"
                className="w-[240px]"
              >
                <Input
                  value={obs.address}
                  onChange={(e) => void obs.setCredentials(e.target.value, obs.password)}
                />
              </FormField>
              <FormField
                label="密码"
                className="w-[180px]"
              >
                <Input
                  type="password"
                  value={obs.password}
                  onChange={(e) => void obs.setCredentials(obs.address, e.target.value)}
                />
              </FormField>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="xs"
                  variant={obs.streamActive ? 'destructive' : 'default'}
                  onClick={() => void obs.toggleStream()}
                >
                  {obs.streamActive ? '停止推流' : '开始推流'}
                </Button>
                <Button
                  size="xs"
                  variant={obs.recordActive ? 'destructive' : 'outline'}
                  onClick={() => void obs.toggleRecord()}
                >
                  {obs.recordActive ? '停止录制' : '开始录制'}
                </Button>
                <Button
                  size="xs"
                  variant={obs.virtualCamActive ? 'secondary' : 'outline'}
                  onClick={() => void obs.toggleVirtualCam()}
                >
                  {obs.virtualCamActive ? '关闭虚拟摄像头' : '虚拟摄像头'}
                </Button>
                <Button
                  size="xs"
                  variant={obs.replayBufferActive ? 'secondary' : 'outline'}
                  onClick={() => void obs.toggleReplayBuffer()}
                >
                  {obs.replayBufferActive ? '关闭回放缓存' : '开启回放缓存'}
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => void obs.saveReplayBuffer()}
                >
                  保存回放
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatMetric
                label="OBS FPS"
                value={obs.stats.fps.toFixed(1)}
              />
              <StatMetric
                label="CPU 占用"
                value={`${obs.stats.cpuUsage.toFixed(1)}%`}
              />
              <StatMetric
                label="输出码率"
                value={`${obs.stats.bitrateKbps} kbps`}
              />
              <StatMetric
                label="丢帧 / 跳帧"
                value={`${obs.stats.outputSkippedFrames} / ${obs.stats.renderSkippedFrames}`}
              />
            </div>
          </SectionCard>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard
              title="场景与源显隐"
              actions={
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => void obs.insertVtsCaptureSource('spout')}
                >
                  +Spout VTS 源
                </Button>
              }
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {obs.scenes.map((scene) => (
                    <Button
                      key={scene}
                      size="xs"
                      variant={obs.currentScene === scene ? 'default' : 'outline'}
                      onClick={() => void obs.switchScene(scene)}
                    >
                      {scene}
                    </Button>
                  ))}
                </div>

                <div className="flex flex-col gap-1.5 pt-2 border-t border-border max-h-56 overflow-y-auto">
                  {obs.sceneItems.map((item) => (
                    <div
                      key={item.sceneItemId}
                      className="flex items-center justify-between text-xs rounded border border-border px-2.5 py-1.5"
                    >
                      <span className="truncate">{item.sourceName}</span>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        onClick={() =>
                          void obs.setSourceVisible(
                            obs.currentScene,
                            item.sourceName,
                            !item.enabled,
                          )
                        }
                      >
                        {item.enabled ? (
                          <Eye className="size-3.5 text-emerald-500" />
                        ) : (
                          <EyeOff className="size-3.5 text-muted-foreground" />
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </SectionCard>

            <SectionCard title="OBS 混音器">
              {obs.audioInputs.length === 0 ? (
                <Empty description="暂无检测到音频输入轨道" />
              ) : (
                <div className="flex flex-col gap-2">
                  {obs.audioInputs.map((input) => (
                    <div
                      key={input.name}
                      className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate">{input.name}</div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          {input.volumeDb.toFixed(1)} dB
                        </div>
                      </div>
                      <Button
                        size="icon-xs"
                        variant={input.muted ? 'destructive' : 'outline'}
                        onClick={() => void obs.setInputMute(input.name, !input.muted)}
                      >
                        {input.muted ? (
                          <VolumeX className="size-3.5" />
                        ) : (
                          <Volume2 className="size-3.5" />
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>

            <SectionCard title="OBS 源截图快照">
              <div className="flex flex-col gap-3">
                <div className="flex gap-2">
                  <Input
                    value={shotSource || obs.currentScene}
                    placeholder="输入场景名或源名"
                    onChange={(e) => setShotSource(e.target.value)}
                  />
                  <Button
                    size="sm"
                    onClick={() =>
                      void obs
                        .captureScreenshot(shotSource.trim() || obs.currentScene)
                        .then((url) => setObsScreenshot(url))
                    }
                  >
                    <Camera className="size-3.5 mr-1" />
                    抓帧
                  </Button>
                </div>
                {obsScreenshot ? (
                  <img
                    src={obsScreenshot}
                    alt="OBS 源截图"
                    className="w-full rounded border border-border object-contain max-h-44"
                  />
                ) : (
                  <Empty description="点击「抓帧」实时截取当前 OBS 画面" />
                )}
              </div>
            </SectionCard>
          </div>
        </TabsContent>

        <TabsContent
          value="moderation"
          className="mt-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard title="禁言与全局宵禁">
              <div className="flex flex-col gap-3">
                <div className="flex gap-2">
                  <Input
                    value={banUid}
                    placeholder="目标 UID"
                    onChange={(e) => setBanUid(e.target.value)}
                  />
                  <NumberField
                    className="w-[90px]"
                    min={1}
                    max={720}
                    value={banHour}
                    onValueChange={(v) => setBanHour(v ?? 1)}
                  />
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      const uid = Number(banUid.trim())
                      if (!cookie || !roomId || !uid) return
                      void banLiveRoomUser(cookie, roomId, uid, banHour).then(() => {
                        toast.success(`已禁言 UID ${uid}`)
                        void loadModeration()
                      })
                    }}
                  >
                    <MessageSquareOff className="size-3.5 mr-1" />
                    禁言
                  </Button>
                </div>

                <FormField label="全局禁言时长 (分钟, 0=解除)">
                  <div className="flex gap-2">
                    <NumberField
                      min={0}
                      max={60}
                      value={silentMinutes}
                      onValueChange={(v) => setSilentMinutes(v ?? 0)}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (!cookie || !roomId) return
                        void setRoomSilentMode(
                          cookie,
                          roomId,
                          silentMinutes > 0 ? 'member' : 'off',
                          silentMinutes,
                        ).then(() => toast.success('全局禁言状态已更新'))
                      }}
                    >
                      应用
                    </Button>
                  </div>
                </FormField>

                <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
                  {silentUsers.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between rounded border border-border px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate">
                        {u.uname} ({u.uid})
                      </span>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => {
                          if (!cookie || !roomId) return
                          void unbanLiveRoomUser(cookie, roomId, u.id).then(loadModeration)
                        }}
                      >
                        解封
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </SectionCard>

            <SectionCard title="直播间房管管理">
              <div className="flex flex-col gap-3">
                <div className="flex gap-2">
                  <Input
                    value={newAdminUid}
                    placeholder="任命房管 UID"
                    onChange={(e) => setNewAdminUid(e.target.value)}
                  />
                  <Button
                    size="sm"
                    onClick={() => {
                      const uid = Number(newAdminUid.trim())
                      if (!cookie || !uid) return
                      void addRoomAdmin(cookie, uid).then(() => {
                        setNewAdminUid('')
                        void loadModeration()
                      })
                    }}
                  >
                    <Shield className="size-3.5 mr-1" />
                    任命
                  </Button>
                </div>

                <div className="flex flex-col gap-1.5">
                  {admins.map((ad) => (
                    <div
                      key={ad.uid}
                      className="flex items-center justify-between rounded border border-border px-2.5 py-1.5 text-xs"
                    >
                      <span>
                        {ad.uname} ({ad.uid})
                      </span>
                      <Button
                        size="xs"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => {
                          if (!cookie) return
                          void removeRoomAdmin(cookie, ad.uid).then(loadModeration)
                        }}
                      >
                        撤销
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </SectionCard>

            <SectionCard title="直播间屏蔽关键词">
              <div className="flex flex-col gap-3">
                <div className="flex gap-2">
                  <Input
                    value={newKeyword}
                    placeholder="添加屏蔽词"
                    onChange={(e) => setNewKeyword(e.target.value)}
                  />
                  <Button
                    size="sm"
                    onClick={() => {
                      if (!cookie || !roomId || !newKeyword.trim()) return
                      void addShieldKeyword(cookie, roomId, newKeyword.trim()).then(() => {
                        setNewKeyword('')
                        void loadModeration()
                      })
                    }}
                  >
                    添加
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {keywords.map((kw) => (
                    <Badge
                      key={kw}
                      variant="secondary"
                      className="gap-1"
                    >
                      {kw}
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        className="size-4 p-0"
                        onClick={() => {
                          if (!cookie || !roomId) return
                          void deleteShieldKeyword(cookie, roomId, kw).then(loadModeration)
                        }}
                      >
                        <Trash2 className="size-2.5" />
                      </Button>
                    </Badge>
                  ))}
                </div>
              </div>
            </SectionCard>
          </div>
        </TabsContent>

        <TabsContent
          value="dynamic"
          className="mt-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="发布直播间动态">
              <div className="flex flex-col gap-3">
                <Textarea
                  rows={4}
                  value={dynText}
                  placeholder="主播已经开播啦，欢迎大家来看~"
                  onChange={(e) => setDynText(e.target.value)}
                />
                <Button
                  size="sm"
                  disabled={!dynText.trim()}
                  onClick={() => {
                    if (isDemoMode) {
                      toast.success('演示模式：动态已发布')
                      return
                    }
                    if (!cookie) return
                    void publishBiliTextDynamic(cookie, dynText.trim()).then(() => {
                      setDynText('')
                      toast.success('动态发布成功')
                      void loadDynamics()
                    })
                  }}
                >
                  发布纯文本动态
                </Button>
              </div>
            </SectionCard>

            <SectionCard title="最近已发布动态">
              <div className="flex flex-col gap-2">
                {dynamics.length === 0 ? (
                  <Empty description="暂无动态记录" />
                ) : (
                  dynamics.map((d) => (
                    <div
                      key={d.id}
                      className="rounded border border-border px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{d.text}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="xs"
                          variant={d.isTop ? 'secondary' : 'ghost'}
                          onClick={() => {
                            if (!cookie) return
                            void toggleTopBiliDynamic(cookie, d.id, !d.isTop).then(loadDynamics)
                          }}
                        >
                          <Pin className="size-3 mr-1" />
                          {d.isTop ? '取消置顶' : '置顶'}
                        </Button>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => {
                            if (!cookie) return
                            void deleteBiliDynamic(cookie, d.id).then(loadDynamics)
                          }}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </SectionCard>
          </div>
        </TabsContent>

        <TabsContent
          value="tianxuan"
          className="mt-4"
        >
          <SectionCard title="发起天选时刻抽奖">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
              <FormField label="奖品名称">
                <Input
                  value={txAwardName}
                  onChange={(e) => setTxAwardName(e.target.value)}
                />
              </FormField>
              <FormField label="参与弹幕口令">
                <Input
                  value={txDanmaku}
                  onChange={(e) => setTxDanmaku(e.target.value)}
                />
              </FormField>
              <FormField label="中奖名额">
                <NumberField
                  min={1}
                  max={50}
                  value={txAwardNum}
                  onValueChange={(v) => setTxAwardNum(v ?? 1)}
                />
              </FormField>
              <FormField label="抽奖持续时长（秒）">
                <NumberField
                  min={60}
                  max={1800}
                  value={txTimeSec}
                  onValueChange={(v) => setTxTimeSec(v ?? 180)}
                />
              </FormField>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => {
                  if (!cookie || !roomId) return
                  void createTianxuanLottery(cookie, {
                    roomId,
                    awardName: txAwardName,
                    danmaku: txDanmaku,
                    awardNum: txAwardNum,
                    time: txTimeSec,
                    requireType: 0,
                    requireValue: 0,
                  }).then(() => toast.success('天选时刻已创建'))
                }}
              >
                <Gift className="size-3.5 mr-1.5" />
                立即开启天选
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (!cookie || !roomId) return
                  void checkTianxuanStatus(cookie, roomId).then((st) =>
                    setTxStatusText(JSON.stringify(st ?? {})),
                  )
                }}
              >
                查询当前天选状态
              </Button>
            </div>
            {txStatusText && (
              <pre className="mt-3 text-xs bg-muted/40 p-2 rounded overflow-x-auto">
                {txStatusText}
              </pre>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent
          value="clip"
          className="mt-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard
              title="直播高能切片 (FFmpeg Stream Clip)"
              actions={
                <StatusBadge tone={ops.clipBuffering ? 'success' : 'neutral'}>
                  {ops.clipBuffering ? '缓存录制中' : '未开启缓存'}
                </StatusBadge>
              }
            >
              <div className="flex flex-col gap-3">
                <SettingRow title="弹幕高频爆发自动触发高能切片">
                  <Switch
                    checked={ops.clipConfig.autoTriggerOnBurst}
                    onCheckedChange={(v) => void ops.updateClipConfig({ autoTriggerOnBurst: v })}
                  />
                </SettingRow>
                <FormField label="切片标注名称">
                  <Input
                    value={clipLabel}
                    onChange={(e) => setClipLabel(e.target.value)}
                  />
                </FormField>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={ops.clipBuffering}
                    onClick={() => void ops.startClipBuffer()}
                  >
                    <Video className="size-3.5 mr-1.5" />
                    启动缓存
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!ops.clipBuffering}
                    onClick={() => void ops.stopClipBuffer()}
                  >
                    停止缓存
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void ops
                        .saveStreamClip(clipLabel, ops.clipConfig.defaultClipSeconds)
                        .then(() => toast.success('高能切片任务已触发'))
                    }
                  >
                    <Film className="size-3.5 mr-1.5" />
                    立即切出 {ops.clipConfig.defaultClipSeconds}s 片段
                  </Button>
                </div>
              </div>
            </SectionCard>

            <SectionCard title={`已保存切片 (${ops.savedClips.length})`}>
              {ops.savedClips.length === 0 ? (
                <Empty description="暂无已导出的高能片段" />
              ) : (
                <div className="flex flex-col gap-1.5">
                  {ops.savedClips.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded border border-border px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate">
                        {c.label} ({c.durationSeconds}s)
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground truncate max-w-[180px]">
                        {c.path}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog
        open={Boolean(faceAuthUrl)}
        onOpenChange={(o) => {
          if (!o) setFaceAuthUrl(null)
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>开播人脸认证 (60024)</DialogTitle>
            <DialogDescription>
              请使用 B 站手机客户端扫描下方二维码完成开播实名核验
            </DialogDescription>
          </DialogHeader>
          {faceAuthUrl && (
            <div className="flex justify-center py-3">
              <QrCodeCanvas
                value={faceAuthUrl}
                size={180}
              />
            </div>
          )}
          <Alert>
            <AlertDescription className="text-xs">
              扫码验证完成后请关闭弹窗，重新点击「B 站开播并获取推流码」。
            </AlertDescription>
          </Alert>
        </DialogContent>
      </Dialog>
    </div>
  )
}
