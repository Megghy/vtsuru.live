---
title: 开放 API、API Key 与实时推送
description: 说明 VTsuru 开放 HTTP 接口（/api/open/v1/*）、个人 API Key 管控、原生 WebSocket 实时事件流、Webhook 推送验签、统一事件格式及公开只读接口。
category: dev
order: 1
badge: 开发者
tags:
  - API
  - OpenAPI
  - Swagger
  - API Key
  - WebSocket
  - Webhook
  - 实时推送
manageRoute: manage-apiKeys
manageLabel: 管理 API 与实时推送
updatedAt: '2026-12-31'
---

外部脚本、Bot、OBS 联动工具或 AI Agent 可通过个人开放接口读写直播间业务数据，或通过原生 WebSocket 与 Webhook 实时接收弹幕、礼物、醒目留言、大航海与开下播事件。

<DocActionBar
  title="开放 API 接口文档（OpenAPI v1）"
  description="独立开放接口定义位于 /swagger/open-v1/swagger.json（完整站内定义位于 /swagger/v1/swagger.json），可在 Swagger UI 中切换查看并直接导入 SDK 生成器或自动化工具。"
  href="https://api.vtsuru.suki.club/swagger"
  button-text="打开 Swagger 文档"
/>

## 服务地址与响应约定

- **主 API 地址**：`https://api.vtsuru.suki.club`（备用节点：`https://failover-api.vtsuru.suki.club`），开放接口统一挂载于 `/api/open/v1/*`。
- **OpenAPI 定义**：
  - 开放接口专用：`https://api.vtsuru.suki.club/swagger/open-v1/swagger.json`
  - 全站接口汇总：`https://api.vtsuru.suki.club/swagger/v1/swagger.json`
  - 请勿访问 `vtsuru.live/swagger`，前端域名未知路径会回退至页面路由。
- **统一响应信封与 HTTP 状态码**：开放接口统一返回 JSON 对象 `{ "code": 200, "message": "成功", "data": ... }`，同时将错误码同步为真实 HTTP 状态码（`400` 参数或业务校验失败、`401` 凭据缺失或失效、`403` 权限不足 / IP 不在白名单 / 密钥已暂停 / 策略受限、`404` 目标不存在、`409` 版本或状态冲突、`429` 超出频率限制）。仅 `POST /api/open/v1/tts/synthesize` 成功时直接返回音频二进制流（失败时仍返回标准错误信封与对应 HTTP 状态码）。
- **频率限制响应头**：所有使用 API Key 调用的开放接口均附带 `X-RateLimit-Limit`、`X-RateLimit-Remaining` 与 `X-RateLimit-Reset`（Unix 秒）；触发 `429` 时额外返回 `Retry-After`（剩余等待秒数）。
- **跨域支持（CORS）**：`/api/open/v1/*` 允许任意来源通过请求头凭 API Key 发起跨域调用，并暴露上述限流响应头，适用于自定义网页工具与 OBS 浏览器源。
- **时间与分页约定**：HTTP 业务接口的时间戳通常为 Unix 秒；弹幕事件查询（`/events`）与实时流（WebSocket / Webhook）使用 Unix 毫秒。分页接口返回 `pn`、`ps`、`total`、`more` 或游标 `nextCursor` 字段。

## 认证方式与 API Key 管控

| 认证方式 | 适用范围 | 携带方式 |
| --- | --- | --- |
| 个人 API Key（`vts_...`） | `/api/open/v1/*` 开放接口与 `/api/open/v1/events/ws` | 请求头 `Authorization: Bearer vts_...`、`X-API-Key: vts_...` 或 `X-Access-Token: vts_...` |
| 用户会话 Token | 需登录的后台接口与事件上报 | 请求头 `Authorization: Bearer <token>` 或查询串 `token=<token>` |
| 匿名访问 | 公开展示页数据与已开放的公开统计 | 无需鉴权 |

<DocCallout type="warning" title="API Key 安全与管控能力">
  个人 API Key 仅在创建或轮换时展示一次完整明文，单账号最多保留 20 个未吊销密钥：
  <ul>
    <li><strong>细粒度权限</strong>：按 <code>read:*</code> / <code>stream:*</code> / <code>write:*</code> / <code>delete:*</code> 隔离授权，无法访问普通后台管理接口。</li>
    <li><strong>IP / CIDR 白名单</strong>：支持最多 50 条 IPv4/IPv6 单地址或网段规则，未命中返回 <code>403</code>。</li>
    <li><strong>独立频率上限</strong>：按密钥配置 <code>1–6000</code> 次/分钟（默认 <code>60</code>），超限返回 <code>429</code>。</li>
    <li><strong>积分写策略</strong>：支持单独禁止扣减观众积分，或限制单次调整上限（批量调分按整批变动绝对值之和校验）。</li>
    <li><strong>运维与审计</strong>：支持暂停/恢复、在线编辑配置、密钥轮换（立即断开该密钥的在线 WebSocket 连接），并保留近 30 天调用记录。</li>
  </ul>
</DocCallout>

### 密钥自检（`GET /api/open/v1/me`）

任意有效、启用且未超限的 API Key 均可调用 `GET /api/open/v1/me`（无需特定业务权限），用于启动时核对当前密钥拥有的权限范围、过期时间、频率上限、积分写策略及所属主播信息：

```bash
curl -H "X-API-Key: vts_your_api_key" \
  "https://api.vtsuru.suki.club/api/open/v1/me"
```

## 个人开放接口（`/api/open/v1/*`）

以下接口操作对象自动限定为 API Key 所属账号，完整请求与响应字段以 OpenAPI v1 文档为准。

### 账号、统计与签到

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需权限 | 用途 |
| --- | --- | --- | --- |
| `/me` | `GET` | 任意有效 Key | 获取当前 API Key 权限、策略与所属主播自检信息 |
| `/profile` | `GET` | `read:profile` | 读取本人资料 |
| `/stats/overview` / `/stats/guards` / `/stats/rankings` | `GET` | `read:stats` | 读取本人直播概览、在舰列表与弹幕/粉丝牌/点歌榜（不受公开页隐私开关限制） |
| `/stats/channel-profile` / `/stats/guards/all` / `/stats/guards/summary` | `GET` | `read:stats` | 读取频道综合资料、全量大航海名单与舰长统计汇总 |
| `/stats/history` | `GET` | `read:stats` | 读取粉丝、大航海与开播综合历史趋势 |
| `/checkin/users` / `ranking` / `history` / `status` / `keyword` | `GET` | `read:checkin` | 查询签到用户、连签榜、观众签到历史、状态与签到口令 |
| `/checkin/for` / `/checkin/batch` | `POST` | `write:checkin` | 为指定观众代签或批量补签 |

### 直播、事件、复盘与字幕

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需权限 | 用途 |
| --- | --- | --- | --- |
| `/live` / `/live/current` | `GET` | `read:live` | 查询直播场次列表（支持 `limit` / `offset`）与当前开播状态 |
| `/live/{id}` / `/live/{id}/ranking` | `GET` | `read:live` | 查询单场直播详情（支持 `includeDanmakus` / `limit` / `cursor` / `types`）与贡献榜 |
| `/live/{id}/insights` / `mystery-box` / `thank-you` / `sentiment` | `GET` | `read:live` | 查询单场直播复盘分析、盲盒盈亏、感谢名单与弹幕情绪 |
| `/live/{id}/transcript/sessions` / `segments` / `status` / `active-segments` | `GET` | `read:live` | 查询直播语音转写会话、历史字幕分段与实时字幕状态 |
| `/live/{id}/replay` | `GET` | `read:live` | 查询直播录播绑定与章节信息 |
| `/events` | `GET` | `read:event` | 按场次或时间范围游标查询弹幕、礼物、SC 与上舰历史事件 |

### 点播、听歌、排队、投票与抽奖

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需权限 | 用途 |
| --- | --- | --- | --- |
| `/song-requests` / `stats` / `history` / `today` / `playback` | `GET` | `read:live` | 查询点播队列、统计、历史分页、今日已处理与播放状态 |
| `/song-requests` / `finish-and-next` / `status` / `pin` / `delete` / `deactivate` / `reorder` / `item` / `playback` | `POST` | `write:live_request` | 添加点播、切歌、改状态、置顶、删除、清空退分、排序、编辑与同步播放状态 |
| `/music-requests/waiting` / `songs` / `search/netease` / `search/kugou` | `GET` | `read:music_request` | 读取听歌待播列表、点歌歌库及网易云/酷狗搜歌 |
| `/music-requests/waiting` / `songs` / `songs/delete` / `songs/clear` | `POST` | `write:music_request` | 更新听歌待播队列与增删清空歌库 |
| `/queues` / `stats` / `history` | `GET` | `read:queue` | 读取排队队列、统计与历史分页 |
| `/queues` / `status` / `finish-and-next` / `next-batch` / `pin` / `delete` / `deactivate` / `reorder` / `replace` / `item` | `POST` | `write:queue` | 加队、推进批次、替换成员、改状态、置顶、排序、编辑与清空队列 |
| `/votes/active` / `history` / `config` | `GET` | `read:vote` | 查询当前弹幕投票、历史记录与投票配置 |
| `/votes` / `extend` / `end` / `pause` / `resume` / `config` / `options/remove` / `options/merge` / `tiebreak/draw` / `tiebreak/overtime` / `cast` | `POST` | `write:vote` | 发起、延长、暂停、恢复、结束投票，处理选项与平票，或提交投票事件 |
| `/lottery/live/users` | `GET` / `POST` | `read:lottery` / `write:lottery` | 读取或更新直播间抽奖名单并同步至 OBS 组件 |

### 歌单、日程、提问箱与视频征集

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需权限 | 用途 |
| --- | --- | --- | --- |
| `/songs` | `GET` / `POST` | `read:song` / `write:song` | 读取或批量新增/更新歌单（支持 `updateExisting`） |
| `/songs/delete` / `delete-batch` / `reorder` | `POST` | `write:song` | 单个或批量删除曲目与调整歌单顺序 |
| `/schedules` / `/schedules/bili-reserve` | `GET` | `read:schedule` | 读取周日程与 B 站直播预约列表 |
| `/schedules` / `delete` / `delete-item` / `copy` / `bili-reserve/refresh` | `POST` | `write:schedule` | 更新、复制或删除周日程/单条安排，刷新 B 站预约 |
| `/qa` / `current` / `tags` | `GET` | `read:qa` | 查询收到的提问、当前 OBS 展示提问与提问箱标签 |
| `/qa/reply` / `read` / `public` / `pin` / `favorite` / `current` / `approve` / `batch` / `tags*` | `POST` | `write:qa` | 回复提问（支持图片与语音留言）、OBS 切题、审核放行、批量处理与管理标签 |
| `/qa/delete` | `POST` | `delete:qa` | 永久删除指定提问（独立高危权限） |
| `/video-collect` / `/video-collect/{id}` | `GET` | `read:video_collect` | 查询本人视频征集表列表及投稿明细 |
| `/video-collect` / `update` / `finish` / `status` / `status/batch` / `watched` / `remove-video` | `POST` | `write:video_collect` | 创建、更新或结束征集表，单条/批量审核稿件、标记已看或移除稿件 |

### 积分商城与粉丝档案

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需权限 | 用途 |
| --- | --- | --- | --- |
| `/points` / `users` / `users/histories` / `users/orders` / `histories` / `goods` / `orders` / `service-orders` / `analytics` | `GET` | `read:point` | 查询积分账户（含分页搜索）、流水、商品、普通订单、服务订单与分析报告 |
| `/points/adjust` / `/points/adjust/batch` | `POST` | `write:point` | 单人或批量调整观众积分（受密钥级扣分开关与单次上限约束，批量按整批绝对值之和校验） |
| `/points/goods` / `goods/status` / `goods/delete` | `POST` | `write:point_order` | 新增、编辑、上下架或删除积分商品 |
| `/points/orders/status` / `status/batch` / `express` / `express/batch` / `note` / `/points/service-orders/update` | `POST` | `write:point_order` | 单条/批量更新订单状态与物流单号、更新备注及处理服务类订单 |
| `/fans` / `detail` / `danmakus` / `reminders` / `pending-facts` / `review-journal` / `ai/jobs` / `ai/jobs/{jobId}` | `GET` | `read:fan` | 分页列表、粉丝详情、弹幕记录、提醒事项、待确认事实、复盘手账与 AI 任务状态 |
| `/fans` / `quick-note` / `star` / `memory*` / `todo*` / `ai/summarize` / `ai/extract-live` | `POST` | `write:fan` | 保存粉丝档案、快捷笔记、星标、记忆/待办管理及触发 AI 总结与场次提取 |

### OBS、语音合成与实时通道管理

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需权限 | 用途 |
| --- | --- | --- | --- |
| `/obs/scenes` / `/obs/scenes/{id}` / `/obs/sync-state` | `GET` | `read:obs` | 读取 OBS 场景项目列表、场景详情与组件同步状态 |
| `/obs/scenes/{id}/switch` / `/obs/sync-state` | `POST` | `write:obs` | 切换 OBS 场景或更新组件同步状态并广播 |
| `/tts/voices` / `/tts/health` | `GET` | `read:tts` 或 `write:tts` | 查询可用 TTS 提供商、音色列表与服务健康状态 |
| `/tts/synthesize` | `POST` | `write:tts` | 合成播报语音并返回音频二进制流 |
| `/webhooks` / `deliveries` / `/ws/sessions` | `GET` | `read:webhook` | 查询 Webhook 端点配置、投递记录与当前在线 WebSocket 会话 |
| `/webhooks` / `update` / `toggle` / `delete` / `ping` / `/ws/sessions/kick` | `POST` | `write:webhook` | 增改停删 Webhook 端点、发起连通测试或断开在线 WebSocket 会话 |

### 创作与样式仓库（`/api/open/v1/studio/*`）

主页装修（`user_page/default`）、OBS 场景项目（`obs_scene/{projectId}`）与 OBS 组件外观（`obs_widgets/default`，涵盖弹幕机、提问箱展示页及点歌/歌词/排队/抽奖/投票组件）共用同一套分支版本仓库。所有仓库的 `published` 分支均受保护，API Key 仅可操作工作分支与生成预览链接，不能直接发布上线。

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需权限 | 用途 |
| --- | --- | --- | --- |
| `/studio/repos` | `GET` | `read:studio` | 列出当前账号下可编辑的创作仓库 |
| `/studio/{repoType}/{repoKey}` / `refs` / `commits` / `tree` / `diff` | `GET` | `read:studio` | 读取分支与已发布状态、分支列表、提交历史、虚拟文件树与文件级差异 |
| `/studio/{repoType}/{repoKey}/refs` / `refs/{name}` | `POST` / `DELETE` | `write:studio_draft` | 从已有分支或提交新建工作分支，或删除非受保护分支 |
| `/studio/{repoType}/{repoKey}/commits` | `POST` | `write:studio_draft` | 向非 `published` 分支提交完整配置或增量文件改动（已有分支须携带 `If-Match`） |
| `/studio/{repoType}/{repoKey}/validate` | `POST` | `read:studio` 或 `write:studio_draft` | 校验配置或文件改动，不写入数据 |
| `/studio/{repoType}/{repoKey}/preview-token` | `POST` | `read:studio` 或 `write:studio_draft` | 签发分支或指定提交的短效预览链接（`?previewToken=...`，有效 60–3600 秒） |
| `/studio/assets` / `/studio/assets/upload` | `GET` / `POST` | `read:studio` / `write:studio_draft` | 分页列出或批量上传图片/音频素材（单次最多 20 个） |

外部开发工具或 AI Agent 可配合 `@vtsuru/studio`（`vtsuru-studio` CLI 与 stdio MCP 服务）拉取三类仓库的虚拟文件树（如 `global.css`、`pages/*.css`、`pages/*.vue`、`scenes/*.json`、`widgets/<mod>/custom.css`、`widgets/<mod>/template.vue`）、在本地执行与服务端一致的 CSS / Vue 校验、增量提交到独立分支并生成 `?previewToken=` 预览链接。预览页面暴露 `window.__VTSURU_PAGE_DEBUG__.inspect()` 与 `window.__VTSURU_WIDGET_DEBUG__.inspect()` 供自动化浏览器检查样式错误与布局溢出，审核通过后由主播在后台一键发布。

## 原生 WebSocket 实时事件流

具备 `stream:events` 权限的 API Key 可直连原生 WebSocket 订阅实时直播事件，无需依赖 SignalR 客户端库。

- **连接地址**：`wss://api.vtsuru.suki.club/api/open/v1/events/ws`
- **认证方式**：通过握手请求头 `Authorization: Bearer vts_...`、`X-API-Key: vts_...` 或查询串 `?token=vts_...` 传入 API Key（推荐使用请求头）。
- **并发配额**：单账号最多 10 个同时在线连接，单个 API Key 最多 5 个同时在线连接；轮换、暂停、吊销密钥或移除 `stream:events` 权限会立即断开对应连接。

### 连接查询参数

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `format` | `json` \| `msgpack` | `json` | 帧编码格式（`json` 发送文本帧，`msgpack` 发送二进制帧） |
| `since_seq` | `uint64` | 不补发 | 断线续传起始序号；服务端将从内存回放缓冲中补发 `seq > since_seq` 的匹配事件 |
| `types` / `event_types` | 逗号分隔字符串 | `*` | 订阅事件类型，支持精确名或前缀通配（如 `superchat.*,guard.*,gift.sent`） |
| `paid_only` | `bool` | `false` | 仅推送付费事件与开下播事件 |
| `min_price` | `decimal` | 不限 | 付费事件最低金额门槛（人民币元，适用于礼物、SC、大航海） |
| `max_guard_level` | `1` \| `2` \| `3` | 不限 | 发送者大航海等级筛选（`1` 仅总督、`2` 提督及以上、`3` 舰长及以上） |
| `min_medal_level` | `int` | 不限 | 发送者粉丝牌最低等级（`1–120`，传 `0` 或留空表示不限） |
| `require_wearing_medal` | `bool` | `false` | 是否要求发送者佩戴本直播间粉丝牌 |
| `prefixes` | 逗号分隔字符串 | 不限 | 弹幕或 SC 文本前缀匹配列表（最多 20 条，单条 ≤ 32 字符） |

### 服务端控制帧与客户端指令

事件帧不包含 `frame` 字段，控制帧均以 `frame` 字段区分：

- `hello`：连接就绪后的首帧，包含 `stream_epoch`、`vtsuru_id`、`latest_seq`、`resumed`、`replayed_from_seq`。
- `gap`：仅当传入 `since_seq` 超出服务端回放保留窗口或大于服务端当前序号时在 `hello` 后发送，提示存在历史缺口（可配合 `GET /api/open/v1/events` 回补）。
- `lagged`：客户端消费过慢导致普通车道事件被丢弃时发出，包含 `dropped_count`、`from_seq`、`to_seq`、`ts`；高优先级事件（付费礼物、SC、SC 撤回、大航海、开下播）走独立保护车道。
- `heartbeat`：30 秒无数据下发时自动发送，包含 `ts` 与 `latest_seq`。
- `reconnect`：服务端计划重启前发送，附带 `retry_after_ms` 与 `last_seq`，随后以 Close Code `1012` 关闭连接。
- `pong`：响应客户端 `ping` 指令。

客户端可发送 JSON 文本指令（每分钟上限 120 条，单帧 ≤ 4 KB）：

```json
{ "op": "ping" }
```

```json
{
  "op": "update_filter",
  "filter": {
    "event_types": ["superchat.created", "guard.purchased", "danmaku.message"],
    "paid_only": false,
    "min_price_cny": 10,
    "text_prefixes": ["点歌"]
  }
}
```

常见 Close Code：`1000` 客户端主动关闭、`1008` 指令无效或超频、`1012` 服务端重启（建议按 `last_seq` 退避重连）、`4000` 主播后台主动断开、`4001` API Key 过期、`4003` API Key 被禁用/轮换/吊销或策略变更、`4008` 高优先级保护队列溢出。

## Webhook 实时推送

单账号可在管理后台或通过开放接口配置最多 5 个 HTTPS Webhook 接收端点。系统支持**批量合并**（聚合窗口 `0–500 ms`，单批 `1–100` 条，单请求 ≤ 256 KB）与**单条即时**两种投递模式，过滤条件与 WebSocket 完全一致。

### 请求头与载荷结构

每次 POST 投递（`Content-Type: application/json`，超时 4 秒）携带以下请求头：

| 请求头 | 说明 |
| --- | --- |
| `X-VTsuru-Delivery-Id` | 本次投递唯一幂等编号（如 `dlv_...`），重试时保持不变 |
| `X-VTsuru-Webhook-Id` | 目标 Webhook 端点 ID |
| `X-VTsuru-Event` | 批量模式固定为 `batch`；单条模式为具体事件类型；连通测试为 `webhook.ping` |
| `X-VTsuru-Timestamp` | 发送时的 Unix 秒级时间戳 |
| `X-VTsuru-Signature` | HMAC-SHA256 签名，格式 `v1=<hex>`；密钥轮换过渡期内同时包含新旧两个签名，以逗号分隔：`v1=<new>,v1=<old>` |

批量模式（`deliveryMode = "batch"`）请求体结构如下；单条模式（`single`）与 `webhook.ping` 则直接发送单条事件对象：

```json
{
  "schema_version": 1,
  "delivery_id": "dlv_9f2a...",
  "webhook_id": 12,
  "vtsuru_id": 10001,
  "sent_at": 1767052800000,
  "attempt": 1,
  "count": 2,
  "events": [ /* 统一事件对象数组 */ ]
}
```

### 签名验证示例（支持双签过渡期）

签名原文为 `{X-VTsuru-Timestamp}.{原始 UTF-8 请求体字节}`，密钥为端点签发的 `whsec_...` 明文。建议校验时间戳偏差不超过 5 分钟，并使用常量时间比对：

```ts
import { createHmac, timingSafeEqual } from 'node:crypto'

export function verifyVTsuruSignature(
  rawBody: Buffer,
  timestampHeader: string,
  signatureHeader: string,
  secret: string,
  toleranceSec = 300,
): boolean {
  const ts = Number(timestampHeader)
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > toleranceSec) {
    return false
  }
  const expected = createHmac('sha256', secret)
    .update(`${timestampHeader}.`)
    .update(rawBody)
    .digest()

  return signatureHeader
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.startsWith('v1='))
    .some((part) => {
      const actual = Buffer.from(part.slice(3), 'hex')
      return actual.length === expected.length && timingSafeEqual(actual, expected)
    })
}
```

```python
import hashlib, hmac, time

def verify_vtsuru_signature(raw_body: bytes, timestamp: str, sig_header: str, secret: str, tolerance_sec: int = 300) -> bool:
    try:
        ts = int(timestamp)
    except (TypeError, ValueError):
        return False
    if abs(time.time() - ts) > tolerance_sec:
        return False
    signed = f"{timestamp}.".encode("utf-8") + raw_body
    expected = hmac.new(secret.encode("utf-8"), signed, hashlib.sha256).digest()
    for part in (sig_header or "").split(","):
        part = part.strip()
        if not part.startswith("v1="):
            continue
        try:
            actual = bytes.fromhex(part[3:])
        except ValueError:
            continue
        if len(actual) == len(expected) and hmac.compare_digest(actual, expected):
            return True
    return False
```

### 重试与自动保护机制

- 接收端返回任意 `2xx` 即视为成功；遇到网络超时、`408`、`429` 或 `5xx` 时自动重试最多 3 次（随机退避，基础间隔 500 ms / 1500 ms / 4000 ms）；其他 `4xx` 不重试。
- 连续 5 批最终失败后进入阶梯冷却暂停（30 秒 / 2 分钟 / 10 分钟），冷却结束进入恢复探测。
- 连续 20 批失败、接收端返回 `410 Gone` 或目标地址命中安全策略限制时，端点将自动停用并发送站内通知；修复后可在管理页重新启用并自动清零失败计数。

## 统一实时事件格式（`schema_version: 1`）

WebSocket 事件帧与 Webhook 投递共享同一事件结构：

```json
{
  "schema_version": 1,
  "event_id": "0195c8c0-...",
  "seq": 1024,
  "ts": 1767052800123,
  "vtsuru_id": 10001,
  "room_id": 22334455,
  "live_id": "6f8b1c4e-...",
  "event_type": "superchat.created",
  "sender": {
    "ouid": "d2a1...",
    "uid": 123456,
    "open_id": "9a1c...",
    "name": "观众昵称",
    "avatar": "https://i0.hdslb.com/bfs/face/...",
    "guard_level": 3,
    "medal": { "name": "粉丝牌", "level": 18, "is_wearing": true }
  },
  "payload": {
    "text": "辛苦了",
    "price_cny": 30,
    "price_milli": 30000,
    "message_id": "123456789"
  }
}
```

各 `event_type` 对应的 `payload` 字段说明（`live.started`、`live.stopped`、`superchat.deleted`、`webhook.ping` 的 `sender` 为 `null`）：

| `event_type` | 说明 | `payload` 主要字段 |
| --- | --- | --- |
| `danmaku.message` | 普通弹幕 | `text`、`bili_id` |
| `danmaku.emoticon` | 表情弹幕 | `text`、`emoticon_url`、`bili_id` |
| `gift.sent` | 礼物赠送 | `gift_name`、`num`、`paid`、`price_cny`、`price_milli`、`bili_id`、`mystery_box`（可选 `{ name, price_cny, price_milli }`） |
| `superchat.created` | 醒目留言 (SC) | `text`、`price_cny`、`price_milli`、`message_id` |
| `superchat.deleted` | 醒目留言撤回 | `message_ids`（字符串数组） |
| `guard.purchased` | 开通大航海 | `guard_level`、`guard_name`、`num`、`unit`、`price_cny`、`price_milli`、`bili_id` |
| `room.enter` | 进入直播间 | `{}` |
| `room.like` | 直播间点赞 | `count` |
| `room.follow` | 关注主播 | `{}` |
| `live.started` | 开播事件 | `title`、`area`、`parent_area`、`cover_url`、`started_at` |
| `live.stopped` | 下播事件 | `title`、`started_at`、`stopped_at`、`duration_sec` |
| `point.changed` | 观众积分变动 | `authId`、`uid`、`openId`、`userName`、`delta`、`balanceAfter`、`type`、`reason`、`source` |
| `checkin.created` | 观众签到 | `authId`、`uid`、`openId`、`userName`、`pointsGained`、`consecutiveDays`、`todayRank` |
| `webhook.ping` | Webhook 连通测试 | `endpoint_id`、`message` |

> 需要让主播外部网站接入观众登录（OAuth 2.0 / OIDC）时，请参阅 [OAuth 2.0 与 OIDC 观众登录接入](/docs/dev/oauth-oidc)。

## 公开只读接口、SignalR 与事件上报

- **公开只读接口（匿名访问）**：接收 `id` 的公开接口均支持数字站内 ID、用户名与主页短链别名；若主播关闭对应功能，返回未开放状态或业务码 `403`。包括用户信息（`/api/user/info`、`/api/user/basic/{id}`）、主页配置与预览（`/api/user-pages/public`、`/api/user-index/get`）、歌单（`/api/song-list/get`）、日程与预约（`/api/schedule/get`、`/api/schedule/bili-reserve`）、视频征集（`/api/video-collect/get-active`）、在售积分商品（`/api/point/get-goods`）、签到榜（`/api/checkin/ranking`）、公开统计（`/api/public-stats/overview|guards|rankings|channel-profile`，服务端缓存 60 秒）、OBS 组件公开外观（`/api/obs-widgets/public`）以及 OBS 组件状态与立绘素材（`/api/obs-store/sync/get-state`、`/api/obs-store/pngtuber/assets/{userId}/{assetId}`）。
- **SignalR 实时网关（`/hub/realtime`）**：地址 `https://api.vtsuru.suki.club/hub/realtime`，面向 OBS 组件同步、PNGTuber 联动房间及站内实时订阅。
- **事件上报（`POST /api/event/update-v3`）**：供采集器上传直播间事件（单次最多 200 条），需登录态、邮箱验证与 B 站主播认证，同一账号同时仅允许一个在线采集器。

<DocActionBar
  title="管理 API 与实时推送"
  description="创建与配置个人 API Key、管理在线 WebSocket 连接与 Webhook 端点，并查看近 30 天调用记录。"
  route-name="manage-apiKeys"
  button-text="前往 API 与实时推送"
/>
