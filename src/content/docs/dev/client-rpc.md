---
title: 桌面客户端本地 RPC 简介
description: 通过桌面客户端在 127.0.0.1:19304 提供的本地 birpc WebSocket 桥接，在本机页面或自定义工具中订阅弹幕流并联动 OBS、VTube Studio 与 TTS。
category: dev
order: 2
badge: 进阶
tags:
  - RPC
  - birpc
  - WebSocket
  - 本地桥接
  - 桌面客户端
  - OBS
  - VTube Studio
manageRoute: client-download
manageLabel: 下载桌面客户端
updatedAt: '2026-12-14'
---

VTsuru 桌面客户端（Tauri / EventFetcher）启动后，会在本机暴露一个本地 RPC 中继服务，用来把客户端已经连上的直播间弹幕流、OBS WebSocket、VTube Studio 与本地 TTS 能力桥接给本机网页或自定义 OBS 本地页。

## 端点、版本要求与协议

- **监听地址**：固定绑定本机回环地址 `127.0.0.1:19304`（不对外网暴露；旧版客户端使用历史端口 `127.0.0.1:29304`，官方网页端会自动按 `19304 -> 29304` 兼容回退）。
- **最低客户端版本**：桌面客户端 `0.1.9` 及以上。
- **健康探活**：`GET http://127.0.0.1:19304/health`，返回如下 JSON，可用于检测客户端是否启动及版本是否满足需求：

```json
{
  "name": "vtsuru-fetcher-client",
  "version": "0.1.16",
  "rpc": true,
  "apiLevel": 1,
  "features": []
}
```

- **WebSocket 通道**：`ws://127.0.0.1:19304/rpc`，传输层基于 `birpc` 双向 RPC，消息使用 JSON 字符串编解码（`JSON.stringify` / `JSON.parse`）。客户端提供 `ServerFunctions` 供调用，同时通过 `ClientFunctions` 向已订阅的连接单向推送实时事件。

<DocCallout type="warning" title="Origin 白名单安全限制">
  Rust 中继层在升级 WebSocket 时会强制检查请求头 <code>Origin</code>，且拒绝空 <code>Origin</code>（不合规来源直接返回 <code>403 Forbidden</code>）：
  <br />
  • 公网来源仅放行 HTTPS 下的 <code>https://vtsuru.live</code> 与 <code>https://vtsuru.suki.club</code>。
  <br />
  • 本机来源放行 <code>http</code> / <code>https</code> 下的 <code>localhost</code>、<code>127.0.0.1</code> 与 <code>tauri.localhost</code>（任意端口）。
  <br />
  因此本地 RPC 适用于本机运行的自定义页面、本地开发服务或 OBS 本地浏览器页，不支持从第三方公网域名直接跨域连接。
</DocCallout>

## 常用能力速览

### 服务端方法（外部调用客户端）

| 分组 | 方法 | 说明 |
| --- | --- | --- |
| 握手与信息 | `hello()` | 返回 `{ version, accountId, uid }`，确认客户端版本与当前登录账号 |
| 弹幕事件流 | `danmakuSubscribe(events)` / `danmakuUnsubscribe()` | 订阅或取消订阅直播事件，可选值：`danmaku`、`gift`、`sc`、`guard`、`enter`、`scDel`、`follow`、`like` |
| 直播间发送 | `danmakuSend(roomId, message)`、`messageSend(userId, message)` | 通过客户端当前凭据发送直播弹幕或 B 站私信（返回 `{ code, message }`，`0` 表示成功） |
| OBS 场景与滤镜 | `obsGetStatus()`、`obsSwitchScene(sceneName)`、`obsGetSceneItems(sceneName?)`、`obsUpsertBrowserSource(params)`、`obsGetSourceScreenshot(params)`、`obsSyncSceneLayout(params)`、`obsGetFilterCapabilities()`、`obsSyncSourceFilters(params)`、`obsStageFilterAsset(params)`、`obsSaveReplayBuffer()` | 查询 OBS 状态与画布项、切换场景、同步浏览器源与滤镜、保存回放缓存；另提供 `obsSubscribeEvents()` / `obsUnsubscribeEvents()` 订阅状态变化 |
| VTube Studio | `vtsGetStatus()`、`vtsRunSceneAction(params)`、`vtsLoadModel(modelId)`、`vtsTintModel(params)`、`vtsDropItem(params)`、`vtsInjectParameters(params)` | 查询 VTS 模型/预设/表情/热键状态，执行预设、表情、热键、染色、掉落道具与参数注入；另提供 `vtsSubscribeEvents()` / `vtsUnsubscribeEvents()` |
| 语音播报 | `ttsSpeak(text)` | 调用桌面客户端语音服务播报指定文本 |

### 服务端推送事件（客户端反向调用）

在 `birpc` 客户端侧注册以下方法即可接收单向事件推送（无需返回值）：

- `onDanmakuEvent(eventName, data)`：推送已订阅的弹幕、礼物、SC、上舰、进场、关注、点赞等事件对象（`EventModel`）。
- `onObsSceneChanged(sceneName)` / `onObsStatusChanged(status)`：订阅 OBS 事件后，推送当前场景切换与连接状态变化。
- `onVtsStatusChanged(status)`：订阅 VTS 事件后，推送连接、当前模型及预设/表情列表变化。
- `onMusicHostChanged(status)`：建连及状态变化时推送桌面端点歌机宿主状态。

## 最小接入示例（TypeScript + `birpc`）

在 `http://localhost:*` 或 `http://127.0.0.1:*` 启动的本地页面中，只需安装 `birpc` 即可直接接入：

```ts
import { createBirpc } from 'birpc'

// 1. 探测本地客户端是否运行
const healthResp = await fetch('http://127.0.0.1:19304/health')
const health = await healthResp.json()
if (!health.rpc) throw new Error('本地 RPC 未启用')

// 2. 建立 WebSocket 并挂载 birpc
const ws = new WebSocket('ws://127.0.0.1:19304/rpc')

await new Promise<void>((resolve, reject) => {
  ws.addEventListener('open', () => resolve(), { once: true })
  ws.addEventListener('error', () => reject(new Error('无法连接本地客户端')), { once: true })
})

let handleMessage = (_data: string) => {}
ws.addEventListener('message', (ev) => handleMessage(String(ev.data)))

const rpc = createBirpc<Record<string, (...args: any[]) => Promise<any>>>(
  {
    onDanmakuEvent(eventName: string, data: Record<string, unknown>) {
      console.log('[弹幕事件]', eventName, data)
    },
  },
  {
    post: (data) => ws.readyState === WebSocket.OPEN && ws.send(data),
    on: (fn) => {
      handleMessage = fn
    },
    serialize: (v) => JSON.stringify(v),
    deserialize: (v) => JSON.parse(v),
  },
)

// 3. 握手并订阅弹幕与礼物事件
const info = await rpc.hello()
console.log('已连接客户端:', info)
await rpc.danmakuSubscribe(['danmaku', 'gift', 'sc', 'guard'])
```

<DocCallout type="info" title="关于内部能力原语">
  RPC 契约中还包含 <code>getCapabilities</code>、<code>httpRequest</code>、<code>createStreamProxy</code>、<code>fs*</code> 与 <code>invokeInternal</code> 等面向站内内置功能的底层原语，这些接口随客户端迭代调整，不作为面向外部开发者的稳定契约承诺。
</DocCallout>

<DocActionBar
  title="尚未安装桌面客户端？"
  description="下载安装 VTsuru 桌面客户端并启动后，本地 RPC 服务会自动在 127.0.0.1:19304 就绪。"
  route-name="client-download"
  button-text="前往下载客户端"
/>
