import {
  disable as disableAutostart,
  enable as enableAutostart,
} from '@tauri-apps/plugin-autostart'
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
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
  Activity,
  Bell,
  Cloud,
  Download,
  FileArchive,
  Play,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { generateBiliQrLogin, pollBiliQrLogin } from '../api/biliAuthApi'
import { SectionCard } from '../components/SectionCard'
import { useBiliAccountStore } from '../stores/biliAccountStore'
import { useDanmakuClientStore } from '../stores/danmakuClientStore'
import { useDesktopAuth } from '../stores/desktopAuthStore'
import { useDesktopInfo } from '../stores/infoStore'
import { useOpsStore } from '../stores/opsStore'
import { useDesktopSettings } from '../stores/settingsStore'
import { useWebFetcherStore } from '../stores/webFetcherStore'
import { checkClientAppUpdate } from '../tauri/lifecycle'
import { playNotificationSound } from '../tauri/notifications'
import { isTauriRuntime, useClientRuntime } from '../tauri/runtime'

export function ClientFetcherPage() {
  const danmaku = useDanmakuClientStore((s) => s)
  const isDemoMode = useDesktopAuth((s) => s.isDemoMode)
  const fetcher = useWebFetcherStore((s) => s)
  const todayStats = useDesktopInfo((s) => s.todayStats)
  const dailyHistory = useDesktopInfo((s) => s.dailyHistory)
  const loadDailyHistory = useDesktopInfo((s) => s.loadDailyHistory)
  const chartElRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void loadDailyHistory()
  }, [loadDailyHistory])

  useEffect(() => {
    const el = chartElRef.current
    if (!el || dailyHistory.length === 0) return
    let disposed = false
    let chart: {
      setOption: (opt: unknown) => void
      dispose: () => void
      resize: () => void
    } | null = null

    void import('echarts').then((echarts) => {
      if (disposed || !chartElRef.current) return
      chart = echarts.init(chartElRef.current)
      chart.setOption({
        tooltip: { trigger: 'axis' },
        grid: { left: 40, right: 16, top: 24, bottom: 28 },
        xAxis: {
          type: 'category',
          data: dailyHistory.map((d) => d.date.slice(5)),
        },
        yAxis: { type: 'value' },
        series: [
          {
            name: '每日采集事件数',
            type: 'bar',
            data: dailyHistory.map((d) => d.count),
            itemStyle: { borderRadius: [4, 4, 0, 0] },
          },
        ],
      })
    })

    return () => {
      disposed = true
      chart?.dispose()
    }
  }, [dailyHistory])

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="弹幕采集与 SignalR 上行监控"
        description="管理 B 站开放平台 / Cookie 直连弹幕采集通道、Zstd 压缩上行速率与 30 天事件趋势"
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => danmaku.emitDemoEvent('danmaku')}
            >
              注入模拟弹幕
            </Button>
            {isDemoMode && (
              <>
                <Button
                  variant="outline"
                  onClick={() => danmaku.emitDemoEvent('enter')}
                >
                  注入模拟入场
                </Button>
                <Button
                  variant="outline"
                  onClick={() => danmaku.emitDemoEvent('follow')}
                >
                  注入模拟关注
                </Button>
              </>
            )}
            {danmaku.phase === 'connected' ? (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  danmaku.stop()
                  void fetcher.stop()
                }}
              >
                <Square className="size-3.5 mr-1.5" />
                停止采集
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => {
                  void danmaku.start(danmaku.mode)
                  void fetcher.start(danmaku.mode)
                }}
              >
                <Play className="size-3.5 mr-1.5" />
                启动采集
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="弹幕源状态"
          value={danmaku.phase === 'connected' ? `${danmaku.mode} 已连` : danmaku.phase}
          icon={<Activity className="size-4" />}
        />
        <StatMetric
          label="SignalR 上行状态"
          value={fetcher.state}
        />
        <StatMetric
          label="本场累计上传"
          value={fetcher.successfulUploads}
        />
        <StatMetric
          label="待传队列 / 今日"
          value={`${fetcher.queueSize} / ${todayStats.count}`}
        />
      </div>

      <SectionCard title="近 30 天弹幕与互动事件统计趋势 (ECharts)">
        {dailyHistory.length === 0 ? (
          <Empty description="暂无历史采集统计，开启采集后将按天自动持久化" />
        ) : (
          <div
            ref={chartElRef}
            className="h-[260px] w-full"
          />
        )}
      </SectionCard>
    </div>
  )
}

export function ClientAccountManagePage() {
  const account = useDesktopAuth((s) => s.account)
  const bili = useBiliAccountStore((s) => s)
  const [qrData, setQrData] = useState<{ qrcodeKey: string; url: string } | null>(null)
  const [qrStatusText, setQrStatusText] = useState('')
  const [rawCookieInput, setRawCookieInput] = useState('')
  const [cookieCloudHost, setCookieCloudHost] = useState(
    bili.cookieCloud?.host ?? 'https://cookie.vtsuru.live',
  )
  const [cookieCloudUuid, setCookieCloudUuid] = useState(bili.cookieCloud?.uuid ?? '')
  const [cookieCloudPwd, setCookieCloudPwd] = useState(bili.cookieCloud?.password ?? '')

  useEffect(() => {
    if (!qrData) return
    const timer = setInterval(() => {
      void pollBiliQrLogin(qrData.qrcodeKey).then(async (res) => {
        setQrStatusText(res.message)
        if (res.code === 0 && res.cookie) {
          clearInterval(timer)
          await bili.addOrUpdateAccount(res.cookie, res.refreshToken, '扫码登录')
          setQrData(null)
          toast.success('B 站扫码登录成功并已加密保存')
        } else if (res.code === 86038) {
          clearInterval(timer)
        }
      })
    }, 2500)
    return () => clearInterval(timer)
  }, [bili, qrData])

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="B 站多账号池与凭据路由"
        description="支持分离设置「主播主发信账号」与「场控/弹幕小号」，并内置 CookieCloud 自动同步与扫码续期"
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={bili.checkingAll}
              onClick={() => void bili.checkAllAccounts()}
            >
              <RefreshCw className="size-3.5 mr-1.5" />
              全量验活
            </Button>
            <Button
              size="sm"
              onClick={() =>
                void generateBiliQrLogin()
                  .then((r) => {
                    setQrData(r)
                    setQrStatusText('请使用 B 站手机客户端扫码确认')
                  })
                  .catch((err) => toast.error(String(err)))
              }
            >
              <QrCode className="size-3.5 mr-1.5" />
              扫码添加 B 站账号
            </Button>
          </div>
        }
      />

      {account && (
        <SectionCard title="VTsuru 宿主账号">
          <div className="flex items-center justify-between text-xs">
            <span>
              当前登录：{account.name}（房间号 {account.biliRoomId || '未绑定'}）
            </span>
            <StatusBadge tone="success">已授权</StatusBadge>
          </div>
        </SectionCard>
      )}

      {qrData && (
        <SectionCard title="B 站扫码登录">
          <div className="flex items-center gap-4">
            <QrCodeCanvas
              value={qrData.url}
              size={140}
            />
            <div className="flex flex-col gap-2 text-xs">
              <div className="font-medium">{qrStatusText}</div>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => setQrData(null)}
              >
                取消扫码
              </Button>
            </div>
          </div>
        </SectionCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title={`已托管 B 站账号 (${bili.accounts.length})`}>
          {bili.accounts.length === 0 ? (
            <Empty description="暂无托管账号，请点击右上角扫码或下方手动粘贴 Cookie" />
          ) : (
            <div className="flex flex-col gap-2">
              {bili.accounts.map((acc) => {
                const isMain = bili.routing.mainAccountId === acc.id
                return (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-border p-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="size-8">
                        <AvatarImage src={acc.face} />
                        <AvatarFallback>{(acc.name || 'B').slice(0, 1)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-medium truncate">
                          <span>{acc.name || acc.alias || `UID ${acc.mid}`}</span>
                          {isMain && <Badge variant="default">主号</Badge>}
                        </div>
                        <div className="text-[11px] text-muted-foreground">UID {acc.mid}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusBadge tone={acc.isValid ? 'success' : 'danger'}>
                        {acc.isValid ? '有效' : '失效'}
                      </StatusBadge>
                      {!isMain && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => void bili.setMainAccount(acc.id)}
                        >
                          <UserCheck className="size-3 mr-1" />
                          设为主号
                        </Button>
                      )}
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => void bili.removeAccount(acc.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-border flex flex-col gap-2">
            <FormField label="手动导入 Cookie (SESSDATA + bili_jct)">
              <Textarea
                rows={2}
                value={rawCookieInput}
                placeholder="SESSDATA=...; bili_jct=..."
                onChange={(e) => setRawCookieInput(e.target.value)}
              />
            </FormField>
            <Button
              size="xs"
              className="self-end"
              disabled={!rawCookieInput.trim()}
              onClick={() =>
                void bili
                  .addOrUpdateAccount(rawCookieInput.trim())
                  .then(() => {
                    setRawCookieInput('')
                    toast.success('已验证并导入 Cookie')
                  })
                  .catch((err) => toast.error(String(err)))
              }
            >
              验证并导入 Cookie
            </Button>
          </div>
        </SectionCard>

        <div className="flex flex-col gap-4">
          <SectionCard title="账号发信路由策略">
            <div className="flex flex-col gap-3">
              <FormField label="直播间发送弹幕优先使用账号">
                <Select
                  value={bili.routing.danmakuAccountId}
                  onValueChange={(v) => void bili.setDanmakuAccount(v ?? 'main')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="main">跟随主账号</SelectItem>
                    {bili.accounts.map((acc) => (
                      <SelectItem
                        key={acc.id}
                        value={acc.id}
                      >
                        {acc.name || acc.mid}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <SettingRow title="弹幕小号失效时自动回退主号发送">
                <Switch
                  checked={bili.routing.fallbackToMain}
                  onCheckedChange={(v) => void bili.setFallbackToMain(v)}
                />
              </SettingRow>
            </div>
          </SectionCard>

          <SectionCard title="CookieCloud 远程同步">
            <div className="flex flex-col gap-3">
              <FormField label="CookieCloud 服务地址">
                <Input
                  value={cookieCloudHost}
                  onChange={(e) => setCookieCloudHost(e.target.value)}
                />
              </FormField>
              <div className="grid grid-cols-2 gap-2">
                <FormField label="UUID">
                  <Input
                    value={cookieCloudUuid}
                    onChange={(e) => setCookieCloudUuid(e.target.value)}
                  />
                </FormField>
                <FormField label="端到端加密密码">
                  <Input
                    type="password"
                    value={cookieCloudPwd}
                    onChange={(e) => setCookieCloudPwd(e.target.value)}
                  />
                </FormField>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  void bili
                    .syncFromCookieCloud({
                      host: cookieCloudHost,
                      uuid: cookieCloudUuid,
                      password: cookieCloudPwd,
                      enabled: true,
                    })
                    .then((n) => toast.success(`已从 CookieCloud 同步 ${n} 个账号`))
                    .catch((err) => toast.error(String(err)))
                }
              >
                <Cloud className="size-3.5 mr-1.5" />
                立即同步 CookieCloud
              </Button>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  )
}

export function ClientSettingsPage() {
  const settings = useDesktopSettings((s) => s.settings)
  const updateSettings = useDesktopSettings((s) => s.updateSettings)
  const updateNotification = useDesktopSettings((s) => s.updateNotification)
  const updateBackup = useDesktopSettings((s) => s.updateBackup)

  const ops = useOpsStore((s) => s)
  const version = useClientRuntime((s) => s.version)
  const restoreInputRef = useRef<HTMLInputElement>(null)

  const handleToggleAutostart = async (checked: boolean) => {
    await updateSettings({ autostart: checked })
    if (isTauriRuntime()) {
      try {
        if (checked) {
          await enableAutostart()
        } else {
          await disableAutostart()
        }
      } catch {
        // ignore outside bundled desktop app
      }
    }
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="客户端系统设置、备份与诊断"
        description={`VTsuru Desktop 宿主版本 v${version ?? 'Web'} · 支持脱敏加密备份包导入导出与全链路诊断导出`}
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => void checkClientAppUpdate(false)}
          >
            <ShieldCheck className="size-3.5 mr-1.5" />
            检查客户端更新
          </Button>
        }
      />

      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">常规与采集</TabsTrigger>
          <TabsTrigger value="notify">通知与提示音</TabsTrigger>
          <TabsTrigger value="backup">备份与诊断导出</TabsTrigger>
        </TabsList>

        <TabsContent
          value="general"
          className="mt-4"
        >
          <SectionCard title="窗口行为与默认引擎">
            <div className="flex flex-col gap-3">
              <FormField label="点击关闭按钮时">
                <Select
                  value={settings.closeWindowAction}
                  onValueChange={(v) =>
                    void updateSettings({
                      closeWindowAction: v as 'minimize-to-tray' | 'exit',
                    })
                  }
                >
                  <SelectTrigger className="w-[240px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="minimize-to-tray">最小化到系统托盘（推荐）</SelectItem>
                    <SelectItem value="exit">直接退出客户端</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <SettingRow title="开机自动启动">
                <Switch
                  checked={settings.autostart}
                  onCheckedChange={(v) => void handleToggleAutostart(v)}
                />
              </SettingRow>
              <SettingRow title="自启动后静默最小化到托盘">
                <Switch
                  checked={settings.bootAsMinimized}
                  onCheckedChange={(v) => void updateSettings({ bootAsMinimized: v })}
                />
              </SettingRow>
              <SettingRow title="启动后自动连接弹幕采集">
                <Switch
                  checked={settings.autoStartFetcher}
                  onCheckedChange={(v) => void updateSettings({ autoStartFetcher: v })}
                />
              </SettingRow>
              <SettingRow title="主窗口隐私模式（隐藏收入金额）">
                <Switch
                  checked={settings.hideIncomeAmount}
                  onCheckedChange={(v) => void updateSettings({ hideIncomeAmount: v })}
                />
              </SettingRow>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="弹幕发送最小冷却 (ms)">
                  <NumberField
                    min={1000}
                    max={10000}
                    step={200}
                    value={settings.danmakuInterval}
                    onValueChange={(v) => void updateSettings({ danmakuInterval: v ?? 1500 })}
                  />
                </FormField>
                <FormField label="私信发送最小冷却 (ms)">
                  <NumberField
                    min={1500}
                    max={20000}
                    step={500}
                    value={settings.pmInterval}
                    onValueChange={(v) => void updateSettings({ pmInterval: v ?? 2500 })}
                  />
                </FormField>
              </div>
            </div>
          </SectionCard>
        </TabsContent>

        <TabsContent
          value="notify"
          className="mt-4"
        >
          <SectionCard title="桌面系统通知与音频合成器">
            <div className="flex flex-col gap-3">
              <SettingRow title="开启桌面系统通知">
                <Switch
                  checked={settings.notification.enableNotification}
                  onCheckedChange={(v) => void updateNotification({ enableNotification: v })}
                />
              </SettingRow>
              <SettingRow title="开启提示音效">
                <Switch
                  checked={settings.notification.enableSound}
                  onCheckedChange={(v) => void updateNotification({ enableSound: v })}
                />
              </SettingRow>
              <div className="flex items-center gap-2">
                <FormField
                  label="提示音预设"
                  className="w-[200px]"
                >
                  <Select
                    value={settings.notification.soundPreset}
                    onValueChange={(v) =>
                      void updateNotification({ soundPreset: v as 'chime' | 'alert' | 'soft' })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="chime">Chime 清脆和弦</SelectItem>
                      <SelectItem value="alert">Alert 醒目双音</SelectItem>
                      <SelectItem value="soft">Soft 柔和提示</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-5"
                  onClick={() => playNotificationSound(settings.notification.soundPreset)}
                >
                  <Bell className="size-3.5 mr-1.5" />
                  试听提示音
                </Button>
              </div>
            </div>
          </SectionCard>
        </TabsContent>

        <TabsContent
          value="backup"
          className="mt-4"
        >
          <SectionCard title="本地设置 ZIP 备份与系统诊断包">
            <div className="flex flex-col gap-3">
              <SettingRow
                title="备份中包含敏感凭据"
                description="默认脱敏剔除 Cookie / Token 等字段；仅在同设备完整迁移时开启"
              >
                <Switch
                  checked={settings.backup.includeSensitiveCredentials}
                  onCheckedChange={(v) => void updateBackup({ includeSensitiveCredentials: v })}
                />
              </SettingRow>

              <Alert>
                <AlertDescription className="text-xs">
                  导出的备份包包含 `AutoAction` 规则、快捷键、OBS/VTS 预设与浮窗配置。
                </AlertDescription>
              </Alert>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() =>
                    void ops.exportBackupZip().then((blob) => {
                      const url = URL.createObjectURL(blob)
                      const a = document.createElement('a')
                      a.href = url
                      a.download = `vtsuru-desktop-backup-${Date.now()}.zip`
                      a.click()
                      URL.revokeObjectURL(url)
                      toast.success('已导出桌面配置备份 ZIP')
                    })
                  }
                >
                  <Download className="size-3.5 mr-1.5" />
                  导出配置 ZIP
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => restoreInputRef.current?.click()}
                >
                  <Upload className="size-3.5 mr-1.5" />
                  从 ZIP 恢复配置
                </Button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) {
                      void ops
                        .importBackupZip(file)
                        .then((r) => toast.success(`已成功恢复 ${r.importedKeys} 项配置`))
                        .catch((err) => toast.error(String(err)))
                    }
                    e.target.value = ''
                  }}
                />

                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    void ops.exportDiagnosticsZip().then((blob) => {
                      const url = URL.createObjectURL(blob)
                      const a = document.createElement('a')
                      a.href = url
                      a.download = `vtsuru-diagnostics-${Date.now()}.zip`
                      a.click()
                      URL.revokeObjectURL(url)
                      toast.success('已导出排障诊断包 ZIP')
                    })
                  }
                >
                  <FileArchive className="size-3.5 mr-1.5" />
                  导出诊断报告 ZIP
                </Button>
              </div>
            </div>
          </SectionCard>
        </TabsContent>
      </Tabs>
    </div>
  )
}
