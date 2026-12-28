---
title: 开放 API、API Key 与实时通道
description: 了解 VTsuru HTTP 接口入口、个人 API Key 多维管控与作用域、开放接口清单、公开只读接口与 SignalR 实时网关，完整字段定义以 Swagger 为准。
category: dev
order: 1
badge: 开发者
tags:
  - API
  - Swagger
  - API Key
  - 开放接口
  - SignalR
  - 事件上报
manageRoute: manage-apiKeys
manageLabel: 管理个人 API Key
updatedAt: '2026-12-27'
---

如果你希望用外部脚本、Bot 或 AI Agent 读写歌单、日程、提问箱、排队、积分、投票、OBS 场景或调用 TTS，或者对接公开展示页数据与实时推送，可以从本文了解站点开放能力的入口和认证方式。

<DocActionBar
  title="在线接口文档（Swagger）"
  description="完整路径、请求参数、响应模型与在线试调均以 Swagger 为准，JSON 定义位于 /swagger/v1/swagger.json。"
  href="https://api.vtsuru.suki.club/swagger"
  button-text="打开 Swagger 文档"
/>

## 服务地址与统一响应格式

- **主 API 源站**：`https://api.vtsuru.suki.club`（海外备用节点：`https://failover-api.vtsuru.suki.club`），所有 HTTP 业务接口统一挂在 `/api/` 前缀下。
- **Swagger 地址**：`https://api.vtsuru.suki.club/swagger`（请勿拼接 `vtsuru.live/swagger`，前端域名的未知路径会回退至 SPA 页面）。
- **统一响应结构**：绝大多数接口返回 JSON 对象 `{ "code": 200, "message": "成功", "data": ... }`。`code=200` 表示成功；`400` 为参数或业务校验失败，`401` 为未认证或凭据失效，`403` 为无权限、IP 不在白名单、密钥已暂停或策略受限，`404` 为目标不存在，`429` 为超出频率限制。
- **分页与时间约定**：分页接口额外返回 `ps`、`pn`、`total`、`more` 字段；时间戳字段通常为 Unix 秒级时间戳。

## 认证方式与 API Key 多维管控

| 认证方式 | 适用范围 | 携带方式 |
| --- | --- | --- |
| 个人 API Key（`vts_...`） | 仅限 `/api/open/v1/*` 个人开放接口 | 请求头 `Authorization: Bearer vts_...` 或 `X-Access-Token` |
| 用户会话 Token | 需登录的后台管理接口、TTS 与事件上报 | 请求头 `Authorization: Bearer <token>` 或查询串 `token=<token>` |
| 匿名访问 | 公开展示页数据与已开放的公开统计 | 无需鉴权 |

<DocCallout type="warning" title="API Key 多维安全边界">
  个人 API Key 在管理台创建或轮换时仅展示一次明文，每个账号最多保留 20 个未吊销密钥，并支持五重独立管控：
  <ul>
    <li><strong>作用域隔离</strong>：按 <code>read:*</code> / <code>write:*</code> / <code>delete:*</code> 细粒度授权，无法访问普通后台接口。</li>
    <li><strong>IP / CIDR 白名单</strong>：支持绑定单 IPv4/IPv6 或 CIDR 网段（最多 50 条），未命中直接返回 <code>403</code>。</li>
    <li><strong>独立频率限制</strong>：按密钥配置 <code>1–6000</code> 次/分钟上限（默认 <code>60</code>），响应附带 <code>X-RateLimit-Limit</code>，超限返回 <code>429</code>。</li>
    <li><strong>积分写策略</strong>：支持单独禁止扣减观众积分，或限制单次积分调整的最大绝对值。</li>
    <li><strong>在线运维与审计</strong>：支持随时暂停/恢复、在线编辑配置、密钥轮换，并自动保留近 30 天调用审计日志（路径、状态码、耗时、来源 IP 与拒绝原因）。</li>
  </ul>
</DocCallout>

## 个人开放接口（`/api/open/v1/*`）

个人开放接口面向外部脚本、自动化工具与 AI Agent，操作对象由 API Key 所属账号确定。

### 资料、签到与统计

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需作用域 | 用途 |
| --- | --- | --- | --- |
| `/profile` | `GET` | `read:profile` | 读取本人资料 |
| `/checkin/users` | `GET` | `read:checkin` | 获取全部签到观众列表 |
| `/checkin/ranking` | `GET` | `read:checkin` | 获取连续签到排行榜 |
| `/checkin/history` | `GET` | `read:checkin` | 查询指定观众签到历史 |
| `/stats/overview` | `GET` | `read:stats` | 获取近期直播统计概览 |
| `/stats/guards` | `GET` | `read:stats` | 获取当前大航海成员汇总 |
| `/stats/rankings` | `GET` | `read:stats` | 获取弹幕榜、粉丝牌榜或点歌榜 |
| `/stats/history` | `GET` | `read:stats` | 获取账号综合历史趋势数据 |

### 直播、事件、点播、排队与投票

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需作用域 | 用途 |
| --- | --- | --- | --- |
| `/live` | `GET` | `read:live` | 查询直播场次列表 |
| `/live/current` | `GET` | `read:live` | 查询实时开播状态 |
| `/live/{id}` / `/live/{id}/ranking` | `GET` | `read:live` | 查询单场直播详情与贡献榜 |
| `/events` | `GET` | `read:event` | 按时间范围查询弹幕、SC、礼物与舰长事件 |
| `/song-requests` / `/song-requests/stats` | `GET` | `read:live` | 读取点播队列与点播统计 |
| `/song-requests` | `POST` | `write:live_request` | 手动添加点播 |
| `/song-requests/finish-and-next` / `status` / `pin` / `delete` | `POST` | `write:live_request` | 切歌、批量改状态、置顶或删除点播 |
| `/queues` / `/queues/stats` | `GET` | `read:queue` | 读取排队队列与统计 |
| `/queues` / `status` / `finish-and-next` / `pin` / `delete` | `POST` | `write:queue` | 加队、推进下一批、改状态、置顶或删除 |
| `/votes/active` / `/votes/history` | `GET` | `read:vote` | 查询当前投票与历史投票 |
| `/votes` / `/votes/extend` / `/votes/end` | `POST` | `write:vote` | 发起、延长或结束弹幕投票 |

### 歌单、日程、提问箱与视频征集

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需作用域 | 用途 |
| --- | --- | --- | --- |
| `/songs` | `GET` / `POST` | `read:song` / `write:song` | 读取或批量增改歌单 |
| `/songs/delete` | `POST` | `write:song` | 按 `key` 删除歌单曲目 |
| `/schedules` | `GET` / `POST` | `read:schedule` / `write:schedule` | 按 ISO 年周读写日程（更新需带 `expectedVersion`） |
| `/qa` | `GET` | `read:qa` | 查询收到的提问 |
| `/qa/reply` / `read` / `public` / `pin` / `favorite` | `POST` | `write:qa` | 回复、标已读、公开、置顶或收藏提问 |
| `/qa/delete` | `POST` | `delete:qa` | 永久删除指定提问（独立高危作用域） |
| `/video-collect` / `/video-collect/{id}` | `GET` | `read:video_collect` | 查询视频征集表及投稿明细 |
| `/video-collect/status` / `/video-collect/watched` | `POST` | `write:video_collect` | 审核征集稿件状态或标记已看 |

### 积分商城、粉丝档案、OBS 与 TTS

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需作用域 | 用途 |
| --- | --- | --- | --- |
| `/points` / `histories` / `goods` / `orders` / `analytics` | `GET` | `read:point` | 查询积分账户、流水、商品、订单与数据分析 |
| `/points/adjust` | `POST` | `write:point` | 调整指定用户积分（受 Key 级单次上限与扣分策略约束） |
| `/points/orders/status` / `express` / `note` | `POST` | `write:point_order` | 更新订单状态、物流单号与备注 |
| `/fans` | `GET` / `POST` | `read:fan` / `write:fan` | 分页读取或保存粉丝档案 |
| `/obs/scenes` / `/obs/sync-state` | `GET` | `read:obs` | 读取 OBS 场景项目列表与组件同步状态 |
| `/obs/scenes/{id}/switch` / `/obs/sync-state` | `POST` | `write:obs` | 切换 OBS 场景或更新组件同步状态 |
| `/tts/voices` / `/tts/synthesize` | `GET` / `POST` | `write:tts` | 查询可用 TTS 音色并合成播报语音 |

最小调用示例：

```bash
curl -H "Authorization: Bearer vts_your_api_key" \
  "https://api.vtsuru.suki.club/api/open/v1/profile"
```

## 公开只读接口与公开统计

以下接口可匿名调用。接收 `id` 的接口同时支持数字站内 ID、用户名与主页短链别名（`PageAlias`）；若主播在后台关闭对应功能，接口将返回未开放状态或业务码 `403`。

- **基础展示数据**：用户信息（`GET /api/user/info`、`GET /api/user/basic/{id}`）、主页内容（`GET /api/user-index/get`）、歌单（`GET /api/song-list/get`）、日程与 B 站预约（`GET /api/schedule/get`、`GET /api/schedule/bili-reserve`）、进行中的视频征集（`GET /api/video-collect/get-active`）、在售积分商品（`GET /api/point/get-goods`）、签到排行（`GET /api/checkin/ranking`）。
- **公开统计**：直播概览（`GET /api/public-stats/overview`）、在舰名单（`GET /api/public-stats/guards`）、排行榜（`GET /api/public-stats/rankings`），响应在服务端缓存 60 秒并受主播隐私开关控制。
- **OBS 组件与素材**：挂件状态拉取（`GET /api/obs-store/sync/get-state`，支持传 `hash` 做增量对比）与 PNGtuber 立绘素材读取（`GET /api/obs-store/pngtuber/assets/{userId}/{assetId}`）。

## 实时通道与事件上报

- **SignalR 实时网关（`/hub/realtime`）**：完整地址 `https://api.vtsuru.suki.club/hub/realtime`，基于 ASP.NET Core SignalR 按 Topic 订阅与推送，支撑 OBS 独立挂件状态同步、PNGtuber 多人联动房间及部分直播互动实时更新。
- **事件上报（`POST /api/event/update-v3`）**：供采集器上传弹幕、礼物、SC、上舰、点赞等直播间事件（单次最多 200 条），需携带登录态、已完成邮箱验证并绑定 B 站主播身份，同一账号同时仅允许一个在线采集器。

<DocActionBar
  title="创建或管理个人 API Key"
  description="在工作台按最小权限分配作用域、IP 白名单与限流策略，并查看近 30 天调用审计日志。"
  route-name="manage-apiKeys"
  button-text="前往 API Key 管理"
/>
