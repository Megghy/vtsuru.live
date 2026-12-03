export type PreflightTarget =
  | 'accounts'
  | 'binding'
  | 'live'
  | 'fetcher'
  | 'obs'
  | 'vts'
  | 'transcription'

type PreflightTone = 'success' | 'warning' | 'danger' | 'info'

export interface LivePreflightCheck {
  id: string
  label: string
  tone: PreflightTone
  detail: string
  target?: PreflightTarget
}

interface ObsPreflightState {
  enabled: boolean
  connected: boolean
  streamReady?: boolean
  startScene: string | null
  scenes?: string[]
}

function obsChecks({
  enabled,
  connected,
  streamReady,
  startScene,
  scenes,
}: ObsPreflightState): LivePreflightCheck[] {
  if (!enabled)
    return [
      { id: 'obs', label: 'OBS 联动', tone: 'info', detail: '未启用 OBS 联动', target: 'obs' },
    ]
  if (!connected)
    return [
      {
        id: 'obs',
        label: 'OBS 连接',
        tone: 'warning',
        detail: 'OBS 未连接，推流和场景联动暂不可用',
        target: 'obs',
      },
    ]

  let streamTone: PreflightTone = 'info'
  let streamDetail = '待检查 OBS 推流设置'
  if (streamReady !== undefined) {
    streamTone = streamReady ? 'success' : 'warning'
    streamDetail = streamReady ? 'OBS 已填写服务器和推流码' : '请在 OBS 中填写服务器与推流码'
  }
  const checks: LivePreflightCheck[] = [
    { id: 'obs', label: 'OBS 连接', tone: 'success', detail: 'WebSocket 已连接' },
    {
      id: 'obs-stream',
      label: 'OBS 推流设置',
      target: 'obs',
      tone: streamTone,
      detail: streamDetail,
    },
  ]
  if (startScene === null) return checks
  let tone: PreflightTone = 'info'
  let detail = '待检查 OBS 场景列表'
  if (!startScene) {
    tone = 'warning'
    detail = '已启用自动切换，请选择开播场景'
  } else if (scenes) {
    const exists = scenes.includes(startScene)
    tone = exists ? 'success' : 'warning'
    detail = exists ? `开播时切换到「${startScene}」` : `OBS 中找不到「${startScene}」`
  }
  return [...checks, { id: 'obs-scene', label: '开播场景', tone, detail, target: 'obs' }]
}

interface LivePreflightState {
  login: boolean | null
  roomId: number
  areaId: number
  title: string
  hasStreamKey: boolean
  fetcherEnabled: boolean
  fetcherConnected: boolean
  danmakuConnected: boolean
  obs: ObsPreflightState
  vtsConfigured: boolean
  vtsConnected: boolean
  vtsFaceFound: boolean
  vtsModelName: string | null
  transcriptionRunning: boolean
  ffmpegAvailable?: boolean
}

function requiredChecks({
  login,
  roomId,
  areaId,
  title,
  hasStreamKey,
}: LivePreflightState): LivePreflightCheck[] {
  let loginTone: PreflightTone = 'info'
  let loginDetail = '正在读取账号状态'
  if (login !== null) {
    loginTone = login ? 'success' : 'danger'
    loginDetail = login ? '登录验证通过' : '请检查账号 Cookie 或重新扫码登录'
  }
  return [
    {
      id: 'login',
      label: 'B 站登录',
      tone: loginTone,
      detail: loginDetail,
      target: 'accounts',
    },
    {
      id: 'room',
      label: '直播间',
      tone: roomId > 0 ? 'success' : 'danger',
      detail: roomId > 0 ? `直播间 ${roomId}` : '尚未绑定直播间，请前往网页面板绑定',
      target: 'binding',
    },
    {
      id: 'area',
      label: '直播分区',
      tone: areaId > 0 ? 'success' : 'danger',
      detail: areaId > 0 ? '已选择直播分区' : '请选择本次直播分区',
      target: 'live',
    },
    {
      id: 'title',
      label: '直播标题',
      tone: title.trim() ? 'success' : 'warning',
      detail: title.trim() ? '直播标题已填写' : '请填写直播标题',
      target: 'live',
    },
    {
      id: 'key',
      label: '推流信息',
      tone: 'info',
      detail: hasStreamKey ? '已取得本次开播返回的推流信息' : '开播后将取得推流地址和推流码',
      target: 'live',
    },
  ]
}

function fetcherChecks({
  fetcherEnabled,
  fetcherConnected,
  danmakuConnected,
}: LivePreflightState): LivePreflightCheck[] {
  if (!fetcherEnabled)
    return [
      {
        id: 'fetcher',
        label: '事件采集',
        tone: 'info',
        detail: '未启用事件采集',
        target: 'fetcher',
      },
    ]
  return [
    {
      id: 'fetcher',
      label: '采集服务',
      tone: fetcherConnected ? 'success' : 'warning',
      detail: fetcherConnected ? '采集服务已连接' : '采集服务未连接，事件无法上传',
      target: 'fetcher',
    },
    {
      id: 'danmaku',
      label: '弹幕连接',
      tone: danmakuConnected ? 'success' : 'warning',
      detail: danmakuConnected ? '弹幕源已连接' : '弹幕源未连接，弹幕互动暂不可用',
      target: 'fetcher',
    },
  ]
}

function toolkitChecks(state: LivePreflightState): LivePreflightCheck[] {
  const checks: LivePreflightCheck[] = []
  if (state.vtsConfigured || state.vtsConnected) {
    const model = state.vtsModelName ?? '模型就绪'
    let detail = 'VTube Studio 未连接'
    if (state.vtsConnected)
      detail = state.vtsFaceFound ? `已连接 · ${model}` : `已连接 · ${model} · 未识别到面部`
    checks.push({
      id: 'vts',
      label: 'VTube Studio',
      tone: state.vtsConnected && state.vtsFaceFound ? 'success' : 'warning',
      detail,
      target: 'vts',
    })
  }
  if (state.transcriptionRunning || state.ffmpegAvailable === false) {
    checks.push({
      id: 'transcription',
      label: '语音转写 / FFmpeg',
      tone: state.transcriptionRunning ? 'success' : 'warning',
      detail: state.transcriptionRunning ? '语音转写正在运行' : 'FFmpeg 不可用，请检查转写设置',
      target: 'transcription',
    })
  }
  return checks
}

export function buildLivePreflightChecks(state: LivePreflightState) {
  return [
    ...requiredChecks(state),
    ...fetcherChecks(state),
    ...obsChecks(state.obs),
    ...toolkitChecks(state),
  ]
}
