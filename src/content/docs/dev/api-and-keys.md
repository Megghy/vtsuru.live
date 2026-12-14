---
title: 开放 API、API Key 与实时通道
description: 了解 VTsuru HTTP 接口入口、个人 API Key 作用域、公开只读接口与 SignalR 实时网关，完整字段定义以 Swagger 为准。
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
updatedAt: '2026-12-14'
---

如果你希望用外部脚本、Bot 或 AI Agent 读写歌单、日程、提问箱与积分，或者对接公开展示页数据与实时推送，可以从本文了解站点开放能力的入口和认证方式。

<DocActionBar
  title="在线接口文档（Swagger）"
  description="完整路径、请求参数、响应模型与在线试调均以 Swagger 为准，JSON 定义位于 /swagger/v1/swagger.json。"
  href="https://api.vtsuru.suki.club/swagger"
  button-text="打开 Swagger 文档"
/>

## 服务地址与统一响应格式

- **主 API 源站**：`https://api.vtsuru.suki.club`（海外备用节点：`https://failover-api.vtsuru.suki.club`），所有 HTTP 业务接口统一挂在 `/api/` 前缀下。
- **Swagger 地址**：`https://api.vtsuru.suki.club/swagger`（请勿拼接 `vtsuru.live/swagger`，前端域名的未知路径会回退至 SPA 页面）。
- **统一响应结构**：绝大多数接口返回 JSON 对象 `{ "code": 200, "message": "成功", "data": ... }`。`code=200` 表示成功；`400` 为参数或业务校验失败，`401` 为未认证或凭据失效，`403` 为无权限或未完成邮箱验证，`404` 为目标不存在。
- **分页与时间约定**：分页接口额外返回 `ps`、`pn`、`total`、`more` 字段；时间戳字段通常为 Unix 秒级时间戳。

## 认证方式

| 认证方式 | 适用范围 | 携带方式 |
| --- | --- | --- |
| 个人 API Key（`vts_...`） | 仅限 `/api/open/v1/*` 个人开放接口 | 请求头 `Authorization: Bearer vts_...` |
| 用户会话 Token | 需登录的后台管理接口、TTS 与事件上报 | 请求头 `Authorization: Bearer <token>` 或查询串 `token=<token>` |
| 匿名访问 | 公开展示页数据与已开放的公开统计 | 无需鉴权 |

<DocCallout type="warning" title="API Key 安全与作用域边界">
  个人 API Key 在管理台创建时仅展示一次明文，每个账号最多保留 20 个未吊销密钥，可随时吊销立即失效。API Key 只能按授予的 <code>read:*</code> / <code>write:*</code> 作用域访问 <code>/api/open/v1/*</code>，无法访问普通后台管理接口。
</DocCallout>

## 个人开放接口（`/api/open/v1/*`）

个人开放接口面向外部脚本、自动化工具与 AI Agent，操作对象由 API Key 所属账号确定。

| 相对路径（基于 `/api/open/v1`） | 方法 | 所需作用域 | 用途 |
| --- | --- | --- | --- |
| `/profile` | `GET` | `read:profile` | 读取本人资料 |
| `/live` | `GET` | `read:live` | 查询直播场次 |
| `/songs` | `GET` / `POST` | `read:song` / `write:song` | 读取或批量增改歌单 |
| `/songs/delete` | `POST` | `write:song` | 按 `key` 删除歌单曲目 |
| `/song-requests` | `GET` / `POST` | `read:live` / `write:live_request` | 读取点播队列或手动添加点播 |
| `/schedules` | `GET` / `POST` | `read:schedule` / `write:schedule` | 按 ISO 年周读写日程（更新需带 `expectedVersion`） |
| `/qa` | `GET` | `read:qa` | 查询收到的提问 |
| `/qa/reply` | `POST` | `write:qa` | 回复提问（支持表单附件） |
| `/points` | `GET` | `read:point` | 查询积分用户与余额 |
| `/points/adjust` | `POST` | `write:point` | 调整指定用户积分并记录原因 |
| `/fans` | `GET` / `POST` | `read:fan` / `write:fan` | 分页读取或保存粉丝档案 |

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
  description="在工作台按最小权限分配作用域并签发个人密钥，支持随时吊销。"
  route-name="manage-apiKeys"
  button-text="前往 API Key 管理"
/>
